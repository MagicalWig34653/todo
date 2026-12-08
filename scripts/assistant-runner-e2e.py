#!/usr/bin/env python3
"""End-to-end check of the side-bar assistant (Chat 10b) with the REAL todo-runner and the REAL claude CLI.
Usage: assistant-runner-e2e.py BASE_URL SESSION_ADMIN SESSION_OTHER SCRATCH   (env E2E_RUNNER_BIN, E2E_CLAUDE)
Order: access (other account refused, asks Lino) -> question with no runner (waiting/runner_offline) -> runner pairs and starts
-> the stored question is answered by the real claude with a source chip -> history -> released runner answers Vaty with Vaty's
rights only -> 10c: order to the brain proposed by the real claude, sent with one
tap (env E2E_AFTER_SETUP: optional script `setup|read BASE SESSION PROJECT SCRATCH` for the receiving side)
-> release off -> delete -> nothing of the contents is left on the runner's side (claude config, runner folder, log)."""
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

vaty, vaty_id, admin_id = os.environ["E2E_SESSION_VATY"], os.environ["E2E_ID_VATY"], os.environ["E2E_ID_ADMIN"]
# Never printed: if this marker shows up in any claude folder, the runner's claude call stored it.
marker = "QZ" + uuid.uuid4().hex[:10].upper()
shown = lambda text: text.replace(marker, "<Merkzeichen>").replace("\n", " ")

# access: rows of the list only, the admin flag alone is not enough
check("admin without entry: not available", http("GET", "/v1/assistant/status")[1].get("available") is False)
for who in (admin_id, vaty_id):
    check("admin adds account to the list", http("PUT", f"/v1/admin/assistant-access/accounts/{who}")[0] in (200, 204))
st = http("GET", "/v1/assistant/status", token=other)[1]
check("other account: assistant not available", st.get("available") is False, st)
check("other account: message refused (403)", http("POST", "/v1/assistant/messages", {"text": "hallo", "clientUUID": str(uuid.uuid4())}, token=other)[0] == 403)
check("other account: ask Lino", http("POST", "/v1/assistant/access-requests", token=other)[0] == 200 and http("GET", "/v1/assistant/status", token=other)[1].get("requested") is True)
adm = http("GET", "/v1/admin/assistant-access")[1]
check("admin sees the request", len(adm.get("requests", [])) == 1, adm)
st = http("GET", "/v1/assistant/status")[1]
check("listed admin: available, runner offline", st.get("available") is True and st.get("runner") == "offline", st)

# world with a card the answer can name
project = http("POST", "/v1/projects", {"name": "Assistent E2E"})[1]["id"]
task = http("POST", "/v1/tasks", {"projectID": project, "title": f"Mockups fürs Handy ergänzen {marker}"})[1]
ctx = {"projectID": project}
q = "Welche Karte ist in diesem Projekt offen? Antworte in einem Satz und nenne den Titel."
code, res = http("POST", "/v1/assistant/messages", {"text": q, "clientUUID": str(uuid.uuid4()), "context": ctx})
conv = res.get("conversationID")
check("question accepted while the runner is off", code == 201 and conv, (code, res))
msg = http("GET", f"/v1/assistant/conversations/{conv}")[1]["messages"][0]
check("state waiting / runner_offline", msg.get("state") == "waiting" and msg.get("waitReason") == "runner_offline", msg)

# runner
home = os.path.join(scratch, "runner-home"); os.makedirs(home, exist_ok=True)
env = dict({k: v for k, v in os.environ.items() if not k.startswith("CLAUDE") or k == "CLAUDE_CONFIG_DIR"}, TODO_RUNNER_HOME=home, TODO_RUNNER_SECRETS="file", TODO_RUNNER_CLAUDE=claude, TODO_RUNNER_INTERVAL="1", TODO_RUNNER_ASSISTANT_POLL="1")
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
        print("answer:", shown(a["text"])[:300])
        check("answer is not empty and names the card", "Mockups" in a["text"], shown(a["text"])[:200])
        check("source chip points at the card", any(s.get("id", "").lower() == task["id"].lower() for s in a.get("sources", [])), a.get("sources"))
        check("question is answered", next(m for m in ms if m["role"] == "user")["state"] == "answered")
    # Vaty: own project, Lino's project stays invisible
    own = http("POST", "/v1/projects", {"name": "Vaty E2E"}, token=vaty)[1]["id"]
    vtask = http("POST", "/v1/tasks", {"projectID": own, "title": f"Zahnarzt anrufen {marker}"}, token=vaty)[1]
    st = http("GET", "/v1/assistant/status", token=vaty)[1]
    check("Vaty before the release: no runner paired for him", st.get("available") is True and st.get("paired") is False, st)
    runners = http("GET", "/v1/admin/assistant-access")[1].get("runners", [])
    check("admin sees the own runner", len(runners) == 1, runners)
    check("admin releases the runner", http("PUT", f"/v1/admin/assistant-access/runners/{runners[0]['deviceID']}")[0] in (200, 204))
    check("Vaty: runner online", bool(wait_for(lambda: http("GET", "/v1/assistant/status", token=vaty)[1].get("runner") == "online", 60)))
    code, res = http("POST", "/v1/assistant/messages", {"text": "Welche Karten sind bei mir offen? Nenne alle Titel in einem Satz.", "clientUUID": str(uuid.uuid4())}, token=vaty)
    vconv = res.get("conversationID")
    check("Vaty's question accepted", code == 201 and vconv, (code, res))
    def vanswered():
        ms = http("GET", f"/v1/assistant/conversations/{vconv}", token=vaty)[1]["messages"]
        return ms if any(m["role"] == "assistant" for m in ms) else None
    vms = wait_for(vanswered, 240)
    check("the real claude on Lino's runner answered Vaty", bool(vms), "no answer in 240 s; see runner.log")
    if vms:
        a = next(m for m in vms if m["role"] == "assistant")
        print("answer for Vaty:", shown(a["text"])[:300])
        ids = [s.get("id", "").lower() for s in a.get("sources", [])]
        check("names Vaty's card, source chip on it", "Zahnarzt" in a["text"] and vtask["id"].lower() in ids, a.get("sources"))
        check("nothing of Lino's project", "Mockups" not in a["text"] and task["id"].lower() not in ids, shown(a["text"])[:200])
    # 10c (ADR 0052): the real claude proposes an order to the brain; only the tap sends it, with Vaty's rights
    mine = f"/v1/assistant/conversations/{vconv}"
    brain_read = None
    if os.environ.get("E2E_AFTER_SETUP"):  # a reader on the brain's side that must exist before the order is sent
        brain_read = subprocess.run([sys.executable, "-I", "-B", os.environ["E2E_AFTER_SETUP"], "setup", base, vaty, own, scratch])
        check("brain side connected", brain_read.returncode == 0)
    code, res = http("POST", "/v1/assistant/messages", {"conversationID": vconv, "text": "Gib dem Brain den Auftrag, die Telefonnummer an der Karte „Zahnarzt anrufen“ zu ergänzen.", "clientUUID": str(uuid.uuid4())}, token=vaty)
    check("Vaty's order request accepted", code == 201, (code, res))
    def proposed():
        return next((m for m in http("GET", mine, token=vaty)[1]["messages"] if m.get("action")), None)
    m = wait_for(proposed, 240)
    check("the real claude proposed an action", bool(m), "no proposal in 240 s; see runner.log")
    if m:
        action = m["action"]
        print("proposal:", action["kind"], "|", shown(action["text"])[:200])
        check("order to the brain, not sent, on Vaty's card", action["kind"] == "brain_order" and action["state"] == "proposed" and action["taskID"].lower() == vtask["id"].lower(), action["kind"] + " " + action["state"])
        comments = lambda: http("GET", f"/v1/tasks/{vtask['id']}/comments", token=vaty)[1]
        check("nothing on the card before the tap", comments() == [])
        code, sent = http("POST", f"/v1/assistant/messages/{m['id']}/action/send", {}, token=vaty)
        check("one tap sends it", code == 200 and sent["action"]["state"] == "sent", (code, sent.get("reason")))
        got = comments()
        check("the card carries the order as Vaty's own comment", len(got) == 1 and got[0]["authorKind"] == "person" and got[0]["body"].startswith("Auftrag ans Brain: "), len(got))
        if os.environ.get("E2E_AFTER_SETUP"):
            r = subprocess.run([sys.executable, "-I", "-B", os.environ["E2E_AFTER_SETUP"], "read", base, vaty, own, scratch])
            check("the brain's watcher hands the order to the brain", r.returncode == 0)
    check("Lino does not see Vaty's conversation in the list", all(c["id"] != vconv for c in http("GET", "/v1/assistant/conversations")[1]))
    check("Lino cannot open Vaty's conversation (404)", http("GET", f"/v1/assistant/conversations/{vconv}")[0] == 404)
    check("release off", http("DELETE", f"/v1/admin/assistant-access/runners/{runners[0]['deviceID']}")[0] in (200, 204))
    st = http("GET", "/v1/assistant/status", token=vaty)[1]
    check("Vaty after the release ended: no runner", st.get("paired") is False and st.get("runner") == "offline", st)
    hist = http("GET", "/v1/assistant/conversations")[1]
    check("earlier conversation listed", any(c["id"] == conv for c in hist), hist)
    check("other account cannot read it (403, no access)", http("GET", f"/v1/assistant/conversations/{conv}", token=other)[0] == 403)
    check("delete conversation", http("DELETE", f"/v1/assistant/conversations/{conv}")[0] == 204)
finally:
    runner.terminate()
    try: runner.wait(10)
    except Exception: runner.kill()
# nothing of the contents on the runner's side
roots = [os.path.expanduser("~/.claude"), home, os.path.join(scratch, "runner.log")]
if os.environ.get("CLAUDE_CONFIG_DIR"): roots.append(os.environ["CLAUDE_CONFIG_DIR"])
hits = subprocess.run(["grep", "-rlsaF", marker, *roots], capture_output=True, text=True).stdout.split()
check("no content of the questions left in claude folders, runner folder or runner log", not hits, hits[:5])
print("searched:", ", ".join(r.replace(os.path.expanduser("~"), "~") for r in roots))
with open(os.path.join(scratch, "runner.log")) as f: print("runner.log:\n" + shown(f.read())[-1200:])
print(f"\n{len(failures)} failure(s)")
sys.exit(1 if failures else 0)
