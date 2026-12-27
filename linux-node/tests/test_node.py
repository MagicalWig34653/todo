"""Unit tests of the device program. No root and no systemd needed: system commands go to a fake."""
import datetime
import io
import json
import os
import shutil
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]
import fake_server  # noqa: E402
import todolino_node as node  # noqa: E402

GIB = 1024 ** 3


class FakeSystem(node.System):
    """Records commands and simulates the few effects the program looks at."""

    def __init__(self, root):
        self.root = Path(root)
        self.commands = []
        self.users, self.mounts, self.units = set(), set(), set()
        self.free = 500 * GIB
        self.used = 0
        self.fail_on = None
        self.load = 0.0

    def run(self, argv, check=True):
        self.commands.append(argv)
        if self.fail_on and self.fail_on in argv:
            if check:
                raise node.NodeError("command failed")
            return 1
        name = argv[0]
        if name == "useradd":
            self.users.add(argv[-1])
        elif name == "userdel":
            self.users.discard(argv[-1])
        elif name == "mount":
            self.mounts.add(argv[-1])
        elif name == "umount":
            self.mounts.discard(argv[-1])
        elif argv[:3] == ["systemctl", "enable", "--now"]:
            self.units.add(argv[-1])
        elif argv[:3] == ["systemctl", "disable", "--now"]:
            self.units.discard(argv[-1])
        elif argv[:3] == ["systemctl", "set-property", "--runtime"]:
            self._override(argv[3]).mkdir(parents=True, exist_ok=True)
        elif argv[:2] == ["systemctl", "revert"]:
            shutil.rmtree(self.root / "run", ignore_errors=True)
        return 0

    def _override(self, unit):
        return self.root / "run/systemd/system.control" / f"{unit}.d"

    def has_user(self, name):
        return name in self.users

    def is_mounted(self, path):
        return str(path) in self.mounts

    def unit_active(self, name):
        return name in self.units

    def active_job_units(self):
        return []

    def free_bytes(self, path):
        return self.free

    def used_bytes(self, path):
        return self.used

    def cpu_count(self):
        return 8

    def ram_bytes(self):
        return 16 * GIB

    def load_per_core(self):
        return self.load

    def missing_tools(self):
        return []

    def networks(self):
        return ["192.168.0.0/24"]


class Case(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.system = FakeSystem(self.root)
        self.layout = node.Layout(self.root)
        self.now = [1_000_000.0]
        self.server = fake_server.start(clock=lambda: self.now[0])
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.limits = node.Limits(cpu=50, ram=50, disk=20, when="always")

    def pair(self, code=None, answer="j"):
        out = io.StringIO()
        with redirect_stdout(out):
            node.pair(self.layout, self.system, self.url, code or self.server.state.new_code(), self.limits,
                      ask=lambda _: answer)
        return out.getvalue()

    def remove(self, **kwargs):
        out = io.StringIO()
        with redirect_stdout(out):
            left = node.remove(self.layout, self.system, ask=lambda _: "j", **kwargs)
        return left, out.getvalue()

    def files(self):
        return sorted(str(p.relative_to(self.root)) for p in self.root.rglob("*"))


class PairingTests(Case):
    def test_shows_limits_asks_and_stores_token_readable_by_root_only(self):
        shown = self.pair()
        for text in ("Mit Todolino verbinden?", "Prozessor 50 %", "Speicher  50 %", "Platz     20 GB", "immer"):
            self.assertIn(text, shown)
        self.assertEqual(self.layout.config.stat().st_mode & 0o777, 0o600)
        self.assertTrue(json.loads(self.layout.config.read_text())["token"])
        self.assertIn("todolino-node.service", self.system.units)

    def test_answering_no_changes_nothing_and_keeps_the_code(self):
        code = self.server.state.new_code()
        with self.assertRaises(node.NodeError):
            self.pair(code, answer="")
        self.assertEqual(self.files(), [])
        self.assertEqual(self.system.commands, [])
        self.pair(code)

    def test_code_works_only_once(self):
        code = self.server.state.new_code()
        self.pair(code)
        self.remove()
        with self.assertRaisesRegex(node.NodeError, "Einmalcode"):
            self.pair(code)
        self.assertEqual(self.files(), [])
        self.assertFalse(self.system.users)

    def test_code_expires_after_ten_minutes(self):
        code = self.server.state.new_code()
        self.now[0] += 601
        with self.assertRaisesRegex(node.NodeError, "Einmalcode"):
            self.pair(code)
        self.assertEqual(self.files(), [])

    def test_a_failed_step_is_rolled_back(self):
        self.system.fail_on = "mkfs.ext4"
        with self.assertRaises(node.NodeError):
            self.pair()
        self.assertEqual(self.files(), [])
        self.assertFalse(self.system.users or self.system.mounts or self.system.units)

    def test_a_rollback_that_leaves_parts_reports_them_and_can_be_repeated(self):
        self.system.fail_on = "mkfs.ext4"
        real = self.system.run
        self.system.run = lambda argv, check=True: 1 if argv[0] == "userdel" else real(argv, check)
        with self.assertRaises(node.NodeError), redirect_stdout(io.StringIO()):
            self.pair()
        report = self.server.state.removed[0]
        self.assertEqual(report["left"], ["user"])
        self.assertGreater(report["counted"], 1)
        self.assertTrue(self.layout.program.exists(), "the program stays for the second try")
        self.system.run = real
        self.assertEqual(self.remove()[0], [])
        self.assertEqual(self.files(), [])

    def test_a_rollback_that_cannot_be_checked_claims_nothing(self):
        self.system.fail_on = "mkfs.ext4"
        self.system.has_user = lambda name: (_ for _ in ()).throw(OSError("broken")) if self.system.users else False
        with self.assertRaises(node.NodeError), redirect_stdout(io.StringIO()) as out:
            self.pair()
        self.assertEqual(self.server.state.removed, [])

    def test_refuses_a_second_pairing_and_a_foreign_user(self):
        self.system.users.add("todolino-job")
        with self.assertRaises(node.NodeError):
            self.pair()
        self.assertIn("todolino-job", self.system.users)

    def test_refuses_more_disk_than_is_free(self):
        self.system.free = 10 * GIB
        with self.assertRaisesRegex(node.NodeError, "Platz"):
            self.pair()

    def test_only_https_outside_this_machine(self):
        node.check_server_url("https://todo.example.de")
        node.check_server_url("http://127.0.0.1:8080")
        for url in ("http://todo.example.de", "ftp://x", "https://user@host", "http://127.0.0.1.example.de"):
            with self.assertRaises(node.NodeError, msg=url):
                node.check_server_url(url)


class CodeEntryTests(Case):
    def test_the_code_is_asked_for_hidden_when_the_command_carries_none(self):
        code, asked = self.server.state.new_code(), []

        def secret(prompt):
            asked.append(prompt)
            return f" {code.lower()} "
        with redirect_stdout(io.StringIO()) as out:
            node.pair(self.layout, self.system, self.url, None, self.limits, ask=lambda _: "j", ask_code=secret)
        self.assertEqual(len(asked), 1)
        self.assertNotIn(code, out.getvalue())
        self.assertTrue(self.layout.config.exists())

    def test_no_code_typed_changes_nothing(self):
        with self.assertRaisesRegex(node.NodeError, "Einmalcode"), redirect_stdout(io.StringIO()):
            node.pair(self.layout, self.system, self.url, None, self.limits, ask=lambda _: "j", ask_code=lambda _: "")
        self.assertEqual(self.files(), [])

    def test_the_code_is_optional_on_the_command_line(self):
        for when in ("always", "night", "idle", "night-idle"):
            args = node.parser().parse_args(["pair", "--server", "https://todo.example.org", "--when", when])
            self.assertEqual((args.code, args.when), (None, when))

    def test_the_summary_says_who_chooses_the_code_that_runs(self):
        shown = self.pair()
        self.assertIn(f"Programme wählen die Administratoren von {self.url}", shown)


class LimitTests(unittest.TestCase):
    def test_slice_carries_cpu_memory_and_task_limits(self):
        unit = node.slice_unit(node.Limits(50, 25, 20, "always"), cpus=8, ram=16 * GIB)
        for line in ("CPUQuota=400%", f"MemoryMax={4 * GIB}", "MemorySwapMax=0", "TasksMax=4096", "CPUWeight=20"):
            self.assertIn(line, unit)

    def test_server_can_lower_but_never_raise(self):
        local = node.Limits(50, 50, 100, "night")
        self.assertEqual(local.lowered({"cpu": 90, "ram": 90, "disk": 500, "when": "always"}), local)
        self.assertEqual(local.lowered({"cpu": 20, "ram": 10, "disk": 30, "when": "idle"}),
                         node.Limits(20, 10, 30, "night-idle"))
        self.assertEqual(local.lowered(None), local)
        self.assertEqual(local.lowered({"cpu": "90", "ram": -5, "disk": True, "when": "noon"}), local)

    def test_limits_out_of_range_are_refused(self):
        for bad in ((0, 50, 20, "always"), (95, 50, 20, "always"), (50, 50, 1, "always"), (50, 50, 20, "noon")):
            with self.assertRaises(node.NodeError, msg=bad):
                node.Limits(*bad).check()

    def test_time_windows(self):
        day, night = datetime.datetime(2026, 1, 1, 12), datetime.datetime(2026, 1, 1, 23)
        self.assertTrue(node.may_work("always", day, load=9))
        self.assertFalse(node.may_work("night", day, load=0))
        self.assertTrue(node.may_work("night", night, load=9))
        self.assertTrue(node.may_work("night", datetime.datetime(2026, 1, 1, 5, 59), load=0))
        self.assertFalse(node.may_work("night", datetime.datetime(2026, 1, 1, 6), load=0))
        self.assertTrue(node.may_work("idle", day, load=0.1))
        self.assertFalse(node.may_work("idle", day, load=0.9))
        self.assertFalse(node.may_work("night-idle", night, load=0.9))


def job(**over):
    value = {"id": "11111111-1111-1111-1111-111111111111", "kind": "test", "recipe": "python-unittest",
             "cloneURL": "https://github.com/example/repo.git", "commit": "a" * 40, "directory": "tests",
             "timeoutSeconds": 120}
    value.update(over)
    return value


class JobTests(unittest.TestCase):
    def test_accepts_the_fixed_kinds(self):
        self.assertEqual(node.check_job(job())["recipe"], "python-unittest")
        node.check_job(job(kind="build", recipe="npm-build", directory=""))
        node.check_job({"id": job()["id"], "kind": "selfcheck"})

    def test_rejects_everything_else(self):
        bad = [job(kind="shell"), job(recipe="rm -rf /"), job(kind="build"), job(command="id"), job(id="../../etc"),
               job(cloneURL="ssh://host/x"), job(cloneURL="https://u:p@host/x"), job(cloneURL="--upload-pack=id"),
               job(cloneURL="https://host/x y"), job(commit="main"), job(commit="-x"), job(directory="../.."),
               job(kind=["test"]), job(kind={"a": 1}), job(recipe=["x"]), job(directory="/etc"), job(directory="-x"), job(timeoutSeconds=0), job(timeoutSeconds="60"), "no job"]
        for value in bad:
            with self.assertRaises(node.JobRejected, msg=value):
                node.check_job(value)

    def test_job_runs_closed_off(self):
        argv = node.job_argv(node.check_job(job()), node.Layout(Path("/")), seconds=60, memory=2 * GIB,
                             deny=["192.168.0.0/24"])
        self.assertEqual(argv[0], "systemd-run")
        text = " ".join(argv)
        for part in ("--slice=todolino.slice", "User=todolino-job", "NoNewPrivileges=yes", "RootDirectory=/var/lib/todolino-node/work/jobs/",
                     "CapabilityBoundingSet=", "PrivateDevices=yes", "ProtectProc=invisible", "ProtectKernelTunables=yes",
                     "RestrictNamespaces=yes", "RuntimeMaxSec=60", "KillSignal=SIGKILL", f"MemoryMax={2 * GIB}", "KillMode=control-group",
                     "IPAddressDeny=", "192.168.0.0/24", "127.0.0.0/8", "10.0.0.0/8", "fe80::/10"):
            self.assertIn(part, text)
        for host_path in ("/home", "/root", "/etc/todolino-node", "/run/docker.sock", "/var/lib/todolino-node/config"):
            self.assertNotIn("BindReadOnlyPaths=" + host_path, argv)
        self.assertNotIn(job()["cloneURL"], argv[argv.index("-c") + 1], "server values never enter the script text")
        self.assertIn(job()["cloneURL"], argv[argv.index("-c") + 2:])

    def test_without_a_commit_the_newest_state_is_taken(self):
        newest = job()
        del newest["commit"]
        argv = node.job_argv(node.check_job(newest), node.Layout(Path("/")), seconds=60, memory=2 * GIB, deny=[])
        self.assertEqual(argv[argv.index("-c") + 3:], [newest["cloneURL"], "", newest.get("directory", "")])
        self.assertIn('git fetch -q --depth 1 -- "$1" "${2:-HEAD}"', argv[argv.index("-c") + 1])

    def test_longest_runtime_is_set_on_the_device(self):
        self.assertEqual(node.run_seconds(job(timeoutSeconds=10 ** 6), max_minutes=30), 1800)
        self.assertEqual(node.run_seconds(job(timeoutSeconds=60), max_minutes=30), 60)


class NetworkTests(unittest.TestCase):
    def test_every_network_of_the_host_is_denied(self):
        addresses = [{"addr_info": [{"local": "2001:db8:1:2::5", "prefixlen": 64}, {"local": "127.0.0.1", "prefixlen": 8}]}]
        routes = [{"dst": "default", "gateway": "203.0.113.1"}, {"dst": "203.0.113.0/24"}, {"dst": "198.51.100.7"}]
        self.assertEqual(node.host_networks(addresses, routes),
                         ["127.0.0.0/8", "198.51.100.7/32", "2001:db8:1:2::/64", "203.0.113.0/24"])


class AgentTests(Case):
    def agent(self, outcome=None):
        self.pair()
        agent = node.Agent(self.layout, self.system)
        agent.started = []

        def start(spec, seconds):
            agent.started.append(spec)
            return FakeProcess(outcome)
        agent.start = start
        return agent

    def test_heartbeat_claims_runs_and_reports(self):
        agent = self.agent(outcome=0)
        self.server.state.queue.append(job())
        agent.tick()
        agent.tick()
        self.assertEqual([r[1]["outcome"] for r in self.server.state.results], ["passed"])
        beat = self.server.state.heartbeats[0]
        self.assertEqual(beat["limits"], {"cpu": 50, "ram": 50, "disk": 20, "when": "always"})
        self.assertIn("python-unittest", beat["recipes"])
        self.assertEqual((beat["chosen"], beat["cores"], beat["memoryGB"]), (beat["limits"], 8, 16))

    def test_unknown_kind_is_rejected_and_never_started(self):
        agent = self.agent()
        self.server.state.queue.append(job(kind="shell", recipe="id"))
        agent.tick()
        self.assertEqual(agent.started, [])
        self.assertEqual(self.server.state.results[0][1]["outcome"], "rejected")

    def test_paused_takes_no_new_job(self):
        agent = self.agent()
        self.server.state.heartbeat_answer = {"paused": True}
        self.server.state.queue.append(job())
        agent.tick()
        self.assertEqual(agent.started, [])

    def test_stop_kills_the_running_job_and_returns_it_to_the_queue(self):
        agent = self.agent()
        self.server.state.queue.append(job())
        agent.tick()
        self.server.state.heartbeat_answer = {"command": "stopJobs"}
        agent.tick()
        self.assertEqual(self.server.state.results[0][1]["outcome"], "requeued")
        self.assertIsNone(agent.running)

    def test_lowered_limits_reach_the_running_slice(self):
        agent = self.agent()
        self.server.state.heartbeat_answer = {"limits": {"cpu": 25, "ram": 90}}
        agent.tick()
        self.assertIn(["systemctl", "set-property", "--runtime", "todolino.slice", "CPUQuota=200%",
                       f"MemoryMax={8 * GIB}"], self.system.commands)

    def test_revoked_token_stops_the_job_and_wipes_work_data(self):
        agent = self.agent()
        self.server.state.queue.append(job())
        agent.tick()
        leftover = self.layout.jobs / "x"
        leftover.mkdir(parents=True)
        self.server.state.tokens.clear()
        agent.tick()
        self.assertIsNone(agent.running)
        self.assertFalse(leftover.exists())

    def test_window_end_returns_the_job_to_the_queue(self):
        agent = self.agent()
        self.server.state.queue.append(job())
        agent.tick()
        self.server.state.heartbeat_answer = {"limits": {"when": "night"}}
        agent.clock = lambda: datetime.datetime(2026, 1, 1, 12)
        agent.tick()
        self.assertEqual(self.server.state.results[0][1]["outcome"], "requeued")

    def test_full_disk_takes_no_new_job(self):
        agent = self.agent()
        self.system.used = 21 * GIB
        self.server.state.queue.append(job())
        agent.tick()
        self.assertEqual(agent.started, [])

    def test_a_result_the_server_refuses_is_not_sent_forever(self):
        agent = self.agent(outcome=0)
        self.server.state.result_status = 410
        self.server.state.queue += [job(), job(id="22222222-2222-2222-2222-222222222222")]
        for _ in range(3):
            agent.tick()
        self.assertEqual(len(agent.started), 2)

    def test_nonsense_answers_do_not_end_the_program(self):
        agent = self.agent()
        for answer in (["x"], "x", {"cancelJobIDs": 5, "limits": "x"}):
            self.server.state.heartbeat_answer = answer
            agent.tick()

    def test_a_lowered_disk_limit_ends_the_running_job_that_passes_it(self):
        agent = self.agent()
        self.server.state.queue.append(job())
        agent.tick()
        self.server.state.heartbeat_answer = {"limits": {"disk": 10}}
        self.system.used = 11 * GIB
        agent.tick()
        self.assertIsNone(agent.running)
        self.assertEqual(self.server.state.results[0][1]["outcome"], "failed")
        self.assertIn("disk limit", self.server.state.results[0][1]["output"])

    def test_a_nearly_full_host_takes_no_new_job(self):
        agent = self.agent()
        self.system.free = 1 * GIB
        self.server.state.queue.append(job())
        agent.tick()
        self.assertEqual(agent.started, [])

    def test_remove_from_todolino_starts_the_removal_outside_the_limits(self):
        agent = self.agent()
        self.server.state.heartbeat_answer = {"command": "remove"}
        agent.tick()
        self.assertIn(["systemd-run", "--collect", "--unit=todolino-remove", str(self.layout.program), "remove",
                       "--yes", "--now"], self.system.commands)


class UsageTests(Case):
    def test_the_heartbeat_names_the_system_and_how_busy_it_is(self):
        self.pair()
        (self.root / "etc").mkdir(exist_ok=True)
        (self.root / "etc/os-release").write_text('NAME="Debian"\nPRETTY_NAME="Debian GNU/Linux 13"\n')
        group = self.root / "sys/fs/cgroup/todolino.slice"
        group.mkdir(parents=True)
        (group / "memory.current").write_text(str(4 * GIB))
        (group / "cpu.stat").write_text("usage_usec 1000000\n")
        elapsed = [0.0]
        agent = node.Agent(self.layout, self.system, elapsed=lambda: elapsed[0])
        agent.tick()
        elapsed[0] = 10.0
        (group / "cpu.stat").write_text("usage_usec 21000000\n")   # 20 s of CPU in 10 s on 8 cores
        agent.tick()
        first, second = self.server.state.heartbeats[-2:]
        self.assertEqual(first["os"], "Debian GNU/Linux 13")
        self.assertEqual((first["cpuPercent"], first["ramPercent"]), (0, 25))
        self.assertEqual((second["cpuPercent"], second["ramPercent"]), (25, 25))


class OutputTests(Case):
    def test_secrets_are_filtered_before_the_output_leaves_the_device(self):
        self.pair()
        agent = node.Agent(self.layout, self.system)
        token = json.loads(self.layout.config.read_text())["token"]
        markers = ["ghp_" + "A1b2" * 9, "github_pat_" + "a1" * 30, "AKIA" + "ABCD1234" * 2, "Bearer abcdef0123456789abcdef",
                   "https://user:hunter2hunter2@host/x", "password=hunter3hunter3",
                   "-----BEGIN PRIVATE KEY-----\nMARKERMARKER\n-----END PRIVATE KEY-----", token]
        logged = []
        agent.log = logged.append
        agent.start = lambda spec, seconds: FakeProcess(1, "\n".join(["kept line", *markers]))
        self.server.state.queue.append(job())
        agent.tick()
        agent.tick()
        sent = self.server.state.results[0][1]["output"]
        self.assertIn("kept line", sent)
        for part in ("A1b2A1b2", "a1a1a1", "ABCD1234", "abcdef0123456789", "hunter2", "hunter3", "MARKERMARKER", token):
            self.assertNotIn(part, sent)
            self.assertNotIn(part, " ".join(logged))


class ContactTests(Case):
    def running(self):
        self.pair()
        self.elapsed = [0.0]
        agent = node.Agent(self.layout, self.system, elapsed=lambda: self.elapsed[0])
        agent.start = lambda spec, seconds: FakeProcess(None)
        self.server.state.queue.append(job())
        agent.tick()
        self.assertIsNotNone(agent.running)
        return agent

    def lose_the_server(self):
        self.server.shutdown()
        self.server.server_close()

    def test_work_goes_on_through_a_short_outage(self):
        agent = self.running()
        self.lose_the_server()
        self.elapsed[0] = 299
        agent.tick()
        self.assertIsNotNone(agent.running)

    def test_five_minutes_without_a_confirmed_contact_end_the_job(self):
        agent = self.running()
        self.lose_the_server()
        self.elapsed[0] = 301
        agent.tick()
        self.assertIsNone(agent.running)
        self.assertEqual(agent.reports[0][1]["outcome"], "requeued")

    def test_the_heartbeat_tells_whether_the_pause_has_arrived(self):
        self.pair()
        agent = node.Agent(self.layout, self.system)
        self.server.state.heartbeat_answer = {"paused": True}
        agent.tick()
        agent.tick()
        self.assertEqual([beat["paused"] for beat in self.server.state.heartbeats], [False, True])


class QuestionTests(unittest.TestCase):
    def test_the_answer_is_read_from_the_terminal(self):
        master, slave = os.openpty()
        self.addCleanup(os.close, master)
        self.addCleanup(os.close, slave)
        os.write(master, b"j\n")
        self.assertEqual(node._ask("Weiter? [j/N] ", os.ttyname(slave)).strip(), "j")


class FakeProcess:
    def __init__(self, code, text="output"):
        self.code, self.text = code, text
        self.killed = False

    def poll(self):
        return -9 if self.killed else self.code

    def stop(self):
        self.killed = True

    def output(self):
        return self.text


class RemovalTests(Case):
    def test_removes_everything_and_counts(self):
        self.pair()
        (self.layout.jobs / "old").mkdir(parents=True)
        left, shown = self.remove()
        self.assertEqual(left, [])
        self.assertEqual(self.files(), [])
        self.assertFalse(self.system.users or self.system.mounts or self.system.units)
        self.assertRegex(shown, r"(\d+) von \1 angelegten Teilen sind weg")
        self.assertIn("Wird gelöscht", shown)
        lines = [line for line in shown.splitlines() if line.startswith("  ")]
        self.assertEqual(len(lines), len(set(lines)), "every entry can be told apart")
        self.assertIn("  Arbeitslaufwerk", shown)
        self.assertEqual(len(self.server.state.removed), 1)

    def test_keeps_what_was_there_before(self):
        (self.root / "usr/local/bin").mkdir(parents=True)
        (self.root / "usr/local/bin/other").write_text("x")
        before = self.files()
        self.pair()
        self.remove()
        self.assertEqual(self.files(), before)

    def test_reports_what_could_not_be_removed(self):
        self.pair()
        self.system.fail_on = "userdel"
        left, shown = self.remove()
        self.assertEqual([item[0] for item in left], ["user"])
        self.assertNotIn("Restlos entfernt", shown)
        self.assertTrue(self.layout.manifest.exists(), "a second run needs the list")
        self.system.fail_on = None
        self.assertEqual(self.remove()[0], [])
        self.assertEqual(self.files(), [])

    def test_a_limit_lowered_by_todolino_leaves_nothing_behind(self):
        self.pair()
        self.server.state.heartbeat_answer = {"limits": {"cpu": 10}}
        node.Agent(self.layout, self.system).tick()
        self.assertEqual(self.remove()[0], [])
        self.assertEqual(self.files(), [])

    def test_works_without_the_server(self):
        self.pair()
        self.server.shutdown()
        self.server.server_close()
        left, shown = self.remove()
        self.assertEqual(left, [])
        self.assertIn("nicht erreichbar", shown)

    def test_no_means_nothing_happens(self):
        self.pair()
        before = self.files()
        with redirect_stdout(io.StringIO()):
            node.remove(self.layout, self.system, ask=lambda _: "n")
        self.assertEqual(self.files(), before)


class NoListeningTests(unittest.TestCase):
    def test_the_program_never_listens(self):
        source = (HERE.parent / "todolino_node.py").read_text()
        for word in (".listen(", ".bind(", "socketserver", "http.server", "ListenStream"):
            self.assertNotIn(word, source)


if __name__ == "__main__":
    unittest.main()
