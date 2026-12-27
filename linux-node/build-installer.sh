#!/bin/sh
# Writes the one-command installer: a shell script that carries the device program, so there is no second download.
#   build-installer.sh https://todo.example.org > install.sh
#   curl -fsS https://todo.example.org/node | sh -s -- --cpu 50 --ram 50 --disk 100   (asks for the one-time code)
set -eu
server=${1:?usage: build-installer.sh SERVER_URL}
case $server in *[!A-Za-z0-9.:/_-]*) echo "unexpected character in the server URL" >&2; exit 1 ;; esac
program=$(dirname "$0")/todolino_node.py

cat <<EOF
#!/bin/sh
# Everything sits in a function: a download that breaks off runs nothing.
main() {
    command -v python3 >/dev/null 2>&1 || { echo "Auf diesem Gerät fehlt python3." >&2; exit 1; }
    sudo=
    [ "\$(id -u)" = 0 ] || sudo=sudo
    folder=\$(mktemp -d) || exit 1
    trap 'rm -rf "\$folder"' EXIT
    cat >"\$folder/todolino_node.py" <<'TODOLINO_PROGRAM'
EOF
cat "$program"
cat <<EOF
TODOLINO_PROGRAM
    \$sudo python3 -I "\$folder/todolino_node.py" pair --server '$server' "\$@"
}
main "\$@"
EOF
