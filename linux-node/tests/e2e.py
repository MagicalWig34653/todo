#!/usr/bin/env python3
"""End to end on a real Linux machine with systemd, as root: install with the one command, run the fixed job kinds under
full load, remove, and count that nothing stays behind.

    E2E_REPO=https://github.com/OWNER/REPO E2E_COMMIT=<pushed sha> sudo -E python3 -I linux-node/tests/e2e.py

The server is the test double from fake_server.py on 127.0.0.1; the jobs fetch the given commit from the repository.
"""
import os
import pty
import pwd
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import fake_server  # noqa: E402

REPO, COMMIT = os.environ["E2E_REPO"], os.environ["E2E_COMMIT"]
SLICE = Path("/sys/fs/cgroup/todolino.slice")
CREATED = ["/etc/todolino-node", "/var/lib/todolino-node", "/usr/local/bin/todolino-node",
           "/etc/systemd/system/todolino.slice", "/etc/systemd/system/todolino-node.service"]


def out(*argv, check=True):
    result = subprocess.run(argv, capture_output=True, text=True)
    if check and result.returncode:
        raise SystemExit(f"FAILED {' '.join(argv)}: {result.stdout}{result.stderr}")
    return result.stdout + result.stderr


def listeners():
    """Listening TCP and UDP sockets as protocol and local address."""
    return sorted({f"{f[0]} {f[4]}" for f in map(str.split, out("ss", "-tulnH").splitlines())})


def snapshot():
    return {"listeners": listeners(), "users": sorted(u.pw_name for u in pwd.getpwall()),
            "loops": out("losetup", "-a").count("todolino"),
            "units": out("systemctl", "list-units", "--all", "--no-legend", "--plain", "todolino*").split(),
            "files": [p for p in CREATED if os.path.exists(p)],
            "overrides": [str(p) for p in Path("/run/systemd").glob("*/todolino*")]}


def check(condition, text):
    print(("ok      " if condition else "FAILED  ") + text, flush=True)
    if not condition:
        print(out("journalctl", "-u", "todolino-node", "--no-pager", "-n", "80", check=False))
        raise SystemExit(1)


def at_terminal(command, answer):
    """Runs the command with a terminal of its own, as a person would, and answers the one question."""
    pid, master = pty.fork()
    if pid == 0:
        os.execvp(command[0], command)
    text, answered = b"", False
    while True:
        try:
            block = os.read(master, 4096)
        except OSError:
            break
        if not block:
            break
        text += block
        if not answered and b"[j/N]" in text:
            os.write(master, f"{answer}\n".encode())
            answered = True
    os.waitpid(pid, 0)
    return text.decode(errors="replace")


def job(state, directory, seconds=300, **extra):
    value = {"id": str(uuid.uuid4()), "kind": "test", "recipe": "python-unittest", "cloneURL": REPO, "commit": COMMIT,
             "directory": directory, "timeoutSeconds": seconds, **extra}
    state.queue.append(value)
    return value["id"]


def result(state, job_id, within=420):
    deadline = time.time() + within
    while time.time() < deadline:
        for done, body in state.results:
            if done == job_id:
                for line in body.get("output", "").splitlines():
                    if line.startswith(("MEASURED cpu", "MEASURED disk", "MEASURED blocked", "MEASURED closed")):
                        print("        " + line)
                return body
        time.sleep(1)
    check(False, f"no result for job {job_id}")


def main():
    before = snapshot()
    check(not before["files"] and "todolino-job" not in before["users"], "nothing of Todolino on the machine before")
    server = fake_server.start()
    state, url = server.state, f"http://127.0.0.1:{server.server_port}"
    own_port = f"tcp 127.0.0.1:{server.server_port}"
    installer = Path(tempfile.mkdtemp()) / "install.sh"
    installer.write_text(out("sh", str(HERE.parent / "build-installer.sh"), url))
    code = state.new_code()
    command = ["sh", str(installer), code, "--cpu", "25", "--ram", "25", "--disk", "5"]
    paired = False
    try:
        shown = at_terminal(command, "n")
        check("Abgebrochen" in shown and snapshot() == {**before, "listeners": listeners()}, "answered no: nothing changed")
        shown = at_terminal(command, "j")
        paired = True
        print(shown)
        check("Verbunden" in shown, "one command, one question, answered yes")
        check(out("systemctl", "is-active", "todolino-node").strip() == "active", "one command installed the service")
        check([x for x in listeners() if x not in before["listeners"] and x != own_port] == [], "no new open port")
        check("todolino" not in out("ss", "-tulnp"), "the program listens nowhere")
        check("schon eingebunden" in out(*command, check=False), "a second pairing is refused")

        selfcheck = str(uuid.uuid4())
        state.queue.append({"id": selfcheck, "kind": "selfcheck"})
        check(result(state, selfcheck)["outcome"] == "passed", "built-in self check")

        cpus = os.cpu_count()
        ram = os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
        quota, period = (SLICE / "cpu.max").read_text().split()
        check(int(quota) * 100 == int(period) * cpus * 25, f"slice: {int(quota) / int(period)} of {cpus} cores")
        check(abs(int((SLICE / "memory.max").read_text()) - ram * 0.25) < 2 ** 20, "slice: 25 % of the memory")
        check("5.0G" in out("df", "-h", "--output=size", "/var/lib/todolino-node/work")
              or "4.9G" in out("df", "-h", "--output=size", "/var/lib/todolino-node/work"), "work volume of 5 GB")

        body = result(state, job(state, "linux-node/tests/stress"))
        if body["outcome"] != "passed":
            print(body.get("output"))
        check(body["outcome"] == "passed", "full load: processor and disk limit hold, closed area, no home network")

        body = result(state, job(state, "linux-node/tests/stress-memory"))
        held = [int(x.split()[2]) for x in body["output"].splitlines() if x.startswith("MEASURED memory")]
        peak = int((SLICE / "memory.peak").read_text())
        print(f"        MEASURED memory: {held[-1]} MB held, slice peak {peak / 2 ** 20:.0f} MB, "
              f"limit {ram * 0.25 / 2 ** 20:.0f} MB")
        check(body["outcome"] == "failed" and held[-1] * 2 ** 20 <= ram * 0.25 and peak <= ram * 0.25 + 2 ** 20,
              "memory beyond the limit: the job is ended")
        check(out("systemctl", "is-active", "todolino-node").strip() == "active", "the program survived it")

        body = result(state, job(state, "linux-node/tests/stress-hang", seconds=30))
        check(body["outcome"] == "timedOut" and body["seconds"] <= 45, f"time limit of 30 s: ended after {body['seconds']} s")

        bad = job(state, "", kind="shell")
        check(result(state, bad)["outcome"] == "rejected", "a kind that is not fixed is rejected")

        state.heartbeat_answer = {"limits": {"cpu": 10, "ram": 90}}
        time.sleep(20)
        quota, period = (SLICE / "cpu.max").read_text().split()
        check(int(quota) * 100 == int(period) * cpus * 10, "Todolino lowered the processor limit")
        check(int((SLICE / "memory.max").read_text()) <= ram * 0.25 + 2 ** 20, "Todolino cannot raise the memory limit")
        state.heartbeat_answer = {}

        running = job(state, "linux-node/tests/stress-hang")
        deadline = time.time() + 60
        while time.time() < deadline and "todolino-job-" not in out("systemctl", "list-units", "todolino-job-*"):
            time.sleep(1)
        shown = out("todolino-node", "remove", "--yes", "--now")
        print(shown)
        paired = False
        check("Restlos entfernt" in shown, "removed and counted while a job was running")
        check(result(state, running, within=5)["outcome"] == "requeued", "the running job went back to the queue")
        check(state.removed and state.removed[-1]["left"] == [], "Todolino was told")
    finally:
        if paired:
            print(out("journalctl", "-u", "todolino-node", "--no-pager", "-n", "60", check=False))
            print(out("todolino-node", "remove", "--yes", "--now", check=False))

    reuse = at_terminal(command, "j")
    check("Einmalcode gilt nicht" in reuse, "the used code is refused")

    # "Remove" clicked in Todolino: the device removes itself and reports back.
    reports = len(state.removed)
    out(*command[:2], state.new_code(), *command[3:], "--yes")
    state.heartbeat_answer = {"command": "remove"}
    deadline = time.time() + 120
    while time.time() < deadline and (len(state.removed) == reports or any(os.path.exists(p) for p in CREATED)):
        time.sleep(2)
    check(len(state.removed) > reports and state.removed[-1]["left"] == [] and not any(map(os.path.exists, CREATED)),
          "removed from Todolino, without anyone at the device")
    time.sleep(3)
    server.shutdown()
    server.server_close()
    after = snapshot()
    for name in before:
        if before[name] != after[name]:
            print(f"        {name} before {before[name]}\n        {name} after  {after[name]}")
    check(not after["files"] and not after["units"] and not after["loops"], "no file, unit or loop device left")
    check(not after["overrides"], f"no unit settings left under /run {after['overrides']}")
    check("todolino-job" not in after["users"] and not SLICE.exists(), "no user and no control group left")
    check(after["listeners"] == before["listeners"], "same listening sockets as before")
    check("todolino" not in out("findmnt", "-n", "-o", "TARGET"), "no mount left")
    print("e2e passed")


if __name__ == "__main__":
    main()
