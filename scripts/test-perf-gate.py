#!/usr/bin/env python3
"""Offline test of the speed gate (card 0192C7E4): what `perf-e2e.py check` refuses, and that docker-publish runs it before a push."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIG = ("board_big", "tasks_of_big_project", "card_context", "card_attachments", "card_comments")
OWN = ("planning_today", "planning_upcoming", "planning_up_next", "planning_board", "overview_now", "feed")


def check(single_ms=100, size=30_000, load=None, errors=0):
    measured = {name: {"status": 200, "p95": single_ms, "bytes": size} for name in BIG}
    measured |= {name: {"status": 200, "p95": 100, "queries": 10} for name in OWN}
    loaded = {"endpoints": {name: {"p95": ms} for name, ms in (load or {}).items()}, "errors": errors}
    with tempfile.TemporaryDirectory() as work:
        Path(work, "measure.json").write_text(json.dumps(measured))
        Path(work, "load.json").write_text(json.dumps(loaded))
        run = subprocess.run([sys.executable, str(ROOT / "scripts/perf-e2e.py"), "check",
                              f"{work}/measure.json", f"{work}/load.json"], capture_output=True, text=True)
    return run.returncode, run.stdout


failed = []


def expect(label, condition, output=""):
    print(("ok   " if condition else "FAIL ") + label)
    if not condition:
        failed.append(label)
        print(output)


code, out = check(load={"board_big": 90, "create_task": 120})
expect("all targets met passes without a missed line", code == 0 and "target missed" not in out, out)
code, out = check(load={"command_center_account": 700, "command_center_project": 300})
expect("a known miss under load passes and is named", code == 0 and out.count("target missed") == 2, out)
code, out = check(load={"command_center_account": 1600})
expect("a regression of a known miss fails", code == 1 and "command_center_account" in out, out)
code, out = check(load={"board_big": 101})
expect("the board is held to its target under load", code == 1 and "board_big" in out, out)
code, out = check(load={"tasks_of_big_project": 101})
expect("the big task list is held to its target under load", code == 1, out)
code, out = check(load={"card_comments": 101})
expect("any other read is held to the read target", code == 1, out)
code, out = check(load={"create_task": 151})
expect("a write is held to the write target", code == 1, out)
code, out = check(load={"overview_now": 900, "planning_today": 280})
expect("an endpoint with its own limit is judged by it", code == 0 and "target missed" not in out, out)
code, out = check(load={"planning_today": 400})
expect("an endpoint over its own limit fails", code == 1, out)
code, out = check(single_ms=200)
expect("a slow single request fails", code == 1, out)
code, out = check(size=200_000)
expect("a heavy answer fails", code == 1, out)
code, out = check(errors=1)
expect("errors under load fail", code == 1, out)

workflow = (ROOT / ".github/workflows/docker-publish.yml").read_text()
gate = workflow.find("scripts/perf-e2e.sh todo-smoke:")
push = workflow.find("push-by-digest=true")
expect("the speed gate runs on the built image before anything is pushed", 0 <= gate < push)

sys.exit(1 if failed else 0)
