"""Test double of the server side of contracts/device-node.yaml. Not shipped."""
import json
import secrets
import socketserver
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CODE_LIFETIME_S = 600


class State:
    def __init__(self, clock=time.time):
        self.clock = clock
        self.codes = {}      # code -> (expires at, used)
        self.tokens = set()
        self.queue = []      # jobs waiting to be claimed
        self.results = []    # (job id, body)
        self.heartbeats = []
        self.removed = []
        self.heartbeat_answer = {}
        self.result_status = 204

    def new_code(self):
        code = secrets.token_hex(8).upper()
        self.codes[code] = [self.clock() + CODE_LIFETIME_S, False]
        return code


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def _send(self, status, body=None):
        data = json.dumps(body).encode() if body is not None else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        state = self.server.state
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
        if self.path == "/v1/runner/pair":
            entry = state.codes.get(body.get("code"))
            if not entry or entry[1] or state.clock() >= entry[0]:
                return self._send(401, {"error": True})
            entry[1] = True
            token = secrets.token_urlsafe(32)
            state.tokens.add(token)
            return self._send(200, {"deviceID": "00000000-0000-0000-0000-000000000001", "token": token})
        token = (self.headers.get("Authorization") or "").removeprefix("Bearer ")
        if token not in state.tokens:
            return self._send(401, {"error": True})
        if self.path == "/v1/node/heartbeat":
            state.heartbeats.append(body)
            return self._send(200, state.heartbeat_answer)
        if self.path == "/v1/node/jobs/claim":
            return self._send(200, state.queue.pop(0)) if state.queue else self._send(204)
        if self.path.startswith("/v1/node/jobs/") and self.path.endswith("/result"):
            state.results.append((self.path.split("/")[4], body))
            return self._send(state.result_status)
        if self.path == "/v1/node/removed":
            state.removed.append(body)
            state.tokens.discard(token)
            return self._send(204)
        return self._send(404, {"error": True})


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def server_bind(self):
        # HTTPServer.server_bind looks up the host name, which can block for 35 s on macOS.
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = "localhost", self.server_address[1]


def start(port=0, clock=time.time):
    server = Server(("127.0.0.1", port), Handler)
    server.state = State(clock)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server
