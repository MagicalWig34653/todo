#!/usr/bin/env python3
"""End-to-end check of card 395200D3: the real backend gets SIGTERM while long polls are open (rolling update in the swarm).

The waits must be answered at once, the process must end with status 0 and the log must not hold a fatal error.
Usage: shutdown-e2e.py APP_BINARY SCRATCH_DIR PORT   (empty SQLite database in SCRATCH_DIR, nothing else is touched)
"""
import http.client, os, signal, subprocess, sys, threading, time, urllib.request

from e2e_lib import Checks, HTTP, seed_account

app, scratch, port = sys.argv[1], sys.argv[2], int(sys.argv[3])
base = f"http://127.0.0.1:{port}"
database = os.path.join(scratch, "e2e.sqlite")
env = dict(os.environ, DATABASE_DRIVER="sqlite", DB_NAME=database, RP_ID="localhost", RP_ORIGIN=f"http://localhost:{port}",
           BOOTSTRAP_TOKEN="e2e-bootstrap-only")


check = Checks(600)


http_client = HTTP(base, timeout=40, follow_redirects=True)


def get(path, token):
    try:
        return http_client.json("GET", path, token=token)
    except (OSError, http.client.HTTPException) as error:
        return -1, repr(error)


subprocess.run([app, "migrate", "--yes"], env=env, check=True, capture_output=True)
_, token = seed_account("Shutdown E2E", lifetime_seconds=3600, sqlite_path=database)

for round_number in (1, 2, 3):
    log_path = os.path.join(scratch, f"backend-{round_number}.log")
    with open(log_path, "wb") as log:
        process = subprocess.Popen([app, "serve", "--hostname", "127.0.0.1", "--port", str(port)], env=env, stdout=log, stderr=subprocess.STDOUT)
    try:
        for _ in range(200):
            try:
                with urllib.request.urlopen(base + "/health/ready", timeout=1): break
            except Exception: time.sleep(0.2)
        status, head = get("/v1/sync/head", token)
        check(f"round {round_number}: backend ready and head answers", status == 200, head)
        results = []
        waits = [threading.Thread(target=lambda n=n: results.append(get(
            f"/v1/sync/wait?since={head['token']}&timeout=25&client=e2e-tab-000{n}", token))) for n in range(3)]
        for w in waits: w.start()
        time.sleep(1.5)
        check(f"round {round_number}: three long polls are open", all(w.is_alive() for w in waits), results)
        started = time.time()
        process.send_signal(signal.SIGTERM)
        try: code = process.wait(timeout=20)
        except subprocess.TimeoutExpired: code = "timeout"
        for w in waits: w.join(timeout=20)
        took = time.time() - started
        check(f"round {round_number}: process ends with status 0 after SIGTERM", code == 0, code)
        check(f"round {round_number}: shutdown does not wait for the long poll deadline ({took:.1f} s)", took < 8, took)
        check(f"round {round_number}: every open wait got 200 with retryAfter",
              len(results) == 3 and all(s == 200 and b.get("retryAfter") == 2 and b.get("changed") is False for s, b in results), results)
        text = open(log_path, errors="replace").read()
        check(f"round {round_number}: no fatal error in the log", "Fatal error" not in text and "Assertion failed" not in text, text[-600:])
    finally:
        if process.poll() is None:
            process.kill(); process.wait()

print(f"{check.passed} ok, {len(check.failures)} failed")
sys.exit(1 if check.failures else 0)
