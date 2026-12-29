#!/usr/bin/env python3
"""Todolino device program for Linux (interface: contracts/device-node.yaml, docs/LINUX-GERAETE.md).

The device only makes outgoing requests. It never accepts a command line from the server: a job names one of the fixed
kinds and recipes below, and runs as a throwaway systemd unit that sees the system tools and its own work folder, has no
access to local networks and stays inside the limits chosen on the device. Standard library only.

    todolino-node pair [CODE] --server URL [--cpu 50] [--ram 50] [--disk 50] [--when always|night|idle|night-idle]
    todolino-node status | remove [--now] [--yes] | run | mount
"""
import argparse
import dataclasses
import datetime
import getpass
import ipaddress
import json
import os
import pwd
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

VERSION = "1"
JOB_USER = "todolino-job"
SLICE = "todolino.slice"
SERVICE = "todolino-node.service"
GIB = 1024 ** 3
HOST_DISK_RESERVE = 5 * GIB     # stays free on the host disk when the work volume is created
HOST_DISK_MINIMUM = 2 * GIB     # below this, no new job: the work volume grows on the host disk
OUTPUT_TAIL = 64 * 1024
POLL_S = 15
IDLE_LOAD = 0.5                 # 1-minute load per core below which the device counts as free
CONTACT_TIMEOUT_S = 300         # running work ends after this long without a confirmed heartbeat

# Removed from the job output before it leaves the device (the server filters again before it stores).
SECRET_PATTERNS = [re.compile(pattern, re.S) for pattern in (
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(-----END [A-Z ]*PRIVATE KEY-----|\Z)",
    r"\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|xox[abprs]-[A-Za-z0-9-]{10,})",
    r"\bAKIA[0-9A-Z]{16}\b",
    r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}",
    r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]{12,}",
    r"(?<=://)[^/\s:@]+:[^/\s@]+(?=@)",
    r"(?i)(?<=password=)[^\s&\"']+",
)]

# The only things a job can do. Server values never become part of a command line or of the script text.
RECIPES = {
    "test": {
        "python-unittest": "python3 -B -m unittest discover -v",
        "npm-test": "npm ci && npm test",
        "cargo-test": "cargo test",
        "go-test": "go test ./...",
        "swift-test": "swift test",
    },
    "build": {
        "npm-build": "npm ci && npm run build",
        "cargo-build": "cargo build --release",
        "go-build": "go build ./...",
        "swift-build": "swift build -c release",
    },
}
TOOLS = {"python-unittest": "python3", "npm-test": "npm", "npm-build": "npm", "cargo-test": "cargo",
         "cargo-build": "cargo", "go-test": "go", "go-build": "go", "swift-test": "swift", "swift-build": "swift"}
FETCH_AND_RUN = ('set -e\ncd /work/src\ngit init -q\ngit fetch -q --depth 1 -- "$1" "${2:-HEAD}"\n'
                 'git -c advice.detachedHead=false checkout -q FETCH_HEAD\ngit log -1 --format="Commit %h"\ncd -- "./$3"\n')

# Never reachable from a job, in addition to every network the host itself is part of or has a route to.
PRIVATE_NETWORKS = ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
                    "192.168.0.0/16", "224.0.0.0/4", "240.0.0.0/4", "::1/128", "64:ff9b::/96", "fc00::/7",
                    "fe80::/10", "ff00::/8"]
# Jobs get public resolvers; the resolver of the home network is not reachable for them.
RESOLV_CONF = "nameserver 1.1.1.1\nnameserver 9.9.9.9\n"
HOSTS_FILE = "127.0.0.1 localhost\n::1 localhost\n"
WHEN_TEXT = {"always": "immer", "night": "nachts (22 bis 6 Uhr)", "idle": "wenn das Gerät frei ist",
             "night-idle": "nachts, wenn das Gerät frei ist"}


KIND_TEXT = {"dir": "Ordner", "file": "Datei", "user": "Benutzer", "mount": "Arbeitslaufwerk", "service": "Dienst"}


class NodeError(Exception):
    """A problem the person at the device has to know about; the text is shown to them."""
    status = 0      # HTTP status, when the server answered


class Revoked(NodeError):
    pass


class JobRejected(Exception):
    pass


@dataclasses.dataclass(frozen=True)
class Limits:
    cpu: int        # percent of all cores
    ram: int        # percent of the memory
    disk: int       # GB
    when: str

    def check(self):
        if not (10 <= self.cpu <= 90 and 10 <= self.ram <= 90):
            raise NodeError("Prozessor und Speicher gehen von 10 bis 90 Prozent.")
        if not 5 <= self.disk <= 2000:
            raise NodeError("Platz geht von 5 bis 2000 GB.")
        if self.when not in WHEN_TEXT:
            raise NodeError("Zeiten: always, night oder idle.")

    def lowered(self, wish):
        """The server can only lower what was chosen on the device; anything else is ignored."""
        wish = wish if isinstance(wish, dict) else {}

        def lower(name):
            own, other = getattr(self, name), wish.get(name)
            return min(own, other) if type(other) is int and other > 0 else own

        parts = {part for value in (self.when, wish.get("when")) if value in WHEN_TEXT
                 for part in value.split("-") if part != "always"}
        when = "-".join(part for part in ("night", "idle") if part in parts) or "always"
        return Limits(lower("cpu"), lower("ram"), lower("disk"), when)


def may_work(when, now, load):
    if "night" in when and 6 <= now.hour < 22:
        return False
    return not ("idle" in when and load >= IDLE_LOAD)


class Layout:
    """Every path the program touches; `root` is "/" outside of tests."""

    def __init__(self, root=Path("/")):
        root = Path(root)
        self.root = root
        self.settings = root / "etc/todolino-node"
        self.config = self.settings / "config.json"
        self.resolv = self.settings / "resolv.conf"
        self.hosts = self.settings / "hosts"
        self.state = root / "var/lib/todolino-node"
        self.manifest = self.state / "manifest.json"
        self.drain = self.state / "drain"
        self.image = self.state / "work.img"
        self.work = self.state / "work"
        self.jobs = self.work / "jobs"
        self.program = root / "usr/local/bin/todolino-node"
        self.slice = root / "etc/systemd/system" / SLICE
        self.service = root / "etc/systemd/system" / SERVICE


class System:
    """Everything that asks or changes the machine; tests replace it."""

    def run(self, argv, check=True):
        result = subprocess.run(argv, capture_output=True, text=True)
        if check and result.returncode:
            raise NodeError(f"{argv[0]} ist fehlgeschlagen: {result.stderr.strip()[-300:]}")
        return result.returncode

    def _json(self, argv):
        return json.loads(subprocess.run(argv, capture_output=True, text=True, check=True).stdout or "[]")

    def has_user(self, name):
        try:
            pwd.getpwnam(name)
            return True
        except KeyError:
            return False

    def is_mounted(self, path):
        return os.path.ismount(path)

    def unit_active(self, name):
        return self.run(["systemctl", "is-active", "--quiet", name], check=False) == 0

    def active_job_units(self):
        out = subprocess.run(["systemctl", "list-units", "--no-legend", "--plain", "todolino-job-*"],
                             capture_output=True, text=True).stdout
        return [line.split()[0] for line in out.splitlines() if line.split()[2:3] == ["active"]]

    def free_bytes(self, path):
        while not path.exists():
            path = path.parent
        return shutil.disk_usage(path).free

    def used_bytes(self, path):
        return shutil.disk_usage(path).used if path.exists() else 0

    def cpu_count(self):
        return os.cpu_count() or 1

    def ram_bytes(self):
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")

    def load_per_core(self):
        return os.getloadavg()[0] / self.cpu_count()

    def missing_tools(self):
        missing = [t for t in ("systemctl", "systemd-run", "useradd", "userdel", "mkfs.ext4", "mount", "umount", "git", "ip")
                   if not shutil.which(t)]
        controllers = Path("/sys/fs/cgroup/cgroup.controllers")
        have = controllers.read_text().split() if controllers.exists() else []
        return missing + [f"cgroup v2 ({c})" for c in ("cpu", "memory", "pids") if c not in have]

    def networks(self):
        addresses = self._json(["ip", "-j", "addr", "show"])
        routes = self._json(["ip", "-j", "-4", "route", "show", "table", "all"])
        routes += self._json(["ip", "-j", "-6", "route", "show", "table", "all"])
        return host_networks(addresses, routes)


def host_networks(addresses, routes):
    found = set()
    entries = [f"{a['local']}/{a['prefixlen']}" for link in addresses for a in link.get("addr_info", []) if "local" in a]
    entries += [r["dst"] for r in routes if r.get("dst") not in (None, "default")]
    for entry in entries:
        try:
            network = ipaddress.ip_network(entry, strict=False)
        except ValueError:
            continue
        if network.prefixlen:
            found.add(str(network))
    return sorted(found)


def redact(text, known=()):
    for value in known:
        text = text.replace(value, "[removed]") if value else text
    for pattern in SECRET_PATTERNS:
        text = pattern.sub("[removed]", text)
    return text


def since_boot():
    """Seconds that keep counting while the machine sleeps."""
    return time.clock_gettime(time.CLOCK_BOOTTIME) if hasattr(time, "CLOCK_BOOTTIME") else time.monotonic()


def tool_path(name):
    return shutil.which(name, path="/usr/local/bin:/usr/bin:/bin")


# ---------------------------------------------------------------------------------------------------------------- server

def check_server_url(url):
    parts = urllib.parse.urlsplit(url)
    local = parts.hostname in ("127.0.0.1", "localhost", "::1")
    if not parts.hostname or parts.username or not (parts.scheme == "https" or (parts.scheme == "http" and local)):
        raise NodeError("Die Adresse von Todolino muss mit https:// beginnen.")
    return url.rstrip("/")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None     # the token never travels to another address


class Client:
    def __init__(self, server, token=None):
        self.server, self.token = check_server_url(server), token
        self.opener = urllib.request.build_opener(_NoRedirect)

    def post(self, path, body):
        headers = {"Content-Type": "application/json", "User-Agent": f"todolino-node/{VERSION}"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        request = urllib.request.Request(self.server + path, json.dumps(body).encode(), headers, method="POST")
        try:
            with self.opener.open(request, timeout=20) as answer:
                data = answer.read(1_000_000)
        except urllib.error.HTTPError as error:
            if error.code == 401:
                raise Revoked("Zugang gesperrt.") from None
            problem = NodeError(f"Todolino antwortet mit Fehler {error.code}.")
            problem.status = error.code
            raise problem from None
        except OSError:
            raise NodeError("Todolino ist nicht erreichbar.") from None
        try:
            return json.loads(data) if data else None
        except ValueError:
            raise NodeError("Todolino antwortet unverständlich.") from None


# ------------------------------------------------------------------------------------------------------------------ jobs

def check_job(job):
    """Accepts exactly the fields and values of the contract, everything else is refused."""
    patterns = {"id": r"[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}",
                "cloneURL": r"https://[A-Za-z0-9][A-Za-z0-9.-]*(:\d{1,5})?(/[A-Za-z0-9_][A-Za-z0-9._-]*)+/?",
                "commit": r"[0-9a-f]{40}",
                "directory": r"([A-Za-z0-9_][A-Za-z0-9._-]*(/[A-Za-z0-9_][A-Za-z0-9._-]*)*)?"}

    def matches(name):
        return isinstance(job.get(name), str) and re.fullmatch(patterns[name], job[name])

    if not isinstance(job, dict) or not matches("id"):
        raise JobRejected("not a job")
    if job.get("kind") == "selfcheck" and set(job) <= {"id", "kind"}:
        return job
    allowed = {"id", "kind", "recipe", "cloneURL", "commit", "directory", "timeoutSeconds"}
    if not isinstance(job.get("kind"), str) or job["kind"] not in RECIPES or not set(job) <= allowed:
        raise JobRejected("unknown job kind or field")
    if not isinstance(job.get("recipe"), str) or job["recipe"] not in RECIPES[job["kind"]]:
        raise JobRejected("unknown recipe")
    # Without a commit the newest state of the default branch is taken.
    job = {"commit": "", "directory": "", "timeoutSeconds": 3600, **job}
    for name in ("cloneURL", "commit", "directory"):
        if not matches(name) and not (name == "commit" and job[name] == ""):
            raise JobRejected(f"invalid {name}")
    if type(job["timeoutSeconds"]) is not int or job["timeoutSeconds"] < 1:
        raise JobRejected("invalid timeoutSeconds")
    return job


def run_seconds(job, max_minutes):
    return min(job.get("timeoutSeconds", 60), max_minutes * 60)


def job_argv(job, layout, seconds, memory, deny):
    folder = layout.jobs / job["id"]
    properties = [
        f"User={JOB_USER}", f"Group={JOB_USER}", "NoNewPrivileges=yes", "CapabilityBoundingSet=", "AmbientCapabilities=",
        # A root of its own: only what is listed here exists for the job.
        f"RootDirectory={folder / 'root'}", "MountAPIVFS=yes",
        "BindReadOnlyPaths=/usr", "BindReadOnlyPaths=-/bin", "BindReadOnlyPaths=-/sbin", "BindReadOnlyPaths=-/lib",
        "BindReadOnlyPaths=-/lib64", "BindReadOnlyPaths=-/etc/ssl", "BindReadOnlyPaths=-/etc/ca-certificates",
        "BindReadOnlyPaths=-/etc/alternatives", "BindReadOnlyPaths=-/etc/ld.so.cache", "BindReadOnlyPaths=-/etc/passwd",
        "BindReadOnlyPaths=-/etc/group", "BindReadOnlyPaths=-/etc/nsswitch.conf",
        f"BindReadOnlyPaths={layout.resolv}:/etc/resolv.conf", f"BindReadOnlyPaths={layout.hosts}:/etc/hosts",
        f"BindPaths={folder / 'work'}:/work", f"BindPaths={folder / 'work/tmp'}:/tmp",
        "PrivateDevices=yes", "PrivateIPC=yes", "ProtectProc=invisible", "ProtectHostname=yes", "ProtectClock=yes",
        "ProtectKernelTunables=yes", "ProtectKernelModules=yes", "ProtectKernelLogs=yes", "ProtectControlGroups=yes",
        "RestrictNamespaces=yes", "RestrictRealtime=yes", "RestrictSUIDSGID=yes", "LockPersonality=yes",
        "RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK", "SystemCallFilter=@system-service",
        "IPAddressDeny=" + " ".join(sorted(set(PRIVATE_NETWORKS) | set(deny))),
        f"MemoryMax={memory}", "MemorySwapMax=0", "TasksMax=2048", "OOMPolicy=kill", "OOMScoreAdjust=500",
        "LimitCORE=0", f"RuntimeMaxSec={seconds}", "KillSignal=SIGKILL", "KillMode=control-group", f"BindsTo={SERVICE}",
        f"After={SERVICE}", "WorkingDirectory=/work",
    ]
    argv = ["systemd-run", "--quiet", "--wait", "--pipe", "--collect", f"--unit=todolino-job-{job['id']}",
            f"--slice={SLICE}", "--setenv=HOME=/work/home", "--setenv=CI=1"]
    for value in properties:
        argv += ["-p", value]
    if job["kind"] == "selfcheck":
        return argv + ["/bin/sh", "-c", "echo ok"]
    script = FETCH_AND_RUN + RECIPES[job["kind"]][job["recipe"]]
    return argv + ["/bin/sh", "-c", script, "job", job["cloneURL"], job["commit"], job["directory"]]


class JobProcess:
    """One running job unit; keeps only the end of its output."""

    def __init__(self, argv, unit, system):
        self.unit, self.system, self.tail = unit, system, b""
        self.process = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        self.reader = threading.Thread(target=self._read, daemon=True)
        self.reader.start()

    def _read(self):
        for block in iter(lambda: self.process.stdout.read1(65536), b""):
            self.tail = (self.tail + block)[-OUTPUT_TAIL:]

    def poll(self):
        return self.process.poll()

    def stop(self):
        self.system.run(["systemctl", "stop", self.unit], check=False)
        try:
            self.process.wait(timeout=60)
        except subprocess.TimeoutExpired:
            self.process.kill()

    def output(self):
        self.reader.join(timeout=5)
        return self.tail.decode(errors="replace")


# ----------------------------------------------------------------------------------------------------------------- agent

def slice_unit(limits, cpus, ram):
    return ("[Unit]\nDescription=Todolino device: limits for everything it runs\n\n[Slice]\n"
            f"CPUQuota={limits.cpu * cpus}%\nCPUWeight=20\nIOWeight=20\nMemoryMax={ram * limits.ram // 100}\n"
            "MemorySwapMax=0\nTasksMax=4096\n")


def service_unit(layout):
    return ("[Unit]\nDescription=Todolino device program\nAfter=network-online.target\nWants=network-online.target\n\n"
            f"[Service]\nSlice={SLICE}\nExecStartPre={layout.program} mount\nExecStart={layout.program} run\n"
            "Restart=always\nRestartSec=10\n\n[Install]\nWantedBy=multi-user.target\n")


def mount_work(layout, system):
    if not system.is_mounted(layout.work):
        system.run(["mount", "-o", "loop,nosuid,nodev", str(layout.image), str(layout.work)])


class Agent:
    def __init__(self, layout, system, clock=datetime.datetime.now, log=lambda text: print(text, flush=True),
                 elapsed=since_boot):
        config = json.loads(layout.config.read_text())
        self.layout, self.system, self.clock, self.log = layout, system, clock, log
        self.client = Client(config["server"], config["token"])
        self.local = Limits(**config["limits"])
        self.max_minutes = config.get("maxMinutes", 60)
        self.limits, self.applied = self.local, self.local
        self.paused = False
        self.running = None     # (job, process, started)
        self.reports = []       # results the server has not confirmed yet
        self.elapsed, self.contact = elapsed, elapsed()
        self.cpu_seen = None    # (time, CPU seconds used by all jobs)

    def system_name(self):
        try:
            lines = (self.layout.root / "etc/os-release").read_text().splitlines()
        except OSError:
            return "Linux"
        values = dict(line.split("=", 1) for line in lines if "=" in line)
        return values.get("PRETTY_NAME", "Linux").strip("\"'")[:100]

    def usage(self):
        """Percent of the whole machine that jobs use right now: (processor, memory)."""
        group = self.layout.root / "sys/fs/cgroup" / SLICE
        try:
            memory = int((group / "memory.current").read_text())
            spent = dict(line.split() for line in (group / "cpu.stat").read_text().splitlines())
            now, seconds = self.elapsed(), int(spent["usage_usec"]) / 1e6
        except (OSError, ValueError, KeyError):
            self.cpu_seen = None    # no job has run since the start: the slice does not exist yet
            return 0, 0
        cpu = 0
        if self.cpu_seen and now > self.cpu_seen[0]:
            cpu = (seconds - self.cpu_seen[1]) / (now - self.cpu_seen[0]) / self.system.cpu_count() * 100
        self.cpu_seen = (now, seconds)
        return min(100, max(0, round(cpu))), min(100, round(memory * 100 / self.system.ram_bytes()))

    def recipes(self):
        return sorted(name for name, tool in TOOLS.items() if tool_path(tool))

    def start(self, job, seconds):
        folder = self.layout.jobs / job["id"]
        shutil.rmtree(folder, ignore_errors=True)
        for name in ("root", "work/src", "work/home", "work/tmp"):
            (folder / name).mkdir(parents=True, exist_ok=True)
        for path in [folder / "work", *(folder / "work").iterdir()]:
            shutil.chown(path, JOB_USER, JOB_USER)
        memory = self.system.ram_bytes() * self.limits.ram // 100
        # A little less than the slice, so a greedy job is ended and not the program itself.
        argv = job_argv(job, self.layout, seconds, memory - min(memory // 8, 256 * 1024 ** 2), self.system.networks())
        return JobProcess(argv, f"todolino-job-{job['id']}.service", self.system)

    def finish(self, outcome, stop=False, note=""):
        job, process, started = self.running
        if stop:
            process.stop()
        code = process.poll()
        output = redact(process.output(), [self.client.token]) + note
        self.reports.append((job["id"], {"outcome": outcome, "exitCode": code, "output": output,
                                         "seconds": int(time.monotonic() - started)}))
        self.log(f"job {job['id']}: {outcome} (exit {code})")
        self.running = None
        shutil.rmtree(self.layout.jobs / job["id"], ignore_errors=True)

    def send_reports(self):
        while self.reports:
            job_id, body = self.reports[0]
            try:
                self.client.post(f"/v1/node/jobs/{job_id}/result", body)
            except NodeError as error:
                if not 400 <= error.status < 500 or isinstance(error, Revoked):
                    raise       # try again later
                self.log(f"job {job_id}: result refused ({error.status})")
            self.reports.pop(0)

    def apply(self, answer):
        self.paused = answer.get("paused") is True
        self.limits = self.local.lowered(answer.get("limits"))
        if (self.limits.cpu, self.limits.ram) != (self.applied.cpu, self.applied.ram):
            self.system.run(["systemctl", "set-property", "--runtime", SLICE,
                             f"CPUQuota={self.limits.cpu * self.system.cpu_count()}%",
                             f"MemoryMax={self.system.ram_bytes() * self.limits.ram // 100}"])
            self.applied = self.limits
        command = answer.get("command")
        cancelled = answer.get("cancelJobIDs")
        cancelled = cancelled if isinstance(cancelled, list) else []
        if self.running and (command in ("stopJobs", "remove") or self.running[0]["id"] in cancelled):
            self.finish("requeued", stop=True)
        if command == "remove":
            # Outside of our own slice, because the removal ends this service.
            self.system.run(["systemd-run", "--collect", "--unit=todolino-remove", str(self.layout.program),
                             "remove", "--yes", "--now"])
        return command

    def tick(self):
        try:
            self._tick()
        except Revoked:
            # Todolino withdrew the access: nothing runs on and no work data stays. Removal stays a local decision.
            self.log("access revoked")
            if self.running:
                self.running[1].stop()
                self.running = None
            self.reports.clear()
            for folder in self.layout.jobs.glob("*"):
                shutil.rmtree(folder, ignore_errors=True)
        except NodeError as error:
            self.log(f"server: {error}")

    def _tick(self):
        load = self.system.load_per_core()
        if self.running:
            code = self.running[1].poll()
            if code is not None:
                seconds = time.monotonic() - self.running[2]
                limit = run_seconds(self.running[0], self.max_minutes)
                self.finish("passed" if code == 0 else "timedOut" if seconds >= limit else "failed")
            elif "night" in self.limits.when and not may_work("night", self.clock(), 0):
                self.finish("requeued", stop=True)
            elif self.elapsed() - self.contact > CONTACT_TIMEOUT_S:
                # Nobody can stop or pause this device any more: it stops itself.
                self.finish("requeued", stop=True)
        cpu, memory = self.usage()
        answer = self.client.post("/v1/node/heartbeat", {
            "version": VERSION, "limits": dataclasses.asdict(self.limits), "recipes": self.recipes(),
            "chosen": dataclasses.asdict(self.local), "cores": self.system.cpu_count(),
            "memoryGB": round(self.system.ram_bytes() / GIB),
            "runningJobIDs": [self.running[0]["id"]] if self.running else [],
            "diskUsedBytes": self.system.used_bytes(self.layout.work), "paused": self.paused,
            "os": self.system_name(), "cpuPercent": cpu, "ramPercent": memory})
        self.contact = self.elapsed()
        command = self.apply(answer if isinstance(answer, dict) else {})
        # The volume is as large as chosen on the device; a lower wish of the server has to be watched.
        if self.running and self.system.used_bytes(self.layout.work) > self.limits.disk * GIB:
            self.finish("failed", stop=True, note="\nEnded: over the disk limit.")
        if self.running and "night" in self.limits.when and not may_work("night", self.clock(), 0):
            self.finish("requeued", stop=True)
        self.send_reports()
        if (command or self.running or self.paused or self.layout.drain.exists()
                or not may_work(self.limits.when, self.clock(), load)
                or self.system.used_bytes(self.layout.work) >= self.limits.disk * GIB
                or self.system.free_bytes(self.layout.state) < HOST_DISK_MINIMUM):
            return
        offered = self.client.post("/v1/node/jobs/claim", {"recipes": self.recipes()})
        if not offered:
            return
        try:
            job = check_job(offered)
        except JobRejected as error:
            job_id = offered.get("id") if isinstance(offered, dict) else None
            if isinstance(job_id, str) and re.fullmatch(r"[0-9a-fA-F-]{36}", job_id):
                self.reports.append((job_id, {"outcome": "rejected", "output": str(error)}))
                self.send_reports()
            self.log(f"job rejected: {error}")
            return
        self.log(f"job {job['id']}: started ({job['kind']} {job.get('recipe', '')})")
        self.running = (job, self.start(job, run_seconds(job, self.max_minutes)), time.monotonic())


def network_block_works(system):
    """Without kernel support systemd ignores IPAddressDeny silently. A blocked connect must not reach the loopback."""
    probe = ("import socket,sys\ntry: socket.create_connection(('127.0.0.1', 1), 3)\n"
             "except ConnectionRefusedError: sys.exit(1)\nexcept OSError: sys.exit(0)\n")
    return system.run(["systemd-run", "--quiet", "--wait", "--collect", "-p", "IPAddressDeny=any",
                       "/usr/bin/python3", "-c", probe], check=False) == 0


def run(layout, system):
    if not network_block_works(system):
        raise NodeError("Die Netzsperre wirkt auf diesem Gerät nicht. Es führt keine Aufgaben aus.")
    agent = Agent(layout, system)
    stop = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    # Leftovers of a run that did not end cleanly; a lowered limit comes again with the next heartbeat.
    system.run(["systemctl", "revert", SLICE], check=False)
    system.run(["systemctl", "stop", "todolino-job-*"], check=False)
    for folder in layout.jobs.glob("*"):
        shutil.rmtree(folder, ignore_errors=True)
    while not stop.is_set():
        agent.tick()
        stop.wait(2 if agent.running else POLL_S)
    if agent.running:
        agent.finish("requeued", stop=True)
    try:
        agent.send_reports()
    except NodeError as error:
        agent.log(f"server: {error}")


# ------------------------------------------------------------------------------------------------------ install / remove

class Manifest:
    """What the program created, written down before it is created. Removal touches nothing else."""

    def __init__(self, layout):
        self.layout = layout
        self.items = json.loads(layout.manifest.read_text()) if layout.manifest.exists() else []

    def add(self, kind, value):
        self.items.append([kind, str(value)])
        self.save()

    def save(self):
        if self.layout.manifest.parent.is_dir():
            temporary = self.layout.manifest.with_suffix(".new")
            temporary.write_text(json.dumps(self.items))
            temporary.replace(self.layout.manifest)

    def directory(self, path, own=True):
        """Creates a directory and notes it; missing parents are noted as such and only removed when empty."""
        missing = []
        parent = path.parent
        while not parent.exists():
            missing.append(parent)
            parent = parent.parent
        for folder in reversed(missing):
            self.add("parent", folder)
            folder.mkdir()
        if not path.exists():
            self.add("dir" if own else "parent", path)
            path.mkdir()

    def file(self, path, text, mode=0o644):
        self.directory(path.parent, own=False)
        self.add("file", path)
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
        with os.fdopen(descriptor, "w") as handle:
            os.fchmod(descriptor, mode)
            handle.write(text)


def summary(limits, server):
    return (f"Mit Todolino verbinden?\nProzessor {limits.cpu} %\nSpeicher  {limits.ram} %\nPlatz     {limits.disk} GB\n"
            f"Zeiten    {WHEN_TEXT[limits.when]}\nProjekte  wählst du in Todolino, neue sind aus\n"
            f"Inhalt    Programme wählen die Administratoren von {server}\n"
            "Neu       1 Dienst, 1 Ordner, 1 Benutzer ohne Anmeldung")


def _ask_code(prompt):
    # getpass talks to the terminal itself and shows nothing; without a terminal there is no code.
    try:
        return getpass.getpass(prompt)
    except (EOFError, OSError):
        return ""


def pair(layout, system, server, code, limits, ask, max_minutes=60, ask_code=_ask_code):
    server = check_server_url(server)
    limits.check()
    if layout.manifest.exists() or layout.config.exists():
        raise NodeError("Dieses Gerät ist schon eingebunden. Erst: todolino-node remove")
    taken = [p for p in (layout.settings, layout.state, layout.program, layout.slice, layout.service) if p.exists()]
    if taken or system.has_user(JOB_USER):
        raise NodeError(f"Schon vorhanden und nicht von diesem Programm: {', '.join(map(str, taken)) or JOB_USER}")
    if missing := system.missing_tools():
        raise NodeError(f"Auf diesem Gerät fehlt: {', '.join(missing)}")
    if system.free_bytes(layout.state) < limits.disk * GIB + HOST_DISK_RESERVE:
        raise NodeError(f"Nicht genug freier Platz für {limits.disk} GB (5 GB bleiben immer frei).")
    print(summary(limits, server))
    if ask("Weiter? [j/N] ").strip().lower() not in ("j", "ja"):
        raise NodeError("Abgebrochen. Es wurde nichts verändert.")
    if not code:
        code = ask_code("Einmalcode aus Todolino (Eingabe bleibt unsichtbar): ").strip().upper()
    if not code:
        raise NodeError("Ohne Einmalcode geht es nicht. Es wurde nichts verändert.")
    try:
        answer = Client(server).post("/v1/runner/pair", {"code": code})
    except Revoked:
        raise NodeError("Der Einmalcode gilt nicht (mehr): einmal nutzbar, zehn Minuten lang.") from None
    token = (answer or {}).get("token")
    if not isinstance(token, str) or not token:
        raise NodeError("Todolino antwortet unverständlich.")
    try:
        install(layout, system, limits, {"server": server, "token": token, "maxMinutes": max_minutes,
                                         "limits": dataclasses.asdict(limits)})
    except BaseException:
        print("Einbinden fehlgeschlagen, alles wird zurückgenommen.")
        try:
            counted, left = take_back(layout, system, Manifest(layout))
            _report_removed(Client(server, token), counted, left)
            if left:
                print("Noch da, erneut entfernen mit: sudo todolino-node remove")
        except Exception:
            # Nothing is claimed that was not counted: Todolino keeps the device listed.
            print("Die Rücknahme ließ sich nicht prüfen. Bitte: sudo todolino-node remove")
        raise
    print("Verbunden. Entfernen geht jederzeit mit: sudo todolino-node remove")


def install(layout, system, limits, config):
    manifest = Manifest(layout)
    manifest.directory(layout.state)
    manifest.save()
    manifest.directory(layout.settings)
    manifest.file(layout.config, json.dumps(config), 0o600)
    manifest.file(layout.resolv, RESOLV_CONF)
    manifest.file(layout.hosts, HOSTS_FILE)
    manifest.file(layout.program, Path(__file__).read_text(), 0o755)
    manifest.add("user", JOB_USER)
    system.run(["useradd", "--system", "--no-create-home", "--home-dir", "/nonexistent", "--shell",
                "/usr/sbin/nologin", "--user-group", JOB_USER])
    manifest.file(layout.image, "", 0o600)
    os.truncate(layout.image, limits.disk * GIB)     # grows with use, never beyond this size
    system.run(["mkfs.ext4", "-q", "-F", str(layout.image)])
    manifest.directory(layout.work)
    manifest.add("mount", layout.work)
    mount_work(layout, system)
    layout.jobs.mkdir(exist_ok=True)
    manifest.file(layout.slice, slice_unit(limits, system.cpu_count(), system.ram_bytes()))
    manifest.file(layout.service, service_unit(layout))
    system.run(["systemctl", "daemon-reload"])
    manifest.add("service", SERVICE)
    system.run(["systemctl", "enable", "--now", SERVICE])


def _delete(layout, system, kind, value):
    path = Path(value)
    if kind == "service":
        system.run(["systemctl", "disable", "--now", value], check=False)
        system.run(["systemctl", "stop", SLICE], check=False)
    elif kind == "mount":
        if system.is_mounted(path):
            system.run(["umount", value], check=False)
    elif kind == "user":
        if system.has_user(value):
            system.run(["userdel", value], check=False)
    elif kind == "file":
        path.unlink(missing_ok=True)
    elif kind == "dir":
        if not system.is_mounted(layout.work) and path.exists():
            shutil.rmtree(path)


def _still_there(system, kind, value):
    if kind == "service":
        return system.unit_active(value)
    if kind == "mount":
        return system.is_mounted(Path(value))
    if kind == "user":
        return system.has_user(value)
    return os.path.lexists(value)


def take_back(layout, system, manifest):
    """Deletes what the manifest lists, newest first. Returns (counted, left)."""
    # Limits lowered by Todolino live in drop-ins under /run, outside the files listed here.
    if any(item == ["file", str(layout.slice)] for item in manifest.items):
        system.run(["systemctl", "revert", SLICE], check=False)
    holds_manifest = {str(layout.state), *map(str, layout.state.parents)}
    # The program goes last as well: a second try needs it.
    kept = holds_manifest | {str(layout.program)}
    last, first = [], []
    for item in reversed(manifest.items):
        (last if item[1] in kept else first).append(item)
    for kind, value in first:
        _delete(layout, system, kind, value)
    system.run(["systemctl", "daemon-reload"], check=False)
    system.run(["systemctl", "reset-failed", "todolino*"], check=False)
    left = [item for item in first if item[0] != "parent" and _still_there(system, *item)]
    counted = sum(1 for kind, _ in manifest.items if kind != "parent")
    if left:
        manifest.items = [i for i in manifest.items if i in left or i[1] in kept or i[0] == "parent"]
        manifest.save()
        return counted, left
    layout.manifest.unlink(missing_ok=True)
    layout.drain.unlink(missing_ok=True)
    for kind, value in last:
        _delete(layout, system, kind, value)
    for kind, value in reversed(manifest.items):
        if kind == "parent":
            try:
                os.rmdir(value)     # stays when something else has moved in meanwhile
            except OSError:
                pass
    return counted, [item for item in last if item[0] == "dir" and _still_there(system, *item)]


def _report_removed(client, counted, left):
    try:
        client.post("/v1/node/removed", {"counted": counted, "left": [kind for kind, _ in left]})
        return True
    except NodeError:
        return False


def remove(layout, system, ask, now=False, yes=False, wait=time.sleep):
    manifest = Manifest(layout)
    if not manifest.items:
        raise NodeError("Dieses Gerät ist nicht eingebunden.")
    print("Wird gelöscht:")
    for kind, value in manifest.items:
        if kind != "parent":
            print(f"  {KIND_TEXT[kind]:16}{value}")
    print("Bleibt: alles, was vorher schon da war, sowie Ergebnisse und Verlauf in Todolino.")
    if not yes and ask("Restlos entfernen? [j/N] ").strip().lower() not in ("j", "ja"):
        print("Nichts verändert.")
        return None
    client = None
    if layout.config.exists():
        config = json.loads(layout.config.read_text())
        client = Client(config["server"], config["token"])
    if not now and system.active_job_units():
        layout.drain.write_text("remove")
        print("Laufende Aufgaben werden noch fertig (sofort abbrechen: --now) …")
        while system.active_job_units():
            wait(5)
        wait(POLL_S + 5)    # time for the program to send the result
    counted, left = take_back(layout, system, manifest)
    reported = client is not None and _report_removed(client, counted, left)
    if left:
        print(f"Nachgezählt: {counted - len(left)} von {counted} angelegten Teilen sind weg. Noch da:")
        for _, value in left:
            print(f"  {value}")
    else:
        print(f"Restlos entfernt. Nachgezählt: {counted} von {counted} angelegten Teilen sind weg.")
    if not reported:
        print("Todolino war nicht erreichbar: bitte das Gerät dort noch entfernen, damit der Zugang gesperrt ist.")
    return left


def _ask(prompt, tty="/dev/tty"):
    # Not from stdin: in "curl … | sh" that is the script. Two handles, a terminal cannot be opened "r+" as text.
    try:
        with open(tty, "w") as question, open(tty) as answer:
            question.write(prompt)
            question.flush()
            return answer.readline()
    except OSError:
        return ""


def parser():
    parser = argparse.ArgumentParser(prog="todolino-node")
    commands = parser.add_subparsers(dest="command", required=True)
    pairing = commands.add_parser("pair", help="dieses Gerät mit einem Einmalcode einbinden")
    pairing.add_argument("code", nargs="?", help="ohne Angabe wird er verdeckt abgefragt")
    pairing.add_argument("--server", required=True)
    pairing.add_argument("--cpu", type=int, default=50, help="Prozent")
    pairing.add_argument("--ram", type=int, default=50, help="Prozent")
    pairing.add_argument("--disk", type=int, default=50, help="GB")
    pairing.add_argument("--when", default="always", choices=tuple(WHEN_TEXT))
    pairing.add_argument("--max-minutes", type=int, default=60, help="längste Laufzeit einer Aufgabe")
    pairing.add_argument("--yes", action="store_true", help="ohne Nachfrage")
    removal = commands.add_parser("remove", help="restlos entfernen")
    removal.add_argument("--now", action="store_true", help="laufende Aufgaben abbrechen")
    removal.add_argument("--yes", action="store_true", help="ohne Nachfrage")
    for name in ("run", "mount", "status"):
        commands.add_parser(name)
    return parser


def main(argv=None):
    args = parser().parse_args(argv)
    layout, system = Layout(), System()
    try:
        if os.geteuid() != 0:
            raise NodeError("Bitte mit sudo starten.")
        os.umask(0o022)
        if args.command == "pair":
            limits = Limits(args.cpu, args.ram, args.disk, args.when)
            pair(layout, system, args.server, args.code, limits, (lambda _: "j") if args.yes else _ask,
                 args.max_minutes)
        elif args.command == "remove":
            return 1 if remove(layout, system, _ask, args.now, args.yes) else 0
        elif args.command == "run":
            run(layout, system)
        elif args.command == "mount":
            mount_work(layout, system)
        else:
            if not layout.config.exists():
                raise NodeError("Dieses Gerät ist nicht eingebunden.")
            config = json.loads(layout.config.read_text())
            print(summary(Limits(**config["limits"]), config["server"]).split("\n", 1)[1])
            print(f"Todolino  {config['server']}\nAufgaben  {len(system.active_job_units())} laufen")
    except NodeError as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
