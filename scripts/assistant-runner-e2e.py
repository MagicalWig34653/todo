#!/usr/bin/env python3
"""End-to-end check of the side-bar assistant (Chat 10b) with the REAL todo-runner and the REAL claude CLI.
Usage: assistant-runner-e2e.py BASE_URL SESSION_ADMIN SESSION_OTHER SCRATCH   (env E2E_RUNNER_BIN, E2E_CLAUDE)
Order: access (other account refused, asks Lino) -> question with no runner (waiting/runner_offline) -> runner pairs and starts
-> the stored question is answered by the real claude with a source chip -> history -> withdraw -> delete."""
import json, os, subprocess, sys, time, urllib.error, urllib.request, uuid
base, sess, other, scratch = sys.argv[1:5]
runner_bin, claude = os.environ["E2E_RUNNER_BIN"], os.environ["E2E_CLAUDE"]
failures = []
def check(name, cond, detail=""):
    print(("ok   " if cond else "FAIL ") + name + ("" if cond else f" {detail}"))
    if not cond: failures.append(name)
def http(method, path, body=None, token=sess):
    h = {"Authorization": f"Bearer {token}"}
    data = None
    if body is not None: data = json.dumps(body).encode(); h["Content-Type"] = "application/json"
    req = urllib.request.Request(base + path, method=method, data=data, headers=h)
    try:
        with urllib.request.urlopen(req) as r: raw, status = r.read(), r.status
    except urllib.error.HTTPError as e: raw, status = e.read(), e.code
    try: return status, json.loads(raw)
    except Exception: return status, {}
def wait_for(cond, timeout=180, step=1.0):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = cond()
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None

# access
st = http("GET", "/v1/assistant/status", token=other)[1]
check("other account: assistant not available", st.get("available") is False, st)
check("other account: message refused (403)", http("POST", "/v1/assistant/messages", {"text": "hallo", "clientUUID": str(uuid.uuid4())}, token=other)[0] == 403)
check("other account: ask Lino", http("POST", "/v1/assistant/access-requests", token=other)[0] == 200 and http("GET", "/v1/assistant/status", token=other)[1].get("requested") is True)
adm = http("GET", "/v1/admin/assistant-access")[1]
check("admin sees the request", len(adm.get("requests", [])) == 1, adm)
st = http("GET", "/v1/assistant/status")[1]
check("admin: available, runner offline", st.get("available") is True and st.get("runner") == "offline", st)

# world with a card the answer can name
project = http("POST", "/v1/projects", {"name": "Assistent E2E"})[1]["id"]
task = http("POST", "/v1/tasks", {"projectID": project, "title": "Mockups fürs Handy ergänzen"})[1]
ctx = {"projectID": project}
q = "Welche Karte ist in diesem Projekt offen? Antworte in einem Satz und nenne den Titel."
code, res = http("POST", "/v1/assistant/messages", {"text": q, "clientUUID": str(uuid.uuid4()), "context": ctx})
conv = res.get("conversationID")
check("question accepted while the runner is off", code == 201 and conv, (code, res))
msg = http("GET", f"/v1/assistant/conversations/{conv}")[1]["messages"][0]
check("state waiting / runner_offline", msg.get("state") == "waiting" and msg.get("waitReason") == "runner_offline", msg)

# runner
home = os.path.join(scratch, "runner-home"); os.makedirs(home, exist_ok=True)
env = dict(os.environ, TODO_RUNNER_HOME=home, TODO_RUNNER_SECRETS="file", TODO_RUNNER_CLAUDE=claude, TODO_RUNNER_INTERVAL="1", TODO_RUNNER_ASSISTANT_POLL="1")
pairing = http("POST", "/v1/agents/devices", {"label": "E2E runner"})[1]
r = subprocess.run([runner_bin, "pair", base, pairing["code"]], env=env, capture_output=True, text=True, timeout=60)
check("runner paired", r.returncode == 0, r.stdout + r.stderr)
runner = subprocess.Popen([runner_bin, "run"], env=env, stdout=open(os.path.join(scratch, "runner.log"), "w"), stderr=subprocess.STDOUT)
try:
    check("runner online with capability", bool(wait_for(lambda: http("GET", "/v1/assistant/status")[1].get("runner") == "online", 60)))
    def answered():
        ms = http("GET", f"/v1/assistant/conversations/{conv}")[1]["messages"]
        return ms if any(m["role"] == "assistant" for m in ms) else None
    ms = wait_for(answered, 240)
    check("the real claude answered the stored question", bool(ms), "no answer in 240 s; see runner.log")
    if ms:
        a = next(m for m in ms if m["role"] == "assistant")
        print("answer:", a["text"][:300].replace("\n", " "))
        check("answer is not empty and names the card", "Mockups" in a["text"], a["text"][:200])
        check("source chip points at the card", any(s.get("id", "").lower() == task["id"].lower() for s in a.get("sources", [])), a.get("sources"))
        check("question is answered", next(m for m in ms if m["role"] == "user")["state"] == "answered")
    hist = http("GET", "/v1/assistant/conversations")[1]
    check("earlier conversation listed", any(c["id"] == conv for c in hist), hist)
    check("other account cannot read it (403, no access)", http("GET", f"/v1/assistant/conversations/{conv}", token=other)[0] == 403)
    check("delete conversation", http("DELETE", f"/v1/assistant/conversations/{conv}")[0] == 204)
finally:
    runner.terminate()
    try: runner.wait(10)
    except Exception: runner.kill()
print(f"\n{len(failures)} failure(s)")
sys.exit(1 if failures else 0)
