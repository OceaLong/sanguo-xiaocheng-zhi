#!/usr/bin/env python3
"""Export the standalone Godot Android sample and verify it before publishing."""
import argparse
import configparser
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "native3d"
PACKAGE = "cn.chuanling.bingzhi.fieldtrial"


def run(*args, **kwargs):
    return subprocess.run([str(arg) for arg in args], check=True, **kwargs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--godot", default=os.environ.get("GODOT_BIN", "godot"))
    parser.add_argument("--android-sdk", default=os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT"))
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "sanguo-xiaocheng-zhi-fieldtrial.apk")
    args = parser.parse_args()
    if not shutil.which(args.godot):
        parser.error("Set GODOT_BIN or --godot to the Godot 4.7.2 executable.")
    if not args.android_sdk:
        parser.error("Set ANDROID_HOME or --android-sdk to the Android SDK directory.")
    sdk_tools = Path(args.android_sdk) / "build-tools" / "36.0.0"
    if not (sdk_tools / "apksigner").is_file():
        parser.error("Android SDK Build Tools 36.0.0 are required.")

    target = args.output.resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as temporary:
        candidate = Path(temporary) / "fieldtrial.apk"
        run(args.godot, "--headless", "--path", PROJECT, "--import")
        run(args.godot, "--headless", "--path", PROJECT, "--export-debug", "Android Field Trial", candidate)
        run(sdk_tools / "apksigner", "verify", "--verbose", "--print-certs", candidate)
        run(sdk_tools / "zipalign", "-c", "4", candidate)
        info = run(sdk_tools / "aapt2", "dump", "badging", candidate, capture_output=True, text=True).stdout
        manifest = run(sdk_tools / "aapt2", "dump", "xmltree", "--file", "AndroidManifest.xml",
                       candidate, capture_output=True, text=True).stdout
        if f"package: name='{PACKAGE}'" not in info or '"android.intent.category.LAUNCHER"' not in manifest:
            raise RuntimeError("Unexpected application ID or missing launcher.")
        preset = configparser.ConfigParser(interpolation=None)
        preset.read(PROJECT / "export_presets.cfg", encoding="utf-8")
        options = preset["preset.0.options"]
        expected_name = options["version/name"].strip('"')
        expected_code = options["version/code"]
        if f"versionName='{expected_name}'" not in info or f"versionCode='{expected_code}'" not in info:
            raise RuntimeError("The exported Android version does not match the project preset.")
        if "android.permission.INTERNET" in info:
            raise RuntimeError("The field trial must run offline without an Internet permission.")
        with zipfile.ZipFile(candidate) as apk:
            entries = set(apk.namelist())
            if "lib/arm64-v8a/libgodot_android.so" not in entries or not any(name.startswith("assets/") for name in entries):
                raise RuntimeError("The APK is missing the native Godot runtime or bundled game data.")
        os.replace(candidate, target)
    print(f"{target} ({target.stat().st_size:,} bytes)")
    print(f"SHA-256 {hashlib.sha256(target.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()
