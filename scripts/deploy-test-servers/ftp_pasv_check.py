"""Pins one property of the deploy transport (ADR 0039): rclone must ignore the address in a PASV reply.

A fake FTP server on 127.0.0.1 refuses EPSV and names 127.0.0.2 for the data connection while listening on 127.0.0.1 only.
The listing arrives only if rclone stays with the address of the control connection (the one the server checked).
"""
import os
import socket
import subprocess
import sys
import tempfile
import threading

LISTING = b"-rw-r--r-- 1 u g 3 Jan 01 2026 control-address.txt\r\n"


def session(conn):
    def say(line):
        conn.sendall((line + "\r\n").encode())

    data, passive = None, False
    say("220 fake")
    for raw in conn.makefile("rb"):
        verb = raw.decode().strip().split(" ")[0].upper()
        if verb == "USER":
            say("331 password")
        elif verb == "PASS":
            say("230 ok")
        elif verb in ("TYPE", "OPTS"):
            say("200 ok")
        elif verb == "CWD":
            say("250 ok")
        elif verb == "PWD":
            say('257 "/"')
        elif verb == "PASV":
            data = socket.create_server(("127.0.0.1", 0))
            data.settimeout(5)
            port = data.getsockname()[1]
            say("227 Entering Passive Mode (127,0,0,2,%d,%d)" % (port >> 8, port & 255))
            passive = True
        elif verb in ("LIST", "MLSD") and passive:
            say("150 here")
            try:
                accepted = data.accept()[0]
                accepted.sendall(LISTING)
                accepted.close()
                say("226 done")
            except OSError:
                say("425 no data connection")
        elif verb == "QUIT":
            say("221 bye")
            return
        else:
            say("502 not here")


def serve(server):
    while True:
        threading.Thread(target=session, args=(server.accept()[0],), daemon=True).start()


def main():
    server = socket.create_server(("127.0.0.1", 0))
    threading.Thread(target=serve, args=(server,), daemon=True).start()
    with tempfile.TemporaryDirectory() as directory:
        config = os.path.join(directory, "rclone.conf")
        password = subprocess.run(["rclone", "obscure", "x"], capture_output=True, text=True, check=True).stdout.strip()
        with open(config, "w") as file:
            file.write("[t]\ntype = ftp\nhost = 127.0.0.1\nport = %d\nuser = u\npass = %s\n" % (server.getsockname()[1], password))
        environment = {"PATH": os.environ["PATH"], "HOME": directory}
        result = subprocess.run(["rclone", "--config", config, "lsf", "t:", "--retries", "1", "--low-level-retries", "1",
                                 "--contimeout", "5s", "--timeout", "10s"],
                                capture_output=True, text=True, timeout=60, env=environment)
    if result.stdout.strip() != "control-address.txt":
        print("FAIL: rclone did not keep the data connection on the control address:", result.stderr.strip(), file=sys.stderr)
        sys.exit(1)
    print("ok: rclone ignores the PASV address")


if __name__ == "__main__":
    main()
