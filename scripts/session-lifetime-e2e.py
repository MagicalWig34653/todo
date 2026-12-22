#!/usr/bin/env python3
"""End-to-end check that sign-ins no longer end by themselves (card FFF3C6AB, ADR 0040) against a running backend.

Real HTTP, a real OAuth sign-in for /mcp, SQLite or MariaDB (accounts and "time passed" are written with SQL).
Usage: session-lifetime-e2e.py BASE_URL sqlite|mariadb BACKEND_LOG   (environment as set by session-lifetime-e2e.sh)
"""
import concurrent.futures, email.utils, hashlib, json, os, subprocess, sys
from datetime import datetime, timedelta, timezone

from e2e_lib import Checks, HTTP, oauth_sign_in, rpc as mcp_rpc, seed_account, seed_session

base, db, backend_log = sys.argv[1:4]
raw_tokens = []
DAY = 86_400


check = Checks(400)


def sql(statement):
    if db == "sqlite":
        cmd = ["sqlite3", "-cmd", ".timeout 5000", os.environ["DB_NAME"], statement]
    else:
        cmd = ["docker", "exec", os.environ["E2E_MARIADB_CONTAINER"], "mariadb", "-uroot", "-p" + os.environ["DB_PASSWORD"], "-N", "-B",
               os.environ["DB_NAME"], "-e", statement]
    done = subprocess.run(cmd, capture_output=True, text=True)
    if done.returncode: raise SystemExit(f"sql failed ({done.returncode}): {done.stderr.strip()}")
    return done.stdout.strip()


def digest(raw): return hashlib.sha256(raw.encode()).hexdigest()
def db_uuid(u): return f"'{u.upper()}'" if db == "sqlite" else f"UNHEX('{u.replace('-', '')}')"
def db_time(t): return str(t.timestamp()) if db == "sqlite" else f"'{t.strftime('%Y-%m-%d %H:%M:%S')}'"
def now(): return datetime.now(timezone.utc)


def left(table, column, raw):
    """Seconds until the stored expiry of a session or token."""
    expr = "expires_at" if db == "sqlite" else "UNIX_TIMESTAMP(CONVERT_TZ(expires_at, '+00:00', @@session.time_zone))"
    return float(sql(f"SELECT {expr} FROM {table} WHERE {column} = '{digest(raw)}';")) - now().timestamp()


http_client = HTTP(base, timeout=60)
http = http_client.json


def session(user, lifetime):
    raw = seed_session(user, lifetime_seconds=lifetime)
    raw_tokens.append(raw)
    return raw


user, person = seed_account("Session E2E", lifetime_seconds=40 * DAY)
raw_tokens.append(person)
st, p = http("POST", "/v1/projects", {"name": "Sessions E2E"}, person); project = p["id"]
resource = http("GET", "/.well-known/oauth-protected-resource/mcp")[1]["resource"]


def sign_in(name):
    client_id, tokens = oauth_sign_in(http_client, person, [project], "projects:read tasks:read", name)
    raw_tokens.extend([tokens["access_token"], tokens["refresh_token"]])
    return client_id, tokens["access_token"], tokens["refresh_token"]


def refresh(client, raw):
    st, b = http("POST", "/oauth/token", {"grant_type": "refresh_token", "client_id": client, "resource": resource, "refresh_token": raw})
    if st == 200: raw_tokens.extend([b["access_token"], b["refresh_token"]])
    return st, b


def mcp_ok(access):
    st, b = mcp_rpc(http_client, access, "tools/call", {"name": "list_projects", "arguments": {}})
    return st == 200 and not b["result"].get("isError", False) and "Sessions E2E" in b["result"]["content"][0]["text"]


def age_use(raw, seconds):
    sql(f"UPDATE oauth_secrets SET consumed_at = {db_time(now() - timedelta(seconds=seconds))} WHERE hash = '{digest(raw)}';")


def grant_row(client):
    return sql("SELECT revoked, COALESCE(revoked_reason, '-') FROM oauth_grants WHERE client_id = " + db_uuid(client) + ";").replace("|", " ").split()


# The proven expiry (client logs, 26.11. evening): a rotation happens, its result is never stored, and minutes later the
# parallel sessions that share the store all send the previous token.
client, access, stored = sign_in("Claude Code (E2E)")
st, lost = refresh(client, stored)
check("rotation whose answer gets lost", st == 200, lost)
check("refresh token lasts 90 days", abs(left("oauth_secrets", "hash", lost["refresh_token"]) - 90 * DAY) < 600)
age_use(stored, 1089)
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    answers = list(pool.map(lambda _: refresh(client, stored), range(8)))
check("8 parallel sessions with the stored token 18 min later all get tokens", [a[0] for a in answers] == [200] * 8, answers)
check("connection not revoked", grant_row(client) == ["0", "-"], grant_row(client))
check("MCP works with one of the new access tokens", mcp_ok(answers[3][1].get("access_token", "")))
age_use(stored, 10 * DAY)
st, late = refresh(client, stored)
check("still accepted ten days later while no result was ever used", st == 200, late)

# Theft detection stays: once the chain moved on, the old token ends the connection.
st, moved = refresh(client, late.get("refresh_token", ""))
check("the client goes on with a new token", st == 200, moved)
st, b = refresh(client, stored)
check("the old token after that is invalid_grant", st == 400 and b.get("error") == "invalid_grant", (st, b))
check("and revokes the connection as replay", grant_row(client) == ["1", "replay"], grant_row(client))
check("MCP is closed at once", not mcp_ok(moved.get("access_token", "")))

# Ending a connection by hand stays immediate.
client, access, stored = sign_in("Claude Code (E2E, by hand)")
check("second connection works", mcp_ok(access))
st, grants = http("GET", "/oauth/grants", token=person)
listed = grants if isinstance(grants, list) else grants.get("grants", grants.get("items", []))
mine = [g for g in listed if "by hand" in json.dumps(g)]
st, b = http("DELETE", f"/oauth/grants/{mine[0]['id']}", token=person) if mine else (0, grants)
check("person ends the connection", st in (200, 204), (st, b))
check("MCP closed after that", not mcp_ok(access))
st, b = refresh(client, stored)
check("refresh closed after that", st == 400, (st, b))

# PWA and app sessions: use moves the end; the cookie follows; signing out and ending by hand stay immediate.
browser = session(user, 3 * DAY)
st, _, got = http("GET", "/v1/me/sessions", headers={"Cookie": f"todo_session={browser}"}, with_headers=True)
cookie = next((c for c in got.get_all("Set-Cookie") or [] if browser in c), "")
check("a used browser session is renewed to 90 days", st == 200 and abs(left("sessions", "token_hash", browser) - 90 * DAY) < 600, (st, cookie))
expires = next((x.split("=", 1)[1] for x in cookie.split("; ") if x.lower().startswith("expires=")), None)
check("and the cookie follows with the same flags", expires is not None
      and abs((email.utils.parsedate_to_datetime(expires) - now()).total_seconds() - 90 * DAY) < 600
      and "HttpOnly" in cookie and "SameSite=Strict" in cookie, cookie.replace(browser, "…"))
st, _, got = http("GET", "/v1/me/sessions", headers={"Cookie": f"todo_session={browser}"}, with_headers=True)
check("no second renewal on the same day", st == 200 and not got.get_all("Set-Cookie"), st)
app = session(user, 10 * DAY)
st, _ = http("GET", "/v1/me/sessions", token=app)
check("an app (bearer) session is renewed too", st == 200 and abs(left("sessions", "token_hash", app) - 90 * DAY) < 600, st)
ended = session(user, -60)
st, _ = http("GET", "/v1/me/sessions", token=ended)
check("an ended session stays ended", st == 401, st)
st, _ = http("POST", "/v1/me/sessions/revoke-others", {}, app)
check("end all other sessions", st == 204, st)
st, _ = http("GET", "/v1/me/sessions", headers={"Cookie": f"todo_session={browser}"})
check("the ended browser session is closed at once", st == 401, st)

text = open(backend_log, errors="replace").read()
check("log names the replay reason", "oauth.replay_revoked" in text and "successor_used" in text)
check("log counts repeats", "oauth.refresh_repeated" in text)
check("no token value in the backend log", not any(t in text for t in raw_tokens))
print(f"session lifetime e2e ({db}): {len(check.failures)} failure(s)")
sys.exit(1 if check.failures else 0)
