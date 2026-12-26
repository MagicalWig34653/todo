#!/usr/bin/env python3
"""Stand-in for the Anthropic Messages API in the E2E specs assistant-chat (ADR 0049, card A3402FAD). Never a real call.

Usage: python3 -I scripts/anthropic-mock.py <port> <expected key>     (listens on 127.0.0.1 only)

Answers POST /v1/messages deterministically from the new chat message (field neue_nachricht.text of the user turn):
  "Wie läuft das Projekt?" -> a summary built from projektstand, art brain without it
  contains "unklar"    -> art brain (the server stays silent, the message stays for the brain)
  contains "schwierig" -> Haiku says art schwierig, Sonnet answers
  contains "kaputt"    -> (sidebar assistant) 529, the API call fails
  contains "teuer"     -> answer that reports 8.2 million input tokens (0.82 $ at the Haiku price, pushes a 1 $ limit past 80 %)
  anything else        -> a short answer
The sidebar assistant (spec assistant-route) sends plain user content and gets a plain text block back.
Rejects requests without the expected key, without anthropic-version or without the cached system prompt (401/400), so a
wrong request shows up in the spec as a missing answer.
"""
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1])
KEY = sys.argv[2]


def reply(model, art, text, input_tokens=1200, output_tokens=40):
    payload = json.dumps({"art": art, "text": text}, ensure_ascii=False)
    return {
        "id": "msg_e2e", "type": "message", "role": "assistant", "model": model,
        "content": [{"type": "text", "text": payload}],
        "stop_reason": "end_turn",
        "usage": {"input_tokens": input_tokens, "output_tokens": output_tokens,
                  "cache_creation_input_tokens": 0, "cache_read_input_tokens": 900},
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stderr.write("anthropic-mock: " + (fmt % args) + "\n")

    def send(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.send(200, {"ok": True}) if self.path == "/health" else self.send(404, {"error": "not_found"})

    def do_POST(self):
        if self.path != "/v1/messages":
            return self.send(404, {"type": "error", "error": {"type": "not_found_error"}})
        if self.headers.get("x-api-key") != KEY:
            return self.send(401, {"type": "error", "error": {"type": "authentication_error"}})
        if not self.headers.get("anthropic-version"):
            return self.send(400, {"type": "error", "error": {"type": "invalid_request_error", "message": "version"}})
        body = json.loads(self.rfile.read(int(self.headers.get("content-length", "0"))) or b"{}")
        system = body.get("system") or [{}]
        if system[0].get("cache_control", {}).get("type") != "ephemeral":
            return self.send(400, {"type": "error", "error": {"type": "invalid_request_error", "message": "cache"}})
        model = body.get("model", "")
        try:
            context = json.loads(body["messages"][-1]["content"])
            text = context["neue_nachricht"]["text"].lower()
        except (KeyError, IndexError, ValueError, TypeError):
            # Sidebar assistant (card 152C59C9): plain user content, answer is a plain text block.
            content = (body.get("messages") or [{}])[-1].get("content")
            if isinstance(content, str) and "für die API freigegeben" in system[0].get("text", ""):
                if "kaputt" in content.lower():  # the API fails, the app says so
                    return self.send(529, {"type": "error", "error": {"type": "overloaded_error", "message": "overloaded"}})
                answer = reply(model, "", "")
                answer["content"] = [{"type": "text", "text": "Über die API: Gerade ist nichts überfällig."}]
                if "teuer" in content.lower():  # pushes a 1 $ monthly limit over
                    answer["usage"]["input_tokens"] = 8_200_000
                return self.send(200, answer)
            return self.send(400, {"type": "error", "error": {"type": "invalid_request_error", "message": "context"}})
        if "wie läuft das projekt" in text:
            status = context.get("projektstand")
            if not status:
                return self.send(200, reply(model, "brain", ""))
            count = status["anzahl_karten"]
            last = (status["letzte_aktivitaet"] or [None])[0]
            latest = f"am {last['datum'][8:10]}.{last['datum'][5:7]}. ({last['karte']})" if last else "keine"
            return self.send(200, reply(model, "antwort",
                f"Offene Karten: {count['offen']}, in Arbeit: {count['in_arbeit']}, zur Abnahme: {count['in_abnahme']}. "
                f"Letzte Aktivität {latest}. Offene Fragen: {status['anzahl_offene_fragen']}."))
        if "unklar" in text:
            return self.send(200, reply(model, "brain", ""))
        if "schwierig" in text:
            if "haiku" in model:
                return self.send(200, reply(model, "schwierig", ""))
            return self.send(200, reply(model, "antwort", "Gründlich geprüft: Die Karte ist offen, als Nächstes kommt der Test."))
        if "teuer" in text:
            return self.send(200, reply(model, "antwort", "Erledigt, das war eine lange Antwort.", input_tokens=8_200_000))
        return self.send(200, reply(model, "antwort", "Die Karte ist noch offen und wartet auf den Test."))


ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
