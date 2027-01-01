#!/bin/sh
# Browser E2E for deploy targets in the PWA, phase 1b (card 354ADE12): native backend with an empty SQLite database and
# DEPLOY_ALLOW_PRIVATE_HOSTS=1, real SFTP/FTPS servers in containers (scripts/test-deploy-servers.sh), scripts/fake-github-hub.py as
# GitHub over a real bare repository (E2E_GITHUB_PORT, default 28984), Vite dev server, Playwright Chromium with
# web/e2e/deploy-targets.spec.ts (all tests, including those against the real SFTP server). E2E_SPEC picks another spec, for
# example e2e/waiting-deploys.spec.ts (card 6F74579B).
# Usage: scripts/deploy-pwa-e2e.sh [scratch-dir]
#   E2E_NATIVE  App binary (default .build/debug/App)    E2E_PORT  PWA port (default 25183)    BACKEND_PORT (default 28983)
#   E2E_SHOTS   folder for the light/dark screenshots (optional)
set -eu
cd "$(dirname "$0")/.."
# First call: start the servers, then run this script again inside that environment.
if [ -z "${TODO_TEST_DEPLOY_DIR:-}" ]; then exec scripts/test-deploy-servers.sh --exec scripts/deploy-pwa-e2e.sh "$@"; fi
scratch="${1:-${TMPDIR:-/tmp}/deploy-pwa-e2e}"
native="${E2E_NATIVE:-.build/debug/App}"
port="${E2E_PORT:-25183}"
backend_port="${BACKEND_PORT:-28983}"
github_port="${E2E_GITHUB_PORT:-28984}"
# Both specs create the first account, so each needs its own database: one run of this script per spec.
specs="${E2E_SPEC:-e2e/deploy-targets.spec.ts}"
export RP_ID=localhost RP_ORIGIN="http://localhost:$port" BOOTSTRAP_TOKEN=dev-bootstrap-only DEPLOY_ALLOW_PRIVATE_HOSTS=1
SETTINGS_ENCRYPTION_KEY="$(openssl rand -base64 32)"; export SETTINGS_ENCRYPTION_KEY
cleanup() {
  [ -n "${backend_pid:-}" ] && kill "$backend_pid" 2>/dev/null || true
  [ -n "${github_pid:-}" ] && kill "$github_pid" 2>/dev/null || true
  rm -rf "$scratch"
}
trap cleanup EXIT
rm -rf "$scratch"; mkdir -p "$scratch"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/e2e.sqlite"

# The repository on "GitHub", like a checkout of the site on the SFTP server: same, changed (CRLF on the server only), new, files the
# default rules exclude, and many small files (a big folder in the tree). Branch feature/neu holds one file more.
openssl genrsa -out "$scratch/app.pem" 2048 2>/dev/null
openssl rsa -in "$scratch/app.pem" -pubout -out "$scratch/app.pub" 2>/dev/null
client_secret="cs-E2E-$(openssl rand -hex 16)"
python3 - "$scratch" "http://localhost:$port" "http://127.0.0.1:$github_port" "$client_secret" <<'EOF'
import json, os, subprocess, sys
scratch, origin, github, secret = sys.argv[1:5]
bare, work = os.path.join(scratch, "site.git"), os.path.join(scratch, "site")
files = {"index.php": "hi\n", "css/app.css": "a{}\nb{}\n", "about.php": "neu\n", "kontakt.php": "<?php echo 1;\n",
         ".env": "SECRET=1\n", "node_modules/x/index.js": "x\n",
         # Invented PhpStorm settings (card 2A06456E); .idea/** is a default exclude, so the compare does not see it.
         ".idea/deployment.xml": '<?xml version="1.0" encoding="UTF-8"?>\n<project version="4">\n  <component name="PublishConfigData" serverName="E2E Test">\n'
             '    <serverData>\n      <paths name="E2E Test">\n        <serverdata>\n          <mappings>\n'
             '            <mapping deploy="/site" local="$PROJECT_DIR$" web="/" />\n          </mappings>\n          <excludedPaths>\n'
             '            <excludedPath local="true" path="$PROJECT_DIR$/vendor" />\n            <excludedPath local="true" path="$PROJECT_DIR$/kontakt.php" />\n'
             '          </excludedPaths>\n        </serverdata>\n      </paths>\n    </serverData>\n  </component>\n</project>\n'}
files.update({f"vendor/pkg-{i // 100}/src/File{i}.php": f"<?php // {i}\n" for i in range(3000)})
def git(*args): subprocess.run(["git", "-C", work, "-c", "user.name=E2E", "-c", "user.email=e2e@example.invalid", "-c", "core.autocrlf=false", *args], check=True)
def write(name, text):
    path = os.path.join(work, name); os.makedirs(os.path.dirname(path), exist_ok=True); open(path, "w", newline="").write(text)
subprocess.run(["git", "init", "-q", "--bare", "-b", "main", bare], check=True)
subprocess.run(["git", "init", "-q", "-b", "main", work], check=True)
for name, text in files.items(): write(name, text)
git("add", "-Af"); git("commit", "-q", "-m", "seed"); git("push", "-q", bare, "main")
git("switch", "-q", "-c", "feature/neu"); write("aktion.php", "<?php echo 2;\n"); git("add", "-A"); git("commit", "-q", "-m", "aktion"); git("push", "-q", bare, "feature/neu")
json.dump({"appID": "424242", "slug": "todolino-e2e", "clientID": "Iv23liE2ECLIENT", "clientSecret": secret, "githubURL": github,
           "publicKey": os.path.join(scratch, "app.pub"), "callback": origin + "/github/callback", "users": {"alice": 1001},
           "installations": {"111": {"account": "alice", "accountID": 1001, "type": "User", "repositories": ["alice/site"]}},
           "repositories": {"alice/site": {"id": 5001, "private": True, "bare": bare, "permissions": {"alice": "admin"}}}},
          open(os.path.join(scratch, "config.json"), "w"))
EOF
python3 scripts/fake-github-hub.py "$github_port" "$scratch/config.json" "$scratch/github-journal.jsonl" >>"$scratch/github.log" 2>&1 & github_pid=$!
export GITHUB_APP_ID=424242 GITHUB_APP_PRIVATE_KEY_FILE="$scratch/app.pem" GITHUB_APP_SLUG=todolino-e2e
export GITHUB_APP_CLIENT_ID=Iv23liE2ECLIENT GITHUB_APP_CLIENT_SECRET="$client_secret"
export GITHUB_API_URL="http://127.0.0.1:$github_port" GITHUB_WEB_URL="http://127.0.0.1:$github_port"

"$native" migrate --yes >/dev/null
"$native" serve --hostname 127.0.0.1 --port "$backend_port" >>"$scratch/backend.log" 2>&1 & backend_pid=$!
ready=0
for _ in $(seq 1 40); do curl -fs "http://127.0.0.1:$backend_port/health/ready" >/dev/null 2>&1 && { ready=1; break; }; sleep 1; done
[ "$ready" = 1 ] || { echo "FAIL backend not ready"; cat "$scratch/backend.log"; exit 1; }

status=0
(cd web && E2E_PORT="$port" BACKEND_URL="http://127.0.0.1:$backend_port" E2E_DEPLOY_SFTP_PORT="$TODO_TEST_DEPLOY_SFTP_PORT" \
  E2E_DEPLOY_FTPS_PORT="$TODO_TEST_DEPLOY_FTP_PORT" E2E_DEPLOY_FTP_ONE_PORT="$TODO_TEST_DEPLOY_FTP_ONE_PORT" \
  E2E_DEPLOY_FTPS_CERT="$TODO_TEST_DEPLOY_DIR/ftp-cert.pem" \
  E2E_GITHUB_URL="http://127.0.0.1:$github_port" E2E_GITHUB_BARE="$scratch/site.git" \
  npx playwright test $specs --project=chromium --reporter=line) || status=$?
# No secret may reach the backend log (the spec types these passwords).
if grep -q -e 'geheim-Pass-771' -e 'alt-Pass-552' -e 'sftp-Geheim-41d9' -e 'ftp-Geheim-83c2' -e "$client_secret" -e 'ghs_E2E' -e 'ghu_E2E' -e 'PRIVATE KEY' "$scratch/backend.log"; then echo "FAIL secret in backend log"; status=1; else echo "ok   no secret in backend log"; fi
exit "$status"
