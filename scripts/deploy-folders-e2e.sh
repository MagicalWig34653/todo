#!/usr/bin/env bash
# Browser -> Todolino -> SFTP server and GitHub stand-in: the comparison by folders (card 95F4A4B2). Invented data only.
# SFTP: set E2E_SFTP_HOST/E2E_SFTP_PORT (user deploy, password local-e2e-password, writable folder site) or a disposable
# container is started. Needs a built App, rclone, ssh-keyscan and Playwright's Chromium. Pictures: E2E_FOLDERS_SHOTS=<dir>.
set -euo pipefail
cd "$(dirname "$0")/.."
scratch="$(mktemp -d)"
backend_port="${BACKEND_PORT:-29448}"
github_port="${E2E_GITHUB_PORT:-29449}"
native="${E2E_NATIVE:-.build/debug/App}"
backend_pid=
github_pid=
owned_sftp=
cleanup() {
  if [ -n "$backend_pid" ]; then kill "$backend_pid" 2>/dev/null || true; wait "$backend_pid" 2>/dev/null || true; fi
  if [ -n "$github_pid" ]; then kill "$github_pid" 2>/dev/null || true; wait "$github_pid" 2>/dev/null || true; fi
  if [ -n "$owned_sftp" ]; then docker rm -fv "$owned_sftp" >/dev/null 2>&1 || true; fi
  rm -rf "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
[ -x "$native" ] || { echo "Build App first (swift build) or set E2E_NATIVE." >&2; exit 1; }
command -v rclone >/dev/null || { echo "rclone is required." >&2; exit 1; }
for own_port in "$backend_port" "$github_port"; do
  if curl -s --max-time 1 -o /dev/null "http://localhost:$own_port/"; then echo "Port $own_port is in use." >&2; exit 1; fi
done
sftp_host="${E2E_SFTP_HOST:-127.0.0.1}"
sftp_port="${E2E_SFTP_PORT:-}"
if [ -z "$sftp_port" ]; then
  # Apple Silicon with Colima: use E2E_SFTP_IMAGE=atmoz/sftp:latest (the alpine sshd dies under Rosetta).
  owned_sftp="$(docker run --platform linux/amd64 -d -p '127.0.0.1::22' "${E2E_SFTP_IMAGE:-atmoz/sftp:alpine}" deploy:local-e2e-password:1001:100:site)"
  sftp_port="$(docker port "$owned_sftp" 22/tcp | cut -d: -f2)"
fi
export RCLONE_CONFIG_E2E_TYPE=sftp RCLONE_CONFIG_E2E_HOST="$sftp_host" RCLONE_CONFIG_E2E_PORT="$sftp_port" RCLONE_CONFIG_E2E_USER=deploy
RCLONE_CONFIG_E2E_PASS="$(rclone obscure local-e2e-password)"; export RCLONE_CONFIG_E2E_PASS
for _ in $(seq 1 60); do rclone lsf --retries 1 --contimeout 2s e2e:site >/dev/null 2>&1 && break; sleep 1; done
rclone lsf e2e:site >/dev/null

# The server: an old site nobody has locally, older copies of repository files, one file changed after the commit (conflict).
server="$scratch/server"
put() { mkdir -p "$server/$(dirname "$1")"; printf '%s\n' "$2" > "$server/$1"; TZ=UTC touch -t "$3" "$server/$1"; }
for number in 1 2 3 4 5 6 7 8; do put "alte-seite/bilder/foto-$number.jpg" "Foto $number" 202403141200; done
put alte-seite/js/jquery.js "// alte Bibliothek" 202403141200
put alte-seite/js/slider.js "// alter Bildwechsler" 202403141200
put alte-seite/index.html "<h1>Alte Seite</h1>" 202403141200
put alte-seite/style.css "body { color: gray; }" 202403141200
put alte-seite/zugang.env "BEISPIEL=erfunden" 202403141200
put bilder/kopf-alt.jpg "altes Kopfbild" 202403141200
put css/farben.css ":root { --farbe: blau; }" 202611011200
put css/styles.css "body { color: black; } /* auf dem Server geaendert */" 202612101200
put index.html "<h1>Willkommen</h1>" 202611011200
# Folders a slider cannot fully decide: only server files beside a local one, and a lone conflict.
put logos/logo.svg "Logo" 202611011200
put logos/alt-1.png "altes Logo 1" 202403141200
put logos/alt-2.png "altes Logo 2" 202403141200
put js/menue.js "// Menue, auf dem Server geaendert" 202612101200
rclone copy "$server" e2e:site

openssl genrsa -out "$scratch/app.pem" 2048 2>/dev/null
openssl rsa -in "$scratch/app.pem" -pubout -out "$scratch/app.pub" 2>/dev/null
client_secret="cs-E2E-$(openssl rand -hex 16)"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/db.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$backend_port"
export BOOTSTRAP_TOKEN=dev-bootstrap-only DEPLOY_ALLOW_PRIVATE_HOSTS=1
# The built PWA, served by the App as in production. The Vite dev server delivers hundreds of single modules per page load; on a
# CI runner a reload once never finished (60 s, main run of 29.12.2026): the old page was gone, the new one never ran.
(cd web && npm run build >"$scratch/web-build.log" 2>&1) || { tail -40 "$scratch/web-build.log" >&2; exit 1; }
export WEB_ROOT="$PWD/web/build"
SETTINGS_ENCRYPTION_KEY="$(openssl rand -base64 32)"; export SETTINGS_ENCRYPTION_KEY
export GITHUB_APP_ID=424242 GITHUB_APP_PRIVATE_KEY_FILE="$scratch/app.pem" GITHUB_APP_SLUG=todolino-e2e
export GITHUB_APP_CLIENT_ID=Iv23liE2ECLIENT GITHUB_APP_CLIENT_SECRET="$client_secret"
export GITHUB_API_URL="http://127.0.0.1:$github_port" GITHUB_WEB_URL="http://127.0.0.1:$github_port"
python3 - "$scratch" <<'PY'
import json
import os
from pathlib import Path
import subprocess
import sys

scratch = Path(sys.argv[1])
bare, tree = scratch / "site.git", scratch / "site"
subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(bare)], check=True)
subprocess.run(["git", "init", "-q", "-b", "main", str(tree)], check=True)
when = dict(os.environ, GIT_AUTHOR_DATE="2026-12-01T12:00:00Z", GIT_COMMITTER_DATE="2026-12-01T12:00:00Z")

def git(*args):
    subprocess.run(["git", "-C", str(tree), "-c", "user.name=E2E", "-c", "user.email=e2e@example.invalid", *args], check=True, env=when)

files = {
    "index.html": "<h1>Willkommen auf der neuen Seite</h1>\n",
    "bilder/kopf.webp": "neues Kopfbild\n",
    "bilder/team.webp": "neues Teambild\n",
    "css/farben.css": ":root { --farbe: gruen; }\n",
    "css/styles.css": "body { color: navy; }\n",
    "aktion/banner.webp": "neues Banner\n",
    "aktion/flyer.webp": "neuer Flyer\n",
    "js/menue.js": "// Menue\n",
    "logos/logo.svg": "Logo\n",
}
for name, text in files.items():
    path = tree / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
git("add", ".")
git("commit", "-qm", "Neue Startseite")
git("push", "-q", str(bare), "main")
config = {
    "appID": "424242", "slug": "todolino-e2e", "clientID": "Iv23liE2ECLIENT",
    "clientSecret": os.environ["GITHUB_APP_CLIENT_SECRET"], "githubURL": os.environ["GITHUB_API_URL"],
    "publicKey": str(scratch / "app.pub"), "callback": os.environ["RP_ORIGIN"] + "/github/callback",
    "users": {"alice": 1001},
    "installations": {"111": {"account": "alice", "accountID": 1001, "type": "User", "repositories": ["alice/site"]}},
    "repositories": {"alice/site": {"id": 5001, "private": True, "bare": str(bare), "permissions": {"alice": "admin"}}},
}
(scratch / "github.json").write_text(json.dumps(config))
PY
python3 scripts/fake-github-hub.py "$github_port" "$scratch/github.json" "$scratch/github-journal.jsonl" >"$scratch/github.log" 2>&1 &
github_pid=$!
"$native" migrate --yes >"$scratch/migrate.log" 2>&1
"$native" serve --hostname 127.0.0.1 --port "$backend_port" >"$scratch/backend.log" 2>&1 &
backend_pid=$!
for _ in $(seq 1 30); do curl -fs "http://127.0.0.1:$backend_port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
curl -fs "http://127.0.0.1:$backend_port/health/ready" >/dev/null
status=0
(cd web && E2E_BASE_URL="http://localhost:$backend_port" E2E_FOLDERS_SFTP_HOST="$sftp_host" E2E_FOLDERS_SFTP_PORT="$sftp_port" \
  E2E_FOLDERS_HEALTH_URL="http://127.0.0.1:$backend_port/health/ready" npx playwright test e2e/deploy-folders.spec.ts --project=chromium --reporter=line --trace=retain-on-failure) || status=$?
[ "$status" = 0 ] || tail -40 "$scratch/backend.log"
exit "$status"
