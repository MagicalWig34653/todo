"""Shared helpers for E2E scripts against a disposable test backend and database."""

import argparse
import base64
import hashlib
import json
import os
import secrets
import sqlite3
import subprocess
import urllib.error
import urllib.parse
import urllib.request
import uuid
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path


class Checks:
    def __init__(self, detail_limit=None):
        self.detail_limit = detail_limit
        self.passed = 0
        self.failures = []

    def __call__(self, name, condition, detail=""):
        if condition:
            self.passed += 1
            print(f"ok   {name}")
            return
        self.failures.append(name)
        print(f"FAIL {name} {str(detail)[:self.detail_limit]}".rstrip())


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class HTTP:
    def __init__(self, base, *, timeout=None, follow_redirects=False, transcript=None):
        self.base = base
        self.timeout = timeout
        self.transcript = transcript
        self.opener = urllib.request.build_opener() if follow_redirects else urllib.request.build_opener(NoRedirect())

    def response(self, method, path, body=None, token=None, headers=None, raw=None):
        request_headers = dict(headers or {})
        if token:
            request_headers["Authorization"] = f"Bearer {token}"
        data = raw
        if body is not None:
            data = json.dumps(body).encode()
            request_headers.setdefault("Content-Type", "application/json")
        req = urllib.request.Request(self.base + path, method=method, data=data, headers=request_headers)
        try:
            with self.opener.open(req, timeout=self.timeout) as reply:
                status, payload, response_headers = reply.status, reply.read(), reply.headers
        except urllib.error.HTTPError as error:
            with error:
                status, payload, response_headers = error.code, error.read(), error.headers
        if self.transcript is not None:
            self.transcript.append(payload.decode(errors="replace"))
        return status, payload, response_headers

    def bytes(self, method, path, body=None, token=None, headers=None, raw=None):
        status, payload, _ = self.response(method, path, body, token, headers, raw)
        return status, payload

    def json(self, method, path, body=None, token=None, headers=None, raw=None, *, with_headers=False):
        status, payload, response_headers = self.response(method, path, body, token, headers, raw)
        decoded = decode_json(payload, fallback=payload)
        if with_headers:
            return status, decoded, response_headers
        return status, decoded


def decode_json(payload, fallback=None):
    try:
        return json.loads(payload)
    except (ValueError, TypeError):
        return fallback


def rpc(http, token, method, params=None, *, request_id=1):
    return http.json("POST", "/mcp", {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params or {}}, token)


def call_tool(http, token, name, arguments):
    status, body = rpc(http, token, "tools/call", {"name": name, "arguments": arguments})
    if not isinstance(body, dict):
        raise AssertionError(f"MCP tool {name} did not return a JSON object (HTTP {status})")
    if "result" not in body:
        return True, json.dumps(body), None
    result = body["result"]
    text = result["content"][0]["text"]
    return result.get("isError", False), text, decode_json(text)


def oauth_sign_in(http, session, project_ids, scope, client_name, *, connection_name=None):
    """Register a public client and obtain real tokens from the test backend."""
    def oauth_json(method, path, *, expected, **kwargs):
        status, body = http.json(method, path, **kwargs)
        if status != expected:
            error = body.get("error") if isinstance(body, dict) else None
            raise SystemExit(f"{method} {path.split('?')[0]} returned HTTP {status} ({error})")
        return body

    redirect = "http://127.0.0.1:54321/callback"
    client = oauth_json("POST", "/oauth/register", expected=201,
                        body={"client_name": client_name, "redirect_uris": [redirect]})["client_id"]
    resource = oauth_json("GET", "/.well-known/oauth-protected-resource/mcp", expected=200)["resource"]
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    query = urllib.parse.urlencode({
        "response_type": "code", "client_id": client, "redirect_uri": redirect, "scope": scope,
        "state": "s", "resource": resource, "code_challenge": challenge, "code_challenge_method": "S256",
    })
    consent = oauth_json("GET", "/oauth/authorize?" + query, expected=200, token=session,
                         headers={"Accept": "application/json"})["consent_token"]
    approval = {"consent_token": consent, "approve": True, "project_ids": project_ids}
    if connection_name is not None:
        approval["connection_name"] = connection_name
    callback = oauth_json("POST", "/oauth/consent", expected=200, token=session, body=approval)["redirect_uri"]
    code = urllib.parse.parse_qs(urllib.parse.urlparse(callback).query)["code"][0]
    tokens = oauth_json("POST", "/oauth/token", expected=200, body={
        "grant_type": "authorization_code", "client_id": client, "resource": resource,
        "code": code, "redirect_uri": redirect, "code_verifier": verifier,
    })
    return client, tokens


def access_token(http, session, project, scope, client_name):
    _, tokens = oauth_sign_in(http, session, [project], scope, client_name)
    return tokens["access_token"]


def named_connection(http, session, project_ids, scope, client_name, connection_name):
    _, tokens = oauth_sign_in(http, session, project_ids, scope, client_name, connection_name=connection_name)
    status, grants = http.json("GET", "/oauth/grants", token=session)
    if status != 200:
        raise SystemExit(f"GET /oauth/grants returned HTTP {status}")
    grant = next(grant["id"] for grant in grants if grant.get("name") == connection_name)
    return tokens["access_token"], grant


_USER_INSERT = "INSERT INTO users (id, display_name, is_admin, created_at) VALUES (?, ?, ?, ?)"
_SESSION_INSERT = "INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"


def _mariadb_literal(value):
    if isinstance(value, uuid.UUID):
        return f"X'{value.hex}'"
    if isinstance(value, datetime):
        return "'" + value.strftime("%Y-%m-%d %H:%M:%S") + "'"
    if isinstance(value, int):
        return str(value)
    return f"CONVERT(X'{value.encode().hex()}' USING utf8mb4)"


def _sqlite_value(value):
    if isinstance(value, uuid.UUID):
        return str(value).upper()
    if isinstance(value, datetime):
        return value.timestamp()
    return value


def _write_fixtures(rows, sqlite_path):
    driver = "sqlite" if sqlite_path is not None else os.environ["DATABASE_DRIVER"]
    if driver == "sqlite":
        path = Path(sqlite_path or os.environ["DB_NAME"]).resolve().as_uri()
        with closing(sqlite3.connect(path + "?mode=rw", uri=True, timeout=10)) as db, db:
            for sql, values in rows:
                db.execute(sql, tuple(_sqlite_value(value) for value in values))
        return
    if driver != "mariadb":
        raise ValueError(f"Unsupported E2E database driver: {driver}")
    statements = [sql.replace("?", "{}").format(*map(_mariadb_literal, values)) for sql, values in rows]
    command = ["docker", "exec", "-i", os.environ["E2E_MARIADB_CONTAINER"], "mariadb", "-uroot",
               "-p" + os.environ["DB_PASSWORD"], os.environ["DB_NAME"]]
    result = subprocess.run(command, input=";\n".join(["START TRANSACTION", *statements, "COMMIT;"]),
                            capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(f"Writing MariaDB E2E fixtures failed (exit {result.returncode}): {result.stderr.strip()}")


def _session_values(user, token, now, lifetime_seconds):
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    return uuid.uuid4(), user, token_hash, now + timedelta(seconds=lifetime_seconds), now


def seed_account(name, *, admin=False, lifetime_seconds=86400, sqlite_path=None):
    """Create a test user and its session in one transaction. Return (user ID, session token)."""
    user, token = uuid.uuid4(), secrets.token_hex(24)
    now = datetime.now(timezone.utc)
    _write_fixtures([
        (_USER_INSERT, (user, name, int(admin), now)),
        (_SESSION_INSERT, _session_values(user, token, now, lifetime_seconds)),
    ], sqlite_path)
    return str(user).upper(), token


def seed_session(user, *, lifetime_seconds):
    token = secrets.token_hex(24)
    now = datetime.now(timezone.utc)
    _write_fixtures([(_SESSION_INSERT, _session_values(uuid.UUID(user), token, now, lifetime_seconds))], None)
    return token


def main():
    parser = argparse.ArgumentParser(description="Create an account in the disposable E2E database.")
    parser.add_argument("name")
    parser.add_argument("--admin", action="store_true")
    parser.add_argument("--with-user-id", action="store_true")
    args = parser.parse_args()
    user, token = seed_account(args.name, admin=args.admin)
    print(f"{token} {user.lower()}" if args.with_user_id else token)


if __name__ == "__main__":
    main()
