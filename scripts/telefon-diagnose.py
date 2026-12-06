#!/usr/bin/env python3
"""Telefon-Gespräch Schritt für Schritt gegen einen Server prüfen, mit denselben Aufrufen wie die iOS-App (Karte AB95EE20).

Aufruf:  telefon-diagnose.py BASIS_URL                       Außenprobe ohne Anmeldung (Vorschaltung und Pfade, 2 Schritte)
         telefon-diagnose.py BASIS_URL SITZUNGS_TOKEN        volle Prüfung (nur Standardbibliothek)
         z. B. telefon-diagnose.py https://todo.example 0123abc…   (Token einer Anmeldung der Person, nie ausgeben oder ablegen)

Schritte (jeder meldet ok/FEHLER mit dem HTTP-Status und sagt, wo das Problem liegt):
  1. GET  /v1/me/voice-conversation        Recht „Sprache nutzen“, Monatsverbrauch
  2. POST /v1/voice/conversations          Beginn, Body {"client":"iphone"} wie in `PhoneCall.startPhoneCall`
  3. WebSocket streamPath (Authorization: Bearer, Accept: application/json wie `phoneStreamRequest`)
  4. erste Nachrichten des Servers         Zeigt, ob der Server OpenAI erreicht (state/ended-Grund) – keine Inhalte
  5. POST /v1/voice/conversations/{id}/end Aufräumen

Es wird nichts beantwortet oder gespeichert. Der Schlüssel zu OpenAI bleibt auf dem Server; es fließt kein Ton.
Ausgabe ohne Token. Exit 0 nur, wenn alle Schritte ok sind.
"""
import base64
import json
import os
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

if len(sys.argv) not in (2, 3):
    sys.exit(__doc__)
base = sys.argv[1].rstrip("/")
token = sys.argv[2] if len(sys.argv) == 3 else ""
url = urllib.parse.urlparse(base)
failures = []


def say(ok, step, detail=""):
    print(("ok     " if ok else "FEHLER ") + step + (f"  {detail}" if detail else ""))
    if not ok:
        failures.append(step)


def http(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else (b"{}" if method == "POST" else None)
    req = urllib.request.Request(base + path, method=method, data=data, headers={
        "Authorization": f"Bearer {token}", "Accept": "application/json", **({"Content-Type": "application/json"} if data else {})})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:  # noqa: BLE001
        return None, str(type(e).__name__).encode()


def parse(raw):
    try:
        return json.loads(raw)
    except Exception:  # noqa: BLE001
        return {}


def frames(sock, seconds):
    """Reads server text frames (unmasked) for up to `seconds`; yields parsed JSON objects."""
    sock.settimeout(1.0)
    end = time.time() + seconds
    buf = b""
    while time.time() < end:
        try:
            chunk = sock.recv(65536)
        except socket.timeout:
            chunk = None
        except OSError:
            return
        if chunk == b"":
            return
        if chunk:
            buf += chunk
        while len(buf) >= 2:
            op, ln = buf[0] & 0x0F, buf[1] & 0x7F
            off = 2
            if ln == 126:
                if len(buf) < 4: break
                ln, off = int.from_bytes(buf[2:4], "big"), 4
            elif ln == 127:
                if len(buf) < 10: break
                ln, off = int.from_bytes(buf[2:10], "big"), 10
            if len(buf) < off + ln: break
            payload, buf = buf[off:off + ln], buf[off + ln:]
            if op == 8:
                yield {"type": "(Server schließt)"}
                return
            if op == 1:
                yield parse(payload)


def edge_probe():
    """Ohne Anmeldung: kommt jede Antwort vom Server der App (JSON) oder schon von der Vorschaltung (Proxy-Seite)?"""
    import uuid
    st, raw = http("POST", "/v1/voice/conversations", {"client": "iphone"})
    say(st == 401 and bool(raw.lstrip().startswith(b"{")), "A Gesprächsbeginn erreicht den Server",
        f"HTTP {st}" + ("" if st == 401 else ": erwartet 401 (JSON) ohne Anmeldung; anderes Ergebnis = Vorschaltung oder alter Server"))
    port = url.port or (443 if url.scheme == "https" else 80)
    code, body = "?", b""
    try:
        sock = socket.create_connection((url.hostname, port), timeout=15)
        if url.scheme == "https":
            sock = ssl.create_default_context().wrap_socket(sock, server_hostname=url.hostname)
        sock.sendall((f"GET /v1/voice/conversations/{uuid.uuid4()}/stream HTTP/1.1\r\nHost: {url.netloc}\r\nUpgrade: websocket\r\n"
                      "Connection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        sock.settimeout(15)
        head = sock.recv(8192)
        code = head.split(b"\r\n", 1)[0].decode(errors="replace").split(" ")[1] if head else "ohne Antwort"
        body = head.split(b"\r\n\r\n", 1)[-1]
        sock.close()
    except Exception as e:  # noqa: BLE001
        say(False, "B Gesprächskanal (WebSocket) erreicht den Server", f"keine Verbindung ({type(e).__name__})")
        return
    # Ohne Anmeldung weist der Server den Upgrade ab, indem er die Verbindung ohne Antwort schließt; eine Vorschaltung macht daraus 502/503/521.
    # Diese Probe kann „Vorschaltung blockiert“ von „Server weist ab“ deshalb nicht trennen: nur der Hinweis, die Entscheidung bringt die volle Prüfung.
    if code in ("101", "401", "403", "404"):
        say(True, "B Gesprächskanal (WebSocket) beantwortet", f"HTTP {code}")
    else:
        print(f"unklar B Gesprächskanal (WebSocket) ohne Anmeldung: HTTP {code} (Vorschaltung oder abgewiesener Upgrade); entscheidet erst die volle Prüfung mit Token")
    print("\nErgebnis (Außenprobe):", "Server hinter der Vorschaltung antwortet" if not failures else "Fehler bei: " + "; ".join(failures))
    print("Für die volle Prüfung mit Anmeldung: Token als zweites Argument.")


if not token:
    edge_probe()
    sys.exit(1 if failures else 0)

# 1
st, raw = http("GET", "/v1/me/voice-conversation")
acc = parse(raw)
if st == 200 and acc.get("allowed"):
    say(True, "1 Recht und Verbrauch", f"allowed, {(acc.get('usage') or {}).get('label', '?')}")
elif st == 200:
    say(False, "1 Recht und Verbrauch", "HTTP 200, aber allowed=false: Konto hat das Recht „Sprache nutzen“ nicht (Administratoren immer)")
elif st == 401:
    say(False, "1 Recht und Verbrauch", "HTTP 401: Token abgelaufen oder falsch")
elif st == 404:
    say(False, "1 Recht und Verbrauch", "HTTP 404: Server kennt das Gespräch nicht, zu alter Stand (Deploy nötig)")
else:
    say(False, "1 Recht und Verbrauch", f"HTTP {st}: Server-Fehler oder nicht erreichbar")

# 2
st, raw = http("POST", "/v1/voice/conversations", {"client": "iphone"})
conv = parse(raw)
call_id = conv.get("id")
if st == 201 and call_id and conv.get("streamPath"):
    say(True, "2 Gespräch beginnen", f"201, Weg {conv.get('route')}, Zustand {conv.get('state')}")
else:
    hint = {403: "Recht fehlt", 404: "zu alter Server", 409: f"kein Weg ({conv.get('reason') or conv.get('error') or 'no_route'}): OpenAI-Schlüssel fehlt auf dem Server oder Monatsgrenze erreicht",
            401: "Anmeldung ungültig"}.get(st, "Server-Fehler, im Server-Protokoll nachsehen (Migration `voice_conversations` gelaufen?)")
    say(False, "2 Gespräch beginnen", f"HTTP {st}: {hint}")
    sys.exit(1)

# 3
path = conv["streamPath"]
port = url.port or (443 if url.scheme == "https" else 80)
try:
    sock = socket.create_connection((url.hostname, port), timeout=15)
    if url.scheme == "https":
        sock = ssl.create_default_context().wrap_socket(sock, server_hostname=url.hostname)
    key = base64.b64encode(os.urandom(16)).decode()
    sock.sendall((f"GET {path} HTTP/1.1\r\nHost: {url.netloc}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                  f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\nAuthorization: Bearer {token}\r\n"
                  "Accept: application/json\r\n\r\n").encode())
    head = b""
    sock.settimeout(15)
    while b"\r\n\r\n" not in head and len(head) < 16384:
        part = sock.recv(4096)
        if not part: break
        head += part
    status_line = head.split(b"\r\n", 1)[0].decode(errors="replace")
    code = status_line.split(" ")[1] if status_line.count(" ") >= 1 else "?"
    rest = head.split(b"\r\n\r\n", 1)[1] if b"\r\n\r\n" in head else b""
except Exception as e:  # noqa: BLE001
    say(False, "3 Gesprächskanal (WebSocket)", f"keine Verbindung ({type(e).__name__})")
    http("POST", f"/v1/voice/conversations/{call_id}/end")
    sys.exit(1)
if code == "101":
    say(True, "3 Gesprächskanal (WebSocket)", "101 Switching Protocols")
else:
    hint = {"401": "Sitzung abgelehnt", "403": "Sitzung abgelehnt", "404": "Pfad unbekannt", "426": "Server verlangt Upgrade, Proxy reicht es nicht durch",
            "502": "Vorschaltung (Proxy) erreicht den Server nicht", "503": "Vorschaltung (Proxy) lehnt das Upgrade ab oder kein Server frei",
            "521": "Vorschaltung meldet „Server down“: der Server schloss die Verbindung ohne Antwort"}.get(code, "Antwort nicht vom Server der App erwartet")
    say(False, "3 Gesprächskanal (WebSocket)", f"{status_line.strip()}: {hint}")
    http("POST", f"/v1/voice/conversations/{call_id}/end")
    sys.exit(1)

# 4
seen = []
first = list(frames(sock, 6)) if not rest else []
if rest:
    # rare: first frame(s) already in `rest`; feed them through a socketpair-free path
    buf = rest
    while len(buf) >= 2:
        op, ln = buf[0] & 0x0F, buf[1] & 0x7F
        off = 2
        if ln == 126: ln, off = int.from_bytes(buf[2:4], "big"), 4
        if len(buf) < off + ln: break
        payload, buf = buf[off:off + ln], buf[off + ln:]
        if op == 1: first.append(parse(payload))
    first += list(frames(sock, 4))
for ev in first:
    t = ev.get("type")
    seen.append(t if t != "state" else f"state {ev.get('state')}")
    if t == "ended":
        seen[-1] = f"ended ({ev.get('reason')})"
ended_fehler = any(s == "ended (fehler)" for s in seen)
if not seen:
    say(False, "4 Antwort des Servers", "nichts innerhalb von 6 s: Server kommt nicht zu OpenAI oder Proxy puffert")
elif ended_fehler:
    say(False, "4 Antwort des Servers", f"{', '.join(seen)}: der Server erreicht OpenAI nicht oder OpenAI lehnt ab (Schlüssel, Internetausgang, Modell)")
elif seen == ["(Server schließt)"]:
    say(False, "4 Antwort des Servers", "Server schloss sofort: OpenAI-Verbindung kam nicht zustande")
else:
    say(True, "4 Antwort des Servers", ", ".join(seen[:6]))
try:
    sock.close()
except OSError:
    pass

# 5
st, _ = http("POST", f"/v1/voice/conversations/{call_id}/end")
say(st in (200, 204), "5 Gespräch beenden", f"HTTP {st}")

print("\nErgebnis:", "alles ok, die App kommt bis zum ersten Ton" if not failures else "Fehler bei: " + "; ".join(failures))
sys.exit(1 if failures else 0)
