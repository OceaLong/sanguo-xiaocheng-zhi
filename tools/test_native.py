#!/usr/bin/env python3
"""Import the shipped Godot project and run its headless regression tests."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
ENGINE = os.environ.get("GODOT_BIN", "godot")


def run(log, *args):
    result = subprocess.run(
        [ENGINE, "--headless", "--path", str(ROOT / "native3d"), "--log-file", log, *args],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=240,
    )
    print(result.stdout, flush=True)
    # The editor can exit successfully despite an import or GDScript failure.
    if result.returncode or any("ERROR:" in line for line in result.stdout.splitlines()):
        sys.exit(result.returncode or 1)


def main():
    with tempfile.TemporaryDirectory() as directory:
        log = str(Path(directory) / "godot.log")
        run(log, "--import")
        tests = sorted((ROOT / "tests").glob("native-*.gd"))
        if not tests:
            sys.exit("No native regression tests found in tests/.")
        for test in tests:
            print(f"Running {test.name}", flush=True)
            run(log, "--script", str(test))


if __name__ == "__main__":
    main()
