#!/usr/bin/env python3
"""Performance run against a disposable backend (card 0192C7E4): seed data, measure endpoints, run load, check limits.

    perf-e2e.py seed    BASE SESSION STATE.json
    perf-e2e.py measure BASE SESSION STATE.json OUT.json [--db-container NAME | --db-host H]
    perf-e2e.py load    BASE SESSION STATE.json OUT.json [--writers 40] [--seconds 60]
    perf-e2e.py check   MEASURE.json LOAD.json          (fails when a limit is exceeded)

Never point this at a live system.
"""

import argparse
import gzip
import hashlib
import http.client
import json
import os
import random
import struct
import subprocess
import sys
import threading
import time
import urllib.parse
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_lib  # noqa: E402

READ_P95_MS = 100
WRITE_P95_MS = 150
BIG_P95_MS = 150
BIG_BYTES = 150 * 1000


class Client:
    """One keep-alive connection per thread; returns status, decoded body and the size on the wire."""

    def __init__(self, base, token):
        url = urllib.parse.urlparse(base)
        self.host, self.port, self.token = url.hostname, url.port, token
        self.local = threading.local()

    def raw(self, method, path, body=None, headers=None, token=None):
        headers = {"Authorization": f"Bearer {token or self.token}", "Accept-Encoding": "gzip", **(headers or {})}
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
            headers.setdefault("Content-Type", "application/json")
        for attempt in (1, 2):
            conn = getattr(self.local, "conn", None)
            if conn is None:
                conn = self.local.conn = http.client.HTTPConnection(self.host, self.port, timeout=120)
            try:
                started = time.perf_counter()
                conn.request(method, path, body=body, headers=headers)
                reply = conn.getresponse()
                payload = reply.read()
                elapsed = (time.perf_counter() - started) * 1000
                return reply.status, payload, dict((k.lower(), v) for k, v in reply.getheaders()), elapsed
            except (http.client.HTTPException, ConnectionError):
                conn.close()
                self.local.conn = None
                if attempt == 2 or method != "GET":
                    raise

    def call(self, method, path, body=None, expected=(200, 201, 204), **kwargs):
        status, payload, headers, _ = self.raw(method, path, body, **kwargs)
        if status not in expected:
            raise SystemExit(f"{method} {path} returned HTTP {status}: {payload[:300]!r}")
        if headers.get("content-encoding") == "gzip":
            payload = gzip.decompress(payload)
        return json.loads(payload) if payload and "json" in headers.get("content-type", "") else payload


# --- data --------------------------------------------------------------------------------------------------------


def png(seed, width, height):
    """A valid RGB PNG with a screenshot-like mix of flat areas and noise (deterministic per seed)."""
    rng = random.Random(seed)
    rows = []
    noise = rng.randbytes(width * 3 * 64)
    for y in range(height):
        if (y // 40) % 3 == 0:
            start = rng.randrange(0, 63) * width * 3
            rows.append(b"\0" + noise[start:start + width * 3])
        else:
            rows.append(b"\0" + bytes(((seed * 37 + y) % 256, (y // 3) % 256, 180)) * width)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    head = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(b"".join(rows), 1)) + chunk(b"IEND", b"")


def upload(client, task, filename, media, data):
    capability = client.call("POST", "/v1/attachments/begin", {
        "taskID": task, "filename": filename, "role": "result", "mediaType": media, "size": len(data),
        "checksum": hashlib.sha256(data).hexdigest()})
    client.call("PUT", capability["uploadURL"], data, token=capability["token"],
                headers={"Content-Type": "application/octet-stream"})
    client.call("POST", f"/v1/attachments/{capability['attachmentID']}/complete", {})
    return capability["attachmentID"]


def seed(args):
    client = Client(args.base, args.session)
    rng = random.Random(1)
    words = "server board card agent review question upload preview release deploy build test plan status".split()

    def text(count):
        return " ".join(rng.choice(words) for _ in range(count))

    pool = ThreadPoolExecutor(max_workers=4)

    def project(name):
        item = client.call("POST", "/v1/projects", {"name": name})
        client.call("POST", f"/v1/projects/{item['id']}/columns/template", {"source": "status"})
        columns = client.call("GET", f"/v1/projects/{item['id']}/columns")
        return item["id"], [c["id"] for c in columns]

    def cards(project_id, columns, count, done_share):
        def one(index):
            roll = rng.random()
            column = columns[-1] if roll < done_share else columns[0] if roll < done_share + 0.25 else columns[1]
            return client.call("POST", "/v1/tasks", {
                "projectID": project_id, "columnID": column, "title": f"Card {index:04d} {text(5)}",
                "description": text(120)})["id"]
        return list(pool.map(one, range(count)))

    big, big_columns = project("Perf big project")
    big_tasks = cards(big, big_columns, args.cards, 0.65)
    print(f"big project: {len(big_tasks)} cards", flush=True)
    others = []
    for index in range(args.projects):
        other, other_columns = project(f"Perf project {index:02d}")
        others.append({"id": other, "tasks": cards(other, other_columns, args.cards_per_project, 0.6)})
    print(f"other projects: {args.projects} x {args.cards_per_project}", flush=True)

    every = big_tasks + [t for p in others for t in p["tasks"]]

    def details(task):
        for _ in range(3):
            client.call("POST", f"/v1/tasks/{task}/comments", {"body": text(40)})
        for _ in range(3):
            client.call("POST", f"/v1/tasks/{task}/acceptance-criteria", {"text": text(10)})
        for percent in (10, 40):
            client.call("POST", f"/v1/tasks/{task}/progress-notes", {"note": text(30), "percent": percent})

    open_cards = client.call("GET", f"/v1/tasks?projectID={big}")
    open_ids = [t["id"] for t in open_cards if t["status"] != "done"]
    list(pool.map(details, rng.sample(every, min(300, len(every)))))
    for task in open_ids[:40]:
        client.call("POST", f"/v1/tasks/{task}/questions", {"prompt": text(12), "options": ["A", "B"], "blocking": False})
    for task in open_ids[40:80]:
        client.call("POST", f"/v1/tasks/{task}/review", {"summary": text(20)})
    now = datetime.now(timezone.utc)

    def plan(item):
        index, task = item
        due = now + timedelta(days=(0, 0, -2, 3, 20)[index % 5], minutes=index % 60)
        client.call("PUT", f"/v1/planning/tasks/{task}", {
            "dueAt": due.strftime("%Y-%m-%dT%H:%M:%SZ"), "priority": index % 4, "reminders": []})

    list(pool.map(plan, enumerate(open_ids[:300])))
    print("comments, criteria, notes, questions, reviews, due dates", flush=True)

    heavy, medium = open_ids[100], open_ids[101]
    images = [png(seed_value, 1280, 800) for seed_value in range(12)]
    attachments = {}
    for task, count in ((heavy, args.attachments), (medium, args.attachments // 4)):
        def one(index, task=task):
            if index % 7 == 6:
                data = b"%PDF-1.7\n" + random.Random(index).randbytes(200_000) + b"\n%%EOF\n"
                return upload(client, task, f"report-{index:03d}.pdf", "application/pdf", data)
            # A trailing marker keeps the checksums distinct without building hundreds of images.
            data = images[index % len(images)] + task.encode() + struct.pack(">I", index)
            return upload(client, task, f"screenshot-{index:03d}.png", "image/png", data)
        attachments[task] = list(pool.map(one, range(count)))
    print(f"attachments: {[len(v) for v in attachments.values()]}, image size {len(images[0])}", flush=True)

    state = {"big": big, "bigColumns": big_columns, "heavy": heavy, "medium": medium,
             "heavyImage": attachments[heavy][0], "heavyPDF": attachments[heavy][6],
             "bigTasks": big_tasks, "openTasks": open_ids, "others": others}
    Path(args.state).write_text(json.dumps(state))


# --- measuring ---------------------------------------------------------------------------------------------------


def reads(state, compact):
    """The reads of opening the app, a big project and a card with many files (what the PWA requests)."""
    big, heavy, image = state["big"], state["heavy"], state["heavyImage"]
    # Exactly the requests of the project page (web/src/lib/projectLoad.ts).
    lean = "&includeLabels=true&compact=true&excerpt=true&doneLimit=50" if compact else ""
    board = f"/v1/projects/{big}/board" + ("?compact=true&doneLimit=50" if compact else "")
    return {
        "projects": "/v1/projects",
        "tasks_of_big_project": f"/v1/tasks?projectID={big}{lean}",
        "board_big": board,
        "board_small": f"/v1/projects/{state['others'][0]['id']}/board",
        "command_center_account": "/v1/command-center?scope=account&dashboard=true&updatesLimit=0&laneLimit=1&timeZone=Europe/Berlin",
        "command_center_project": f"/v1/command-center?scope=project&projectID={big}&view=list&limit=1&updatesLimit=50",
        "card_context": f"/v1/tasks/{heavy}/context",
        "card_attachments": f"/v1/tasks/{heavy}/attachments",
        "card_comments": f"/v1/tasks/{heavy}/comments",
        "attachment_preview": f"/v1/attachments/{image}/preview" + ("?size=small" if compact else ""),
        "attachment_download": f"/v1/attachments/{image}/download",
        "planning_today": "/v1/planning/today?timeZone=Europe/Berlin&includeOverdue=true",
        "planning_upcoming": "/v1/planning/upcoming?timeZone=Europe/Berlin",
        "planning_up_next": "/v1/planning/up-next?timeZone=Europe/Berlin",
        "planning_board": f"/v1/planning/board?projectID={big}&status=open",
        "overview_now": "/v1/overview/now",
        "feed": "/v1/feed",
    }


# Limits of their own (card 39D94974): p95 in ms, idle and under load, and the most database queries one call may take.
OWN_LIMITS = {
    "planning_today": (300, 20),
    "planning_upcoming": (300, 20),
    "planning_up_next": (600, 20),
    "planning_board": (300, 20),
    "overview_now": (1000, None),
    "feed": (300, 60),
}
# Endpoints that must meet the "board with 1,500 cards / card with 200 attachments" limit.
BIG_ENDPOINTS = ("board_big", "tasks_of_big_project", "card_context", "card_attachments")


def percentile(values, share):
    ordered = sorted(values)
    return round(ordered[min(len(ordered) - 1, int(round(share * (len(ordered) - 1))))], 1)


def query_counter(args):
    """Statements the database has run so far (MariaDB only)."""
    if args.db_container:
        command = ["docker", "exec", args.db_container, "mariadb"]
    elif args.db_host:
        command = ["mariadb", "-h", args.db_host]
    else:
        return None
    command += ["-uroot", "-p" + os.environ.get("DB_ROOT_PASSWORD", "dev-root-only"), "-N", "-e",
                "SHOW GLOBAL STATUS LIKE 'Questions'"]

    def read():
        return int(subprocess.run(command, capture_output=True, text=True, check=True).stdout.split()[-1])
    return read


def measure(args):
    client = Client(args.base, args.session)
    state = json.loads(Path(args.state).read_text())
    counter = query_counter(args)
    result = {}
    for name, path in reads(state, args.compact).items():
        times, size, raw, status = [], 0, 0, 0
        for _ in range(args.samples):
            status, payload, headers, elapsed = client.raw("GET", path)
            times.append(elapsed)
            size = len(payload)
            raw = len(gzip.decompress(payload)) if headers.get("content-encoding") == "gzip" else size
        queries = None
        if counter:
            deltas = []
            for _ in range(3):
                before = counter()
                client.raw("GET", path)
                # The status statement counts itself once.
                deltas.append(counter() - before - 1)
            queries = min(deltas)
        result[name] = {"status": status, "p50": percentile(times, 0.5), "p95": percentile(times, 0.95),
                        "bytes": size, "rawBytes": raw, "queries": queries}
        print(f"{name:26} {result[name]}", flush=True)
    Path(args.out).write_text(json.dumps(result, indent=1))


def load(args):
    """`writers` agents write over MCP and REST while readers keep opening the app."""
    client = Client(args.base, args.session)
    state = json.loads(Path(args.state).read_text())
    http_json = e2e_lib.HTTP(args.base, timeout=120)
    projects = [state["big"]] + [p["id"] for p in state["others"][:4]]
    scope = "projects:read tasks:read tasks:write comments:write attachments:read"
    tokens = [e2e_lib.oauth_sign_in(http_json, args.session, projects, scope, f"perf agent {i}",
                                    connection_name=f"perf-{i}-{time.time_ns()}")[1]["access_token"] for i in range(4)]
    deadline = time.monotonic() + args.seconds
    samples, errors, lock = {}, {}, threading.Lock()

    def record(name, status, elapsed):
        with lock:
            samples.setdefault(name, []).append(elapsed)
            if status >= 400:
                errors[f"{name} {status}"] = errors.get(f"{name} {status}", 0) + 1

    def writer(number):
        rng = random.Random(number)
        token = tokens[number % len(tokens)]
        mine = state["openTasks"][200 + number]

        def tool(name, arguments):
            status, payload, headers, elapsed = client.raw("POST", "/mcp", {
                "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": arguments}},
                token=token, headers={"Accept": "application/json, text/event-stream"})
            if headers.get("content-encoding") == "gzip":
                payload = gzip.decompress(payload)
            if status == 200 and b'"isError":true' in payload.replace(b" ", b""):
                status = 422
            record("mcp_" + name, status, elapsed)

        time.sleep(rng.random() * args.pause)
        while time.monotonic() < deadline:
            roll = rng.random()
            if roll < 0.55:
                tool("post_progress", {"taskID": mine, "note": "working on it " * 10, "percent": rng.randrange(100)})
            elif roll < 0.8:
                tool("add_comment", {"taskID": mine, "body": "status update " * 10})
            elif roll < 0.9:
                status, _, _, elapsed = client.raw("POST", "/v1/tasks", {"projectID": state["big"], "title": "load card"})
                record("create_task", status, elapsed)
            else:
                status, payload, _, elapsed = client.raw("GET", f"/v1/tasks/{mine}/context", headers={"Accept-Encoding": "identity"})
                record("card_context", status, elapsed)
                task = json.loads(payload)["task"]
                status, _, _, elapsed = client.raw("PATCH", f"/v1/tasks/{mine}", {
                    "version": task["version"], "title": f"load card {rng.randrange(10**6)}"})
                record("update_task", status, elapsed)
            time.sleep(args.pause * (0.5 + rng.random()))

    def reader(number):
        rng = random.Random(1000 + number)
        paths = reads(state, args.compact)
        names = list(paths)
        while time.monotonic() < deadline:
            name = rng.choice(names)
            status, _, _, elapsed = client.raw("GET", paths[name])
            record(name, status, elapsed)
            time.sleep(args.pause * rng.random())

    with ThreadPoolExecutor(max_workers=args.writers + args.readers) as pool:
        futures = [pool.submit(writer, i) for i in range(args.writers)]
        futures += [pool.submit(reader, i) for i in range(args.readers)]
        for future in futures:
            future.result()
    result = {name: {"n": len(v), "p50": percentile(v, 0.5), "p95": percentile(v, 0.95)} for name, v in sorted(samples.items())}
    for name, values in result.items():
        print(f"{name:26} {values}", flush=True)
    total = sum(len(v) for v in samples.values())
    print(f"requests: {total} ({total / args.seconds:.0f}/s), errors: {errors}", flush=True)
    Path(args.out).write_text(json.dumps({"endpoints": result, "errors": errors}, indent=1))


WRITES = ("mcp_post_progress", "mcp_add_comment", "create_task", "update_task")
# Targets under load (READ_P95_MS, WRITE_P95_MS) are reported; the gate fails above a ceiling. A ceiling is about twice what a
# GitHub runner measures (docs/belege/server-speed/README.md), so runner noise passes and a real regression does not.
# Lower a ceiling when the endpoint gets faster.
CEILING_P95_MS = {"board_big": 450, "tasks_of_big_project": 400, "command_center_account": 1500, "command_center_project": 800}
READ_CEILING_MS = 250
WRITE_CEILING_MS = 300


def check(args):
    measured = json.loads(Path(args.measure).read_text())
    loaded = json.loads(Path(args.load).read_text())
    failures = []
    for name in BIG_ENDPOINTS:
        item = measured[name]
        if item["status"] != 200 or item["p95"] > BIG_P95_MS or item["bytes"] > BIG_BYTES:
            failures.append(f"{name}: status {item['status']}, p95 {item['p95']} ms, {item['bytes']} bytes "
                            f"(limit {BIG_P95_MS} ms, {BIG_BYTES} bytes)")
    for name, (limit, most) in OWN_LIMITS.items():
        item = measured[name]
        if item["status"] != 200 or item["p95"] > limit:
            failures.append(f"{name}: status {item['status']}, p95 {item['p95']} ms (limit {limit} ms)")
        if most and item["queries"] is not None and item["queries"] > most:
            failures.append(f"{name}: {item['queries']} queries (limit {most})")
    for name, item in loaded["endpoints"].items():
        # The original file is a transfer of its own size, not a read of the app.
        if name == "attachment_download":
            continue
        target = WRITE_P95_MS if name in WRITES else OWN_LIMITS.get(name, (READ_P95_MS, None))[0]
        ceiling = CEILING_P95_MS.get(name, max(target, WRITE_CEILING_MS if name in WRITES else READ_CEILING_MS))
        if item["p95"] > ceiling:
            failures.append(f"under load {name}: p95 {item['p95']} ms (ceiling {ceiling} ms, target {target} ms)")
        elif item["p95"] > target:
            print(f"target missed under load {name}: p95 {item['p95']} ms (target {target} ms)")
    if loaded["errors"]:
        failures.append(f"errors under load: {loaded['errors']}")
    for failure in failures:
        print("FAIL " + failure)
    print("gate passed" if not failures else f"{len(failures)} limit(s) exceeded")
    raise SystemExit(1 if failures else 0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("seed", "measure", "load"):
        item = sub.add_parser(name)
        item.add_argument("base")
        item.add_argument("session")
        item.add_argument("state")
        if name != "seed":
            item.add_argument("out")
            item.add_argument("--compact", action="store_true", help="use the lean list, board and preview parameters")
    seeding, measuring, loading = (sub.choices[n] for n in ("seed", "measure", "load"))
    seeding.add_argument("--cards", type=int, default=1500)
    seeding.add_argument("--projects", type=int, default=24)
    seeding.add_argument("--cards-per-project", type=int, default=50)
    seeding.add_argument("--attachments", type=int, default=200)
    measuring.add_argument("--samples", type=int, default=20)
    measuring.add_argument("--db-container")
    measuring.add_argument("--db-host")
    loading.add_argument("--writers", type=int, default=40)
    loading.add_argument("--readers", type=int, default=8)
    loading.add_argument("--seconds", type=int, default=60)
    loading.add_argument("--pause", type=float, default=2.0, help="mean pause of a writer between two writes, seconds")
    checking = sub.add_parser("check")
    checking.add_argument("measure")
    checking.add_argument("load")
    args = parser.parse_args()
    {"seed": seed, "measure": measure, "load": load, "check": check}[args.command](args)


if __name__ == "__main__":
    main()
