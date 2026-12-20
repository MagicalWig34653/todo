#!/usr/bin/env bash
# Browser -> Todolino -> disposable GitHub repository, SFTP container and PHP server sharing that container's site.
set -euo pipefail
cd "$(dirname "$0")/.."
scratch="$(mktemp -d)"
prefix="todo-variant-a-$(basename "$scratch" | tr '[:upper:].' '[:lower:]-')"
volume="$prefix-site"
sftp="$prefix-sftp"
http="$prefix-http"
port="${E2E_PORT:-25438}"
backend_port="${BACKEND_PORT:-29438}"
github_port="${E2E_GITHUB_PORT:-29439}"
native="${E2E_NATIVE:-.build/debug/App}"
image="${E2E_IMAGE:-}"
# Apple Silicon with Colima: the sshd of atmoz/sftp:alpine dies under Rosetta (seccomp); use E2E_SFTP_IMAGE=atmoz/sftp:latest.
sftp_image="${E2E_SFTP_IMAGE:-atmoz/sftp:alpine}"
if [ -n "$image" ]; then port="$backend_port"; fi
backend_pid=
github_pid=
owned_volume=
owned_sftp=
owned_http=
owned_backend=
cleanup() {
  if [ -n "$backend_pid" ]; then kill "$backend_pid" 2>/dev/null || true; wait "$backend_pid" 2>/dev/null || true; fi
  if [ -n "$github_pid" ]; then kill "$github_pid" 2>/dev/null || true; wait "$github_pid" 2>/dev/null || true; fi
  if [ -n "$owned_backend" ]; then docker rm -fv "$owned_backend" >/dev/null 2>&1 || true; fi
  if [ -n "$owned_http" ]; then docker rm -fv "$owned_http" >/dev/null 2>&1 || true; fi
  if [ -n "$owned_sftp" ]; then docker rm -fv "$owned_sftp" >/dev/null 2>&1 || true; fi
  if [ -n "$owned_volume" ]; then docker volume rm "$owned_volume" >/dev/null 2>&1 || true; fi
  rm -rf "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
[ -n "$image" ] || [ -x "$native" ] || { echo "Build App first (swift build) or set E2E_NATIVE." >&2; exit 1; }
for own_port in "$port" "$backend_port" "$github_port"; do
  if curl -s --max-time 1 -o /dev/null "http://localhost:$own_port/"; then
    echo "Port $own_port is in use." >&2
    exit 1
  fi
done
owned_volume="$(docker volume create "$volume")"
owned_sftp="$(docker run --platform linux/amd64 -d --name "$sftp" -p '127.0.0.1::22' -v "$volume:/home/deploy/site" \
  "$sftp_image" 'deploy:local-e2e-password:1001::site')"
sftp_port="$(docker port "$sftp" 22/tcp | cut -d: -f2)"
for _ in $(seq 1 30); do
  ssh-keyscan -T 2 -p "$sftp_port" 127.0.0.1 >/dev/null 2>&1 && break
  sleep 1
done
docker exec "$sftp" sh -ec '
  site=/home/deploy/site
  printf "<?php echo \"before\";" > "$site/index.php"
  mkdir -p "$site/api" "$site/dialog"
  printf "<?php echo \"before\";" > "$site/api/status.php"
  printf "<?php echo \"before\";" > "$site/dialog/index.php"
  printf "body { color: red; }\n\nmain { padding: 1px; }\n\nfooter { color: red; }\n" > "$site/style.css"
  mkdir -p "$site/formular/bewerbung-form"
  printf "<?php echo \"before\";" > "$site/formular/bewerbung-form/dialog.php"
  touch -t 202001020304 "$site/formular/bewerbung-form/dialog.php"
  touch -t 202001020304 "$site/index.php" "$site/api/status.php" "$site/dialog/index.php" "$site/style.css"
  chown -R 1001 "$site"
'
owned_http="$(docker run -d --name "$http" -p '127.0.0.1::8080' -v "$volume:/site:ro" \
  php:8-cli-alpine php -S 0.0.0.0:8080 -t /site)"
http_port="$(docker port "$http" 8080/tcp | cut -d: -f2)"
site="http://127.0.0.1:$http_port/index.php"
for _ in $(seq 1 30); do curl -fs "$site" >"$scratch/site-response" && break; sleep 1; done
[ "$(cat "$scratch/site-response")" = before ]
openssl genrsa -out "$scratch/app.pem" 2048 2>/dev/null
openssl rsa -in "$scratch/app.pem" -pubout -out "$scratch/app.pub" 2>/dev/null
client_secret="cs-E2E-$(openssl rand -hex 16)"
export DATABASE_DRIVER=sqlite DB_NAME="$scratch/db.sqlite" RP_ID=localhost RP_ORIGIN="http://localhost:$port"
export BOOTSTRAP_TOKEN=dev-bootstrap-only DEPLOY_ALLOW_PRIVATE_HOSTS=1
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

def git(*args):
    subprocess.run(["git", "-C", str(tree), "-c", "user.name=E2E",
                    "-c", "user.email=e2e@example.invalid", *args], check=True)

for folder in ("z", "api", "dialog", "docs"):
    (tree / folder).mkdir()
(tree / "z/output.php").write_text("<?php function output() { return 'ready'; }\n")
(tree / "z/feature.php").write_text("<?php include_once __DIR__ . '/output.php';\nfunction feature() { return output(); }\n")
(tree / "index.php").write_text("<?php require_once __DIR__ . '/z/feature.php';\necho feature();\n")
(tree / "api/status.php").write_text("<?php include dirname(__DIR__) . '/z/output.php';\necho output();\n")
(tree / "dialog/index.php").write_text("<?php include_once dirname(__DIR__) . '/z/feature.php';\necho feature();\n")
(tree / "docs/example.txt").write_text("This file is excluded by the default deploy rules.\n")
git("add", "index.php", "z", "api", "dialog", "docs")
git("commit", "-qm", "Require the new feature")
git("push", "-q", str(bare), "main")
git("switch", "-qc", "broken")
(tree / "index.php").write_text("<?php require_once __DIR__ . '/z/feature.php';\nif (!file_exists(__DIR__ . '/.ok')) http_response_code(500);\n")
git("add", "index.php")
git("commit", "-qm", "Kontaktseite aktualisieren", "-m", "This body is not part of the title.")
git("push", "-q", str(bare), "broken")
git("switch", "-qc", "partial", "main")
(tree / "style.css").write_text("body { color: green; }\n\nmain { padding: 1px; }\n\nfooter { color: green; }\n")
git("add", "style.css")
git("commit", "-qm", "Two independent CSS changes")
git("push", "-q", str(bare), "partial")
# Card 3B419B1C: a form that reads a local override only where there is one. Its own root commit, so the branch holds nothing else.
git("switch", "-q", "--orphan", "formular")
(tree / "bewerbung-form").mkdir()
(tree / "bewerbung-form/dialog.php").write_text(
    "<?php\n$quelle = 'API';\nif (is_file(__DIR__ . '/jobs-quelle.local.php')) {\n"
    "    $quelle = (string)(include __DIR__ . '/jobs-quelle.local.php');\n}\n"
    "@include __DIR__ . '/hinweis.php';\necho \"Formular mit $quelle\";\n")
git("add", "bewerbung-form")
git("commit", "-qm", "Bewerbungsformular liest die Stellen aus der API")
git("push", "-q", str(bare), "formular")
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
if [ -n "$image" ]; then
  # GitHub's Linux runner uses host networking so the three fixture services stay on loopback.
  app_args=(--network host --user "$(id -u):$(id -g)" --mount "type=bind,src=$scratch,dst=/fixture"
    --env DATABASE_DRIVER --env DB_NAME=/fixture/db.sqlite --env RP_ID --env RP_ORIGIN --env BOOTSTRAP_TOKEN
    --env DEPLOY_ALLOW_PRIVATE_HOSTS --env SETTINGS_ENCRYPTION_KEY --env GITHUB_APP_ID --env GITHUB_APP_SLUG
    --env GITHUB_APP_PRIVATE_KEY_FILE=/fixture/app.pem --env GITHUB_APP_CLIENT_ID --env GITHUB_APP_CLIENT_SECRET
    --env GITHUB_API_URL --env GITHUB_WEB_URL)
  docker run --rm "${app_args[@]}" "$image" migrate --yes >"$scratch/migrate.log" 2>&1
  owned_backend="$(docker run -d --name "$prefix-backend" "${app_args[@]}" "$image" serve --hostname 127.0.0.1 --port "$backend_port")"
  export E2E_BASE_URL="http://localhost:$backend_port"
else
  "$native" migrate --yes >"$scratch/migrate.log" 2>&1
  "$native" serve --hostname 127.0.0.1 --port "$backend_port" >"$scratch/backend.log" 2>&1 &
  backend_pid=$!
fi
for _ in $(seq 1 30); do curl -fs "http://127.0.0.1:$backend_port/health/ready" >/dev/null 2>&1 && break; sleep 1; done
curl -fs "http://127.0.0.1:$backend_port/health/ready" >/dev/null
(cd web && E2E_PORT="$port" BACKEND_URL="http://127.0.0.1:$backend_port" E2E_VARIANT_SITE="$site" \
  E2E_VARIANT_SFTP_PORT="$sftp_port" E2E_VARIANT_SFTP_CONTAINER="$sftp" E2E_VARIANT_BARE="$scratch/site.git" npx playwright test e2e/deploy-variant-a.spec.ts --project=chromium --reporter=line)
