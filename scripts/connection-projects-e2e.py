#!/usr/bin/env python3
"""End-to-end check of project lists changed by a mandated connection (card E71B0FF1, ADR 0032 addendum 24.11.2026) against a
running backend: REST for the person (session), MCP over HTTP with real OAuth tokens for the brain and the watcher connection,
a second account as the owner of a foreign connection.
Usage: connection-projects-e2e.py BASE_URL SESSION_PERSON SESSION_STRANGER
"""
import sys

from functools import partial

from e2e_lib import Checks, HTTP, call_tool, decode_json, named_connection, rpc as mcp_rpc

base, sess, sess_other = sys.argv[1:4]

check = Checks()


http_client = HTTP(base)
http = http_client.bytes


def project(name, session):
    st, b = http("POST", "/v1/projects", {"name": name}, session)
    assert st in (200, 201), (st, b)
    return decode_json(b)["id"]

SCOPES = "projects:read projects:write tasks:read tasks:write comments:write"

def connect(session, name, project_ids, scope=SCOPES):
    return named_connection(http_client, session, project_ids, scope, "Connection E2E", name)

rpc = partial(mcp_rpc, http_client)

tool = partial(call_tool, http_client)

p1, p2, p3 = project("E2E Eins", sess), project("E2E Zwei", sess), project("E2E Drei", sess)
foreign_project = project("E2E Fremd", sess_other)
brain, brain_grant = connect(sess, "Brain", [p1])
watcher, watcher_grant = connect(sess, "Wächter (Mac)", [p1])
_, foreign_grant = connect(sess_other, "Fremd", [foreign_project])

def project_ids(tok):
    err, text, body = tool(tok, "list_projects", {})
    return {p["id"] for p in body} if not err else set()

check("watcher sees only its first project", project_ids(watcher) == {p1}, project_ids(watcher))

# Without a mandate nothing works.
err, text, _ = tool(brain, "list_connections", {})
check("list_connections without mandate is brain_mandate_required", err and text == "brain_mandate_required", text)
err, text, _ = tool(brain, "set_connection_projects", {"grantID": watcher_grant, "addProjectIDs": [p2], "quote": "Lino: ja"})
check("set_connection_projects without mandate is brain_mandate_required", err and text == "brain_mandate_required", text)

# The person gives the mandate (REST, session only); OAuth tokens may not.
st, b = http("PUT", "/v1/settings/brain-mandate", {"grantID": brain_grant, "projectIDs": [p1, p2]}, brain)
check("an OAuth token cannot give a mandate", st == 401, st)
st, b = http("PUT", "/v1/settings/brain-mandate", {"grantID": brain_grant, "projectIDs": [p1, p2]}, sess)
check("person gives the mandate 200", st == 200, (st, b))
st, mandates_before = http("GET", "/v1/settings/brain-mandate", token=sess)

# Reading.
err, text, body = tool(brain, "list_connections", {})
ids = [c["grantID"] for c in body] if not err else []
check("list_connections shows the watcher only (not itself, not the stranger's)", ids == [watcher_grant], text)
check("watcher entry lists only mandate projects", not err and [p["id"] for p in body[0]["projects"]] == [p1] and body[0]["name"] == "Wächter (Mac)", text)

# Setting.
err, text, body = tool(brain, "set_connection_projects", {"grantID": watcher_grant, "addProjectIDs": [p2], "quote": "Lino: gib dem Waechter Projekt Zwei frei"})
check("add a mandate project", not err and body["added"] == [p2], text)
check("watcher now sees the project through its own token", project_ids(watcher) == {p1, p2}, project_ids(watcher))
err, text, _ = tool(brain, "set_connection_projects", {"grantID": watcher_grant, "addProjectIDs": [p2], "quote": "Lino: nochmal"})
check("adding again is idempotent", not err, text)
err, text, _ = tool(brain, "set_connection_projects", {"grantID": watcher_grant, "addProjectIDs": [p2, p3], "quote": "Lino: ja"})
check("a project outside the mandate refuses the whole call", err and text == "outside_brain_mandate", text)
check("nothing was applied partially", project_ids(watcher) == {p1, p2})
err, text, _ = tool(brain, "set_connection_projects", {"grantID": brain_grant, "addProjectIDs": [p2], "quote": "Lino: ja"})
check("own connection is refused", err and text == "cannot_change_own_connection", text)
err, text, _ = tool(brain, "set_connection_projects", {"grantID": foreign_grant, "addProjectIDs": [p2], "quote": "Lino: ja"})
err2, text2, _ = tool(brain, "set_connection_projects", {"grantID": "00000000-0000-4000-8000-000000000000", "addProjectIDs": [p2], "quote": "Lino: ja"})
check("a foreign person's connection is not_found, like an unknown one", err and text == "not_found" and text == text2, (text, text2))
err, text, _ = tool(brain, "set_connection_projects", {"grantID": watcher_grant, "removeProjectIDs": [p2]})
check("a quote is mandatory", err and text == "quote_required", text)
err, text, body = tool(brain, "set_connection_projects", {"grantID": watcher_grant, "removeProjectIDs": [p2], "quote": "Lino: wieder weg"})
check("remove a mandate project", not err and body["removed"] == [p2], text)
check("watcher lost the project again", project_ids(watcher) == {p1}, project_ids(watcher))

# Audit and mandates.
st, b = http("GET", "/v1/settings/brain-mandate/audit", token=sess)
items = decode_json(b)["items"]
kinds = [i["kind"] for i in items]
check("audit lists both changes, newest first", kinds == ["connection.project_removed", "connection.project_added"], kinds)
check("audit entry carries quote, acting and changed connection", items[1]["quote"] == "Lino: gib dem Waechter Projekt Zwei frei"
      and items[1]["grantID"].lower() == brain_grant.lower() and items[1]["subjectID"].lower() == watcher_grant.lower() and items[1].get("taskID") is None, items[1])
st, mandates_after = http("GET", "/v1/settings/brain-mandate", token=sess)
check("mandates are unchanged by all of this", [(m["grantID"], m["projectIDs"], m["active"]) for m in decode_json(mandates_before)["mandates"]]
      == [(m["grantID"], m["projectIDs"], m["active"]) for m in decode_json(mandates_after)["mandates"]])
st, b = rpc(brain, "tools/list")
names = [t["name"] for t in b["result"]["tools"]]
check("no MCP tool changes a mandate", not [n for n in names if "mandate" in n], names)

# Revoke wins immediately.
st, _ = http("DELETE", f"/v1/settings/brain-mandate/{brain_grant}", token=sess)
check("person revokes the mandate 204", st == 204, st)
err, text, _ = tool(brain, "set_connection_projects", {"grantID": watcher_grant, "addProjectIDs": [p2], "quote": "Lino: ja"})
check("after the revoke the same token is refused", err and text == "brain_mandate_required", text)
check("watcher stayed as it was", project_ids(watcher) == {p1})

print("FAILURES: " + ", ".join(check.failures) if check.failures else "all checks passed")
sys.exit(1 if check.failures else 0)
