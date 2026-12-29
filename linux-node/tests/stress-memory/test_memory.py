"""Runs INSIDE a job sandbox: allocates until the kernel ends the job at the memory limit (see e2e.py)."""
import unittest


class Memory(unittest.TestCase):
    def test_allocates_without_end(self):
        blocks = []
        while True:
            blocks.append(bytearray(b"x") * (64 * 1024 * 1024))
            print(f"MEASURED memory: {len(blocks) * 64} MB held", flush=True)
