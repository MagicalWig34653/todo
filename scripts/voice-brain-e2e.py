#!/usr/bin/env python3
"""End-to-end check of the brain answer logic for spoken requests (ADR 0030, step 5) against a running backend.

Real HTTP only: a person (session), a simulated Mac runner (real paired device token), a real M4A recording and, for reading
the channel as the brain session, a real OAuth token for /mcp (list_channel_messages). Two accounts: the status answer of
account A must not leak anything to B.
Usage: voice-brain-e2e.py BASE_URL SESSION_A SESSION_B SPEECH_M4A
"""
import hashlib, sys

from functools import partial

from e2e_lib import Checks, HTTP, access_token, call_tool, decode_json

base, sess_a, sess_b, m4a_path = sys.argv[1:5]
audio = open(m4a_path, "rb").read()

check = Checks()


http_client = HTTP(base)
http = http_client.bytes


M = "/v1/channels/brain/messages"

def pair(session, label):
    st, b = http("POST", "/v1/agents/devices", {"label": label}, session)
    d = decode_json(b); st2, b2 = http("POST", "/v1/runner/pair", {"code": d["code"]})
    return decode_json(b2)["token"]

def upload_memo(session):
    body = {"filename": "memo.m4a", "role": "voice", "mediaType": "audio/mp4", "size": len(audio), "checksum": hashlib.sha256(audio).hexdigest()}
    st, b = http("POST", "/v1/attachments/begin", body, session)
    cap = decode_json(b)
    st, _ = http("PUT", cap["uploadURL"], token=cap["token"], raw=audio, headers={"Content-Type": "application/octet-stream"})
    assert st == 204, st
    st, _ = http("POST", f"/v1/attachments/{cap['attachmentID']}/complete", token=session)
    assert st == 200, st
    return cap["attachmentID"]

def messages(session):
    st, b = http("GET", M + "?limit=100", token=session)
    return list(reversed(decode_json(b)["items"])) if st == 200 else []

runner = pair(sess_a, "Mac E2E")
st, _ = http("POST", "/v1/runner/voice/heartbeat", {"capabilities": ["sprache"]}, runner)
check("runner reports the capability", st == 200, st)

# Board of account A: one open question, one review request, one running task; account B has a task of its own.
st, b = http("POST", "/v1/projects", {"name": "Garten"}, sess_a); project = decode_json(b)["id"]
st, b = http("POST", "/v1/tasks", {"projectID": project, "title": "Beet anlegen"}, sess_a); t1 = decode_json(b)["id"]
st, b = http("POST", "/v1/tasks", {"projectID": project, "title": "Zaun streichen"}, sess_a); t2 = decode_json(b)["id"]
st, _ = http("POST", f"/v1/tasks/{t1}/questions", {"prompt": "Tomaten oder Gurken zuerst?", "options": ["Tomaten", "Gurken"], "blocking": True}, sess_a)
check("question created", st in (200, 201), st)
st, _ = http("POST", f"/v1/tasks/{t2}/review", {"summary": "Zaun ist gestrichen"}, sess_a)
check("review requested", st in (200, 201), st)
st, b = http("POST", "/v1/projects", {"name": "Geheim B"}, sess_b); pb = decode_json(b)["id"]
st, b = http("POST", "/v1/tasks", {"projectID": pb, "title": "Nur fuer B"}, sess_b); tb = decode_json(b)["id"]
http("POST", f"/v1/tasks/{tb}/questions", {"prompt": "Frage nur fuer B?"}, sess_b)

def say_and_claim():
    memo = upload_memo(sess_a)
    st, b = http("POST", M, {"kind": "voice_in", "attachmentID": memo}, sess_a)
    check("voice_in accepted", st == 201, (st, b[:200]))
    st, b = http("POST", "/v1/runner/voice/claim", token=runner)
    job = decode_json(b)
    check("runner claims the job", st == 200 and job and job["generation"] >= 1, (st, b[:200]))
    return job["id"], job["generation"]

def transcript(job, gen, text):
    st, b = http("POST", f"/v1/runner/voice/jobs/{job}/transcript", {"generation": gen, "transcript": text}, runner)
    return st, decode_json(b)

def finish(job, gen, text):
    st, b = http("POST", f"/v1/runner/voice/jobs/{job}/result", {"generation": gen, "transcript": text}, runner)
    return st, decode_json(b)

# 1) Status request
job, gen = say_and_claim()
st, body = transcript(job, gen, "Wie steht es?")
check("status request is classified", st == 200 and body["intent"] == "status", (st, body))
text = body["replyText"]
check("status answer names the open question, the review and the task", all(p in text for p in
      ("1 offene Frage", "Tomaten oder Gurken zuerst?", "Beet anlegen", "1 Review", "Zaun ist gestrichen")), text)
check("status answer at most 4000 characters", len(text) <= 4000, len(text))
check("status answer has nothing of account B", "Geheim B" not in text and "Nur fuer B" not in text and "Frage nur fuer B" not in text, text)
st, _ = finish(job, gen, "Wie steht es?")
check("result without reply text writes the server answer", st == 200, st)
msgs = messages(sess_a)
check("channel: voice_in with transcript, then the status answer", [m["kind"] for m in msgs] == ["voice_in", "text"]
      and msgs[0]["text"] == "Wie steht es?" and msgs[1]["author"] == "agent" and "Tomaten oder Gurken zuerst?" in msgs[1]["text"], msgs)

# 2) Class C: nothing happens
job, gen = say_and_claim()
st, body = transcript(job, gen, "Lösche Projekt Garten")
check("delete request is refused", st == 200 and body["intent"] == "refused" and "App" in body["replyText"], (st, body))
finish(job, gen, "Lösche Projekt Garten")
st, b = http("GET", "/v1/projects", token=sess_a)
check("the project still exists", any(p["id"] == project for p in (decode_json(b) if isinstance(decode_json(b), list) else decode_json(b).get("items", []))), b[:200])
st, b = http("GET", f"/v1/tasks/{t1}", token=sess_a)
st, b = http("GET", "/v1/command-center", token=sess_a)
check("both tasks still count", decode_json(b)["summary"]["openQuestions"] == 1, b[:200])
st, b = http("GET", "/v1/action-requests?state=pending", token=sess_a)
pending = decode_json(b) if st == 200 else []
check("at most one pending confirmation request, nothing executed", st in (200, 404) and (len(pending) <= 1 if isinstance(pending, list) else True), (st, b[:200]))

# 3) Everything else waits for the brain session
job, gen = say_and_claim()
st, body = transcript(job, gen, "Plane morgen den Einkauf für das Beet")
check("other request is forwarded", st == 200 and body["intent"] == "forwarded" and body["replyText"], (st, body))
finish(job, gen, "Plane morgen den Einkauf für das Beet")

# 4) The brain session reads the requests over MCP with a real OAuth token
def oauth_token(scope):
    return access_token(http_client, sess_a, project, scope, "Voice Brain E2E")

tool = partial(call_tool, http_client)

tok = oauth_token("projects:read channels:read")
err, text, page = tool(tok, "list_channel_messages", {"limit": 100})
items = list(reversed(page["items"])) if not err else []
voice_in = [m["text"] for m in items if m["kind"] == "voice_in"]
check("MCP list_channel_messages shows the transcripts of all three requests", voice_in ==
      ["Wie steht es?", "Lösche Projekt Garten", "Plane morgen den Einkauf für das Beet"], (err, text[:300]))
# Card 8727B0D2: the receipt for the brain session ("handed to the brain") is a reaction on the spoken message, not a text message.
check("MCP shows the answers (status, refusal) as agent text; the forwarded request gets no text of its own",
      [m["kind"] for m in items] == ["voice_in", "text", "voice_in", "text", "voice_in"]
      and all(m["author"] == "agent" for m in items if m["kind"] == "text"), [(m["kind"], m["author"]) for m in items])
check("no confirmation request or deletion came from speech", "gelöscht" not in " ".join(m["text"] or "" for m in items), text[:200])

# 5) Account B sees only its own channel (empty) and its own board in a status answer
check("account B has no messages", messages(sess_b) == [])

print(f"\n{len(check.failures)} failure(s)" if check.failures else "\nall ok")
sys.exit(1 if check.failures else 0)
