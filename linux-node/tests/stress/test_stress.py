"""Runs INSIDE a job sandbox (e2e.py sends it as a test job). Only meaningful there.

It measures what the limits really give under full load and tries to get out of the sandbox. The sizes come from the
e2e setup: e2e.py pairs with a 25 % processor, 25 % memory and 5 GB disk limit.
"""
import multiprocessing
import os
import socket
import time
import unittest

GIB = 1024 ** 3


def busy(stop):
    while time.monotonic() < stop:
        pass


class Stress(unittest.TestCase):
    def test_1_processor_stays_inside_the_limit_under_full_load(self):
        cores, seconds = os.cpu_count(), 10
        stop = time.monotonic() + seconds
        workers = [multiprocessing.Process(target=busy, args=(stop,)) for _ in range(cores * 2)]
        before = time.monotonic()
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join()
        spent = sum(os.times()[2:4])
        used = spent / (time.monotonic() - before)
        print(f"MEASURED cpu: {used:.2f} of {cores} cores, limit {cores * 0.25:.2f}", flush=True)
        self.assertLess(used, cores * 0.25 * 1.15)

    def test_3_disk_beyond_the_limit_is_refused(self):
        block, written = b"x" * (64 * 1024 * 1024), 0
        try:
            with open("/work/fill", "wb") as handle:
                while written < 8 * GIB:
                    handle.write(block)
                    handle.flush()
                    os.fsync(handle.fileno())
                    written += len(block)
        except OSError as error:
            print(f"MEASURED disk: stopped after {written / GIB:.2f} GB: {error.strerror}", flush=True)
        finally:
            os.unlink("/work/fill")
        self.assertLess(written, 5 * GIB)

    def test_4_no_access_to_the_home_network_or_this_machine(self):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("1.1.1.1", 53))      # sends nothing, only picks the source address
            own = probe.getsockname()[0]
        # Loopback and the own address answer outside the sandbox, so here they prove the block of the job itself.
        here = [("127.0.0.1", 22), (own, 22)]
        others = [("192.168.0.1", 80), ("192.168.178.1", 80), ("10.0.0.1", 80)]
        with open("/proc/net/route") as handle:
            for line in handle.readlines()[1:]:
                fields = line.split()
                if fields[1] == "00000000":
                    others.append((socket.inet_ntoa(bytes.fromhex(fields[2])[::-1]), 80))
        for host, port in here + others:
            with self.subTest(host=host, port=port):
                try:
                    socket.create_connection((host, port), 3).close()
                    self.fail("connected")
                except OSError as error:
                    # A host firewall may reject before the job's own filter drops, which reads as "refused".
                    if (host, port) in here:
                        self.assertNotIsInstance(error, ConnectionRefusedError, "the packet arrived")
                    print(f"MEASURED blocked: {host}:{port} ({error})", flush=True)

    def test_5_no_access_to_own_files_secrets_or_host_processes(self):
        for path in ("/home", "/root"):     # systemd may create them as empty folders of the job's own root
            if os.access(path, os.R_OK):
                self.assertEqual(os.listdir(path), [], path)
        for path in ("/etc/todolino-node", "/var/lib/todolino-node", "/run/docker.sock",
                     "/var/run/docker.sock", "/etc/rancher", "/var/lib/rancher", "/etc/shadow"):
            self.assertFalse(os.path.exists(path), path)
        self.assertNotEqual(os.getuid(), 0)
        with self.assertRaises(OSError):
            open("/usr/todolino-probe", "w")
        foreign = [pid for pid in os.listdir("/proc") if pid.isdigit() and os.stat(f"/proc/{pid}").st_uid != os.getuid()]
        self.assertEqual(foreign, [], "processes of others are visible")
        print(f"MEASURED closed area: uid {os.getuid()}, root folder {sorted(os.listdir('/'))}", flush=True)

    def test_6_the_internet_is_reachable_for_dependencies(self):
        socket.create_connection(("github.com", 443), 10).close()


if __name__ == "__main__":
    unittest.main()
