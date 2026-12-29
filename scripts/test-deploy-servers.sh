#!/bin/bash
# Deploy targets against real servers (card 354ADE12, ADR 0039): starts atmoz/sftp and the own pure-ftpd test image on own ports,
# fills both with the same small site, then runs the Swift deploy tests with TODO_TEST_DEPLOY_SERVERS=1. Containers are removed
# afterwards (KEEP=1 keeps them). Needs docker, rclone and ssh-keyscan (OpenSSH) on the machine running the tests.
#
#   scripts/test-deploy-servers.sh                  # swift test --filter Deploy
#   scripts/test-deploy-servers.sh --filter X       # other swift test arguments
#   scripts/test-deploy-servers.sh --exec CMD ...   # any command with the servers running (scripts/deploy-e2e.sh)
set -euo pipefail
cd "$(dirname "$0")/.."
SFTP_PORT="${TODO_TEST_DEPLOY_SFTP_PORT:-24822}"
FTP_PORT="${TODO_TEST_DEPLOY_FTP_PORT:-24821}"
PASV="${TODO_TEST_DEPLOY_PASV:-30000}"
SFTP=todo-deploy-test-sftp
FTP=todo-deploy-test-ftp
# A second FTP server that takes a single connection (card CD765F30).
FTP_ONE=todo-deploy-test-ftp-one
FTP_ONE_PORT="${TODO_TEST_DEPLOY_FTP_ONE_PORT:-24823}"
DIR="$(mktemp -d "${TMPDIR:-/tmp}/todo-deploy-test.XXXXXX")"
SWIFT="${SWIFT:-swift}"  # may be a command with arguments, e.g. "sparsam swift"

sftp_id=
ftp_id=
one_id=
cleanup() {
  if [ "${KEEP:-0}" != 1 ]; then
    if [ -n "$sftp_id" ]; then docker rm -fv "$sftp_id" >/dev/null 2>&1 || true; fi
    if [ -n "$ftp_id" ]; then docker rm -fv "$ftp_id" >/dev/null 2>&1 || true; fi
    if [ -n "$one_id" ]; then docker rm -fv "$one_id" >/dev/null 2>&1 || true; fi
  fi
  rm -rf "$DIR"
}
trap cleanup EXIT

command -v rclone >/dev/null || { echo "rclone fehlt (brew install rclone / apt-get install rclone)" >&2; exit 2; }
command -v ssh-keyscan >/dev/null || { echo "ssh-keyscan fehlt (openssh-client)" >&2; exit 2; }
# The data connection of plain FTP must not follow the address the server names (SSRF past the address check, ADR 0039).
python3 -I scripts/deploy-test-servers/ftp_pasv_check.py

docker build -q -t todo-deploy-pureftpd:test scripts/deploy-test-servers/pure-ftpd >/dev/null
# Apple Silicon: the sshd of atmoz/sftp:alpine dies under emulation (seccomp); run with E2E_SFTP_IMAGE=atmoz/sftp:latest there.
# Second login "lesen" (card A6B8A6E0): reads the same site but may not write anywhere in it (like the WH26 test target).
sftp_id="$(docker run -d --name "$SFTP" -p "127.0.0.1:$SFTP_PORT:22" "${E2E_SFTP_IMAGE:-atmoz/sftp:alpine}" "deploy:sftp-Geheim-41d9:1001::site" \
  "lesen:lesen-Geheim-5c27:1002::site" "keinezeit:keinezeit-Geheim-8d31:1003::site" \
  "keinloeschen:keinloeschen-Geheim-6e14:1004::site")"
PASV_END=$((PASV + 9))
ftp_id="$(docker run -d --name "$FTP" --cap-add SYS_NICE --cap-add DAC_READ_SEARCH --cap-add SYS_RESOURCE \
  -p "127.0.0.1:$FTP_PORT:21" -p "127.0.0.1:$PASV-$PASV_END:30000-30009" \
  -e FTP_USER=deploy -e FTP_PASS=ftp-Geheim-83c2 -e TLS_MODE=1 todo-deploy-pureftpd:test)"
one_id="$(docker run -d --name "$FTP_ONE" --cap-add SYS_NICE --cap-add DAC_READ_SEARCH --cap-add SYS_RESOURCE \
  -p "127.0.0.1:$FTP_ONE_PORT:21" -p "127.0.0.1:30010-30019:30010-30019" -e PASV_PORTS=30010:30019 -e MAX_CONNECTIONS=1 \
  -e FTP_USER=deploy -e FTP_PASS=ftp-Geheim-83c2 -e TLS_MODE=1 todo-deploy-pureftpd:test)"
[ "$PASV" = 30000 ] || { echo "Passive Ports müssen 30000-30009 sein (pure-ftpd meldet diese Ports)" >&2; exit 2; }

# Same site on both servers: index.php and css/app.css (CRLF) equal to the manifest, about.php changed, designer.html only on the server,
# plus files a pull must never deliver (.env, .git/config, inc/config.php with a password: named only).
fill='set -e; S=/home/deploy/site; mkdir -p $S/css; printf "hi\n" > $S/index.php; printf "a{}\r\nb{}\r\n" > $S/css/app.css;
  printf "alt\n" > $S/about.php; printf "<p>vom Designer</p>\n" > $S/designer.html; printf "outside-secret\n" > /home/deploy/outside.txt;
  mkdir -p $S/.git $S/inc; printf "DB_PASSWORD=E2E-GEHEIM-ENV\n" > $S/.env; printf "E2E-GEHEIM-GIT\n" > $S/.git/config;
  printf "<?php return [\"password\" => \"E2E-GEHEIM-CFG\"];\n" > $S/inc/config.php'
for _ in $(seq 1 30); do docker exec "$SFTP" test -d /home/deploy/site 2>/dev/null && break; sleep 1; done
docker exec "$SFTP" sh -c "$fill; ln -sf ../outside.txt \$S/link.txt; ln -sf /etc \$S/etclink; chown -R 1001 \$S"
for _ in $(seq 1 30); do docker exec "$SFTP" test -d /home/lesen/site 2>/dev/null && break; sleep 1; done
docker exec "$SFTP" sh -c 'cp -a /home/deploy/site/. /home/lesen/site/ && rm -f /home/lesen/site/link.txt /home/lesen/site/etclink &&
  chown -R root:root /home/lesen/site && chmod -R a+rX,go-w /home/lesen/site'
# Third login "keinezeit" (abnahme f-a5b894fb): writes like "deploy" but the server bans SETSTAT/FSETSTAT, so nobody can set a file's
# modification time (chtimes), like the hoster that Lino met. rclone must still upload (set_modtime off) and say so.
for _ in $(seq 1 30); do docker exec "$SFTP" test -d /home/keinezeit/site 2>/dev/null && break; sleep 1; done
docker exec "$SFTP" sh -c 'cp -a /home/deploy/site/. /home/keinezeit/site/ && rm -f /home/keinezeit/site/link.txt /home/keinezeit/site/etclink &&
  chown -R 1003 /home/keinezeit/site'
# Fourth login "keinloeschen" (abnahme f-6b118920): writes, but the server bans REMOVE, like a hoster that lets nobody delete.
for _ in $(seq 1 30); do docker exec "$SFTP" test -d /home/keinloeschen/site 2>/dev/null && break; sleep 1; done
docker exec "$SFTP" sh -c 'cp -a /home/deploy/site/. /home/keinloeschen/site/ && rm -f /home/keinloeschen/site/link.txt /home/keinloeschen/site/etclink &&
  chown -R 1004 /home/keinloeschen/site'
wait_for_sftp() {
  for _ in $(seq 1 30); do
    if ssh-keyscan -T 2 -p "$SFTP_PORT" 127.0.0.1 2>/dev/null | grep -q ssh-; then return; fi
    sleep 1
  done
  docker logs "$SFTP" >&2
  return 2
}

# The entry point creates host keys before starting sshd; only reload a running daemon.
wait_for_sftp
# New OpenSSH versions can penalise a source address after the deliberate failed logins in the tests.
# Test images with older sshd versions must keep their original configuration (no PerSourcePenalties there).
docker exec "$SFTP" sh -ec 'if sshd -T 2>/dev/null | grep -q "^persourcepenalties "; then echo "PerSourcePenalties no" >> /etc/ssh/sshd_config; fi
  printf "Match User keinezeit\n  ForceCommand internal-sftp -P setstat,fsetstat\nMatch User keinloeschen\n  ForceCommand internal-sftp -P remove\n" >> /etc/ssh/sshd_config; sshd -t; kill -HUP 1'
wait_for_sftp
for _ in $(seq 1 30); do docker exec "$FTP" test -f /etc/pure-ftpd/pureftpd.pdb 2>/dev/null && break; sleep 1; done
# Pull cage over FTP (ADR 0041): symlinks out of the base path "links"; FTP lists them like files and the server follows them.
links='L=/home/deploy/links; mkdir -p $L/sub /home/deploy/elsewhere; printf "plain\n" > $L/plain.txt; printf "deep\n" > "$L/sub/deep file #1.txt";
  printf "STRENG-GEHEIM1" > /home/deploy/secret14.tx; ln -sf ../secret14.tx $L/twin.txt;
  printf "STRENG-GEHEIM-2\n" > /home/deploy/elsewhere/in-dir.txt; ln -sf ../elsewhere $L/dirlink;
  ln -sfn ../elsewhere $L/.well-known; ln -sf ../secret14.tx $L/.versteckt.txt'
docker exec "$FTP" sh -c "$fill; $links; mkdir -p /home/deploy/prod-upload; chown -R -h ftpuser:ftpgroup /home/deploy"
for _ in $(seq 1 30); do docker exec "$FTP_ONE" test -f /etc/pure-ftpd/pureftpd.pdb 2>/dev/null && break; sleep 1; done
docker exec "$FTP_ONE" sh -c "$fill; mkdir -p /home/deploy/site/a /home/deploy/site/b/c /home/deploy/site/d; printf 'x\n' > /home/deploy/site/a/1.txt; printf 'y\n' > /home/deploy/site/b/c/2.txt; printf 'z\n' > /home/deploy/site/d/3.txt; chown -R ftpuser:ftpgroup /home/deploy"
docker exec "$FTP" cat /etc/ssl/private/pure-ftpd.pem | openssl x509 > "$DIR/ftp-cert.pem"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -keyout "$DIR/other.key" -out "$DIR/other-cert.pem" 2>/dev/null


export TODO_TEST_DEPLOY_SERVERS=1 TODO_TEST_DEPLOY_DIR="$DIR" TODO_TEST_DEPLOY_SFTP_PORT="$SFTP_PORT" TODO_TEST_DEPLOY_FTP_PORT="$FTP_PORT" TODO_TEST_DEPLOY_FTP_ONE_PORT="$FTP_ONE_PORT"
if [ "${1:-}" = --exec ]; then shift; "$@"; else
  ARGS=("$@"); [ ${#ARGS[@]} -eq 0 ] && ARGS=(--filter Deploy)
  $SWIFT test "${ARGS[@]}"
fi
