#!/usr/bin/env python3
"""Stand-in for OpenAI Realtime in the E2E spec phone-call (card C40D42B2, T2 "Fragen klären per Gespräch"). Never a real call.

Usage: python3 -I scripts/realtime-mock.py <ws port> <control port> <expected key>     (stdlib only)

- ws://127.0.0.1:<ws port>/v1/realtime?model=…   the Todolino server connects here (TODO_OPENAI_BASE_URL=http://127.0.0.1:<ws port>).
  Rejects a handshake without "Authorization: Bearer <key>". Every event the server sends is recorded (audio only counted).
- http://<host>:<control port>/send      POST a JSON list of Realtime events; they go to the server over the open socket.
  .../received?type=<t>                  GET the recorded events of that type (all without type), audio payloads dropped.
  .../health                             GET 200 once listening, {"connected": bool}.
The spec scripts the provider side event by event (tool calls, audio, speech_started, response.done with usage), so a test is
deterministic and the server code under test is the real one.
"""
import base64
import hashlib
import json
import socket
import socketserver
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

WS_PORT = int(sys.argv[1])
CONTROL_PORT = int(sys.argv[2])
KEY = sys.argv[3]
GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

lock = threading.Lock()
received = []
current = {"sock": None}


def frame(text):
    data = text.encode()
    head = bytearray([0x81])
    n = len(data)
    if n < 126:
        head.append(n)
    elif n < 65536:
        head += bytes([126]) + n.to_bytes(2, "big")
    else:
        head += bytes([127]) + n.to_bytes(8, "big")
    return bytes(head) + data


def read_exact(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError
        buf += chunk
    return buf


def read_frame(sock):
    b1, b2 = read_exact(sock, 2)
    opcode = b1 & 0x0F
    n = b2 & 0x7F
    if n == 126:
        n = int.from_bytes(read_exact(sock, 2), "big")
    elif n == 127:
        n = int.from_bytes(read_exact(sock, 8), "big")
    mask = read_exact(sock, 4) if b2 & 0x80 else b"\0\0\0\0"
    payload = bytes(c ^ mask[i % 4] for i, c in enumerate(read_exact(sock, n)))
    return opcode, payload, bool(b1 & 0x80)


def record(text):
    try:
        event = json.loads(text)
    except ValueError:
        return
    if event.get("type") == "input_audio_buffer.append":
        event = {"type": event["type"], "bytes": len(event.get("audio", ""))}
    with lock:
        received.append(event)


class Realtime(socketserver.BaseRequestHandler):
    def handle(self):
        sock = self.request
        raw = b""
        while b"\r\n\r\n" not in raw:
            chunk = sock.recv(4096)
            if not chunk:
                return
            raw += chunk
        lines = raw.split(b"\r\n\r\n")[0].decode("latin-1").split("\r\n")
        headers = {k.strip().lower(): v.strip() for k, v in (l.split(":", 1) for l in lines[1:] if ":" in l)}
        if not lines[0].startswith("GET /v1/realtime") or headers.get("authorization") != f"Bearer {KEY}":
            sock.sendall(b"HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n")
            return
        accept = base64.b64encode(hashlib.sha1((headers["sec-websocket-key"] + GUID).encode()).digest()).decode()
        sock.sendall(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                      f"Sec-WebSocket-Accept: {accept}\r\n\r\n").encode())
        with lock:
            current["sock"] = sock
        sys.stderr.write("realtime-mock: connected\n")
        parts = b""
        try:
            while True:
                opcode, payload, fin = read_frame(sock)
                if opcode == 8:
                    break
                if opcode == 9:
                    sock.sendall(bytes([0x8A, len(payload)]) + payload)
                    continue
                if opcode in (0, 1):
                    parts += payload
                    if fin:
                        record(parts.decode(errors="replace"))
                        parts = b""
        except (ConnectionError, OSError):
            pass
        finally:
            with lock:
                if current["sock"] is sock:
                    current["sock"] = None
            sys.stderr.write("realtime-mock: closed\n")


class Control(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/health":
            with lock:
                return self.reply(200, {"connected": current["sock"] is not None})
        if url.path == "/received":
            kind = parse_qs(url.query).get("type", [None])[0]
            with lock:
                events = [e for e in received if kind is None or e.get("type") == kind]
            return self.reply(200, events)
        self.reply(404, {})

    def do_POST(self):
        if urlparse(self.path).path != "/send":
            return self.reply(404, {})
        events = json.loads(self.rfile.read(int(self.headers.get("content-length", "0"))) or b"[]")
        with lock:
            sock = current["sock"]
        if sock is None:
            return self.reply(409, {"reason": "not_connected"})
        for event in events:
            sock.sendall(frame(json.dumps(event)))
        self.reply(200, {"sent": len(events)})


class ControlServer(ThreadingHTTPServer):
    def server_bind(self):
        # HTTPServer.server_bind asks socket.getfqdn() for its own name before it listens (35 s seen on a Mac).
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    threading.Thread(target=Server(("127.0.0.1", WS_PORT), Realtime).serve_forever, daemon=True).start()
    control = ControlServer(("0.0.0.0", CONTROL_PORT), Control)
    control.daemon_threads = True
    sys.stderr.write(f"realtime-mock: ws {WS_PORT}, control {CONTROL_PORT}\n")
    control.serve_forever()
