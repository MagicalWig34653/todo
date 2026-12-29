"""Runs INSIDE a job sandbox: never finishes; the time limit has to end it (see e2e.py)."""
import time
import unittest


class Hang(unittest.TestCase):
    def test_never_ends(self):
        time.sleep(100_000)
