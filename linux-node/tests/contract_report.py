"""Bridge for DeviceNodeContractTests: parse a server command and emit the real device heartbeat.

Never executes the shell command or installs the program. The existing FakeSystem handles host access;
the Swift test passes the captured body through the authenticated server route and checks persistence.
"""
import json
import shlex
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]
import todolino_node as node  # noqa: E402
from test_node import FakeSystem  # noqa: E402


class HeartbeatTransport:
    def __init__(self):
        self.body = None

    def post(self, path, body):
        assert path == "/v1/node/heartbeat", path
        assert self.body is None, "Only one heartbeat expected"
        self.body = body
        # Stop after the heartbeat; no job, installation or host work is part of this contract test.
        return {"paused": True}


def heartbeat(command):
    words = shlex.split(command)
    assert words[:2] == ["curl", "-fsS"]
    assert words[3:7] == ["|", "sh", "-s", "--"]
    assert words[2].endswith("/node")
    # build-installer.sh forwards its arguments to this parser, adding pair and --server.
    args = node.parser().parse_args(["pair", "--server", words[2][:-len("/node")], *words[7:]])
    assert args.code is None, "The one-time code must be entered separately"
    limits = node.Limits(args.cpu, args.ram, args.disk, args.when)
    with tempfile.TemporaryDirectory(prefix="device-contract-") as temporary:
        layout = node.Layout(Path(temporary))
        layout.config.parent.mkdir(parents=True, exist_ok=True)
        layout.config.write_text(json.dumps({
            "server": args.server, "token": "synthetic-contract-token", "limits": vars(limits),
        }))
        agent = node.Agent(layout, FakeSystem(temporary))
        transport = HeartbeatTransport()
        agent.client = transport
        agent._tick()
        assert transport.body is not None
        return transport.body


if __name__ == "__main__":
    print(json.dumps(heartbeat(sys.argv[1])))
