"""E2E for the Dot voice profile (card 29C9D538): the official MCP client (python `mcp`) against a real backend.

The client discovers the server from `/mcp/dot` alone (401, resource metadata), registers itself, runs OAuth with PKCE
and speaks Streamable HTTP, as a hosted assistant does. Only the person's click on the consent page is done by this
script with the person's session. Usage: dot-e2e.py <origin> <session of Anna> <session of Ben>
"""
import asyncio
import json
import sys
import urllib.parse
import urllib.request

from mcp import ClientSession
from mcp.client.auth import OAuthClientProvider, TokenStorage
from mcp.client.streamable_http import streamablehttp_client
from mcp.shared.auth import OAuthClientMetadata

ORIGIN, ANNA, BEN = sys.argv[1:4]
REDIRECT = "http://localhost:1455/callback"


def http(method, path, body=None, session=None):
    req = urllib.request.Request(path if path.startswith("http") else ORIGIN + path, method=method,
                                 data=None if body is None else json.dumps(body).encode())
    req.add_header("Content-Type", "application/json")
    req.add_header("Accept", "application/json")
    if session:
        req.add_header("Authorization", "Bearer " + session)
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            return res.status, json.loads(res.read() or b"null")
    except urllib.error.HTTPError as err:
        return err.code, None


def check(ok, what, detail=""):
    print(("ok   " if ok else "FAIL ") + what)
    if not ok:
        print(detail)
        sys.exit(1)


class Memory(TokenStorage):
    tokens = client = None

    async def get_tokens(self):
        return self.tokens

    async def set_tokens(self, tokens):
        self.tokens = tokens

    async def get_client_info(self):
        return self.client

    async def set_client_info(self, client_info):
        self.client = client_info


def oauth(session, projects, seen):
    result = {}

    async def redirect(url):
        status, page = http("GET", url, session=session)
        check(status == 200, "authorization request accepted", url)
        seen["page"] = page
        status, done = http("POST", "/oauth/consent", {"consent_token": page["consent_token"], "approve": True,
                                                       "project_ids": projects}, session)
        check(status == 200, "person approves the connection")
        result.update(urllib.parse.parse_qs(urllib.parse.urlparse(done["redirect_uri"]).query))

    async def callback():
        return result["code"][0], result.get("state", [None])[0]

    return OAuthClientProvider(
        server_url=ORIGIN + "/mcp/dot", storage=Memory(), redirect_handler=redirect, callback_handler=callback,
        client_metadata=OAuthClientMetadata(client_name="Dot E2E", redirect_uris=[REDIRECT], token_endpoint_auth_method="none",
                                            grant_types=["authorization_code", "refresh_token"], response_types=["code"]))


async def with_dot(session, projects, body):
    seen = {}
    async with streamablehttp_client(ORIGIN + "/mcp/dot", auth=oauth(session, projects, seen)) as (read, write, _):
        async with ClientSession(read, write) as client:
            await client.initialize()
            await body(client, seen)


async def tool(client, name, **args):
    result = await client.call_tool(name, args)
    text = result.content[0].text
    try:
        return result.isError, json.loads(text), text
    except ValueError:
        return result.isError, {}, text


async def main():
    _, garden = http("POST", "/v1/projects", {"name": "Garten"}, ANNA)
    _, secret = http("POST", "/v1/projects", {"name": "Geheim"}, ANNA)
    _, card = http("POST", "/v1/tasks", {"projectID": garden["id"], "title": "Zaun streichen"}, ANNA)
    status, question = http("POST", f"/v1/tasks/{card['id']}/questions",
                            {"prompt": "Welche Farbe?", "options": ["Grün", "Braun (Empfehlung)"], "blocking": True}, ANNA)
    check(status in (200, 201), "fixtures created", status)
    _, hidden = http("POST", "/v1/tasks", {"projectID": secret["id"], "title": "Überraschung"}, ANNA)

    async def anna(client, seen):
        check(seen["page"].get("profile") == "dot" and sorted(seen["page"]["scopes"]) == ["tasks:read", "tasks:write"],
              "consent page names the voice profile with two rights only", seen["page"].get("scopes"))
        tools = (await client.list_tools()).tools
        check([t.name for t in tools] == ["was_ist_offen", "karte_stand", "frage_beantworten", "review_entscheiden",
                                          "karte_anlegen", "ja_speichern"], "six German voice tools", [t.name for t in tools])
        check([t.name for t in tools if t.annotations.readOnlyHint] == ["was_ist_offen", "karte_stand"], "two read-only tools")
        error, open_, text = await tool(client, "was_ist_offen")
        check(not error and open_["anzahl"] == 1 and len(text) < 800, "what is open, in short", text)
        error, state, text = await tool(client, "karte_stand", karte="Zaun")
        check(not error and state["status"] == "offen", "state of a card", text)
        error, _, text = await tool(client, "karte_stand", karte=hidden["id"])
        check(error and text == "not_found", "a project outside the connection stays hidden", text)
        error, proposal, text = await tool(client, "frage_beantworten", id=question["id"], option="B")
        check(not error and proposal["gespeichert"] is False, "answer prepared, nothing saved", text)
        _, now = http("GET", f"/v1/questions/{question['id']}", session=ANNA)
        check(now["state"] == "open", "question still open", now)
        error, _, text = await tool(client, "ja_speichern", vorschlag=proposal["vorschlag"], antwort_der_person="nein")
        check(error and text.startswith("kein_ausdrueckliches_ja"), "no yes, nothing saved", text)
        error, saved, text = await tool(client, "ja_speichern", vorschlag=proposal["vorschlag"], antwort_der_person="Ja")
        check(not error and saved["gespeichert"] is True, "saved after yes", text)
        _, now = http("GET", f"/v1/questions/{question['id']}", session=ANNA)
        check(now["answer"] == "Braun (Empfehlung)" and now["answeredVia"] == "dot", "answer marked as via Dot", now)
        error, proposal, text = await tool(client, "karte_anlegen", projekt="Garten", titel="Rasen mähen")
        error, saved, text = await tool(client, "ja_speichern", vorschlag=proposal["vorschlag"], antwort_der_person="Genau")
        check(not error and saved["gespeichert"] is True, "card created after yes", text)
        try:
            error = (await client.call_tool("delete_task", {"taskID": card["id"]})).isError
        except Exception:
            error = True
        check(error, "no delete tool by voice")
        _, grants = http("GET", "/oauth/grants", session=ANNA)
        status, calls = http("GET", f"/oauth/grants/{grants[0]['id']}/calls", session=ANNA)
        check(status == 200 and len(calls) == 9 and any(c["outcome"] == "unknown_tool" for c in calls),
              "every call is logged for the person", calls)
        status, _ = http("GET", f"/oauth/grants/{grants[0]['id']}/calls", session=BEN)
        check(status == 404, "another person cannot read the log", status)

    async def ben(client, _):
        error, open_, text = await tool(client, "was_ist_offen")
        check(not error and open_["anzahl"] == 0, "another person sees nothing of Anna", text)
        error, _, text = await tool(client, "karte_stand", karte=card["id"])
        check(error and text == "not_found", "another person cannot read Anna's card", text)

    await with_dot(ANNA, [garden["id"]], anna)
    _, own = http("POST", "/v1/projects", {"name": "Bens Haus"}, BEN)
    await with_dot(BEN, [own["id"]], ben)
    print("dot e2e passed")


asyncio.run(main())
