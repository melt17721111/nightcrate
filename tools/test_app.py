#!/usr/bin/env python3
"""Runs the app's own tests, every *.test.mjs under app/ and remote/, with node --test.

    python3 tools/test_app.py            all of them (npm run test:app)
    python3 tools/test_app.py link       only the ones whose path contains "link"

The tests stand in for the console's native modules (app/state/download-queue-test-loader.mjs)
and use React from ps5-react/node_modules, so run npm ci in ps5-react once first (npm run setup does).
"""
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
words = sys.argv[1:]
tests = sorted(path.relative_to(ROOT).as_posix() for top in ("app", "remote") for path in (ROOT / top).rglob("*.test.mjs")
               if all(word in path.relative_to(ROOT).as_posix() for word in words))
if not tests:
    sys.exit("No tests match.")
print(f"{len(tests)} test files")
sys.exit(subprocess.call(["node", "--test", *tests], cwd=ROOT))
