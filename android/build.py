#!/usr/bin/env python3
"""Build and verify the offline, locally test-signed Android application."""
import argparse
import configparser
import hashlib
from html.parser import HTMLParser
import json
import os
import re
import shutil
from pathlib import Path
import subprocess
import tempfile
import zipfile
import xml.etree.ElementTree as ET

from signing import java_tool, sign_apk


ANDROID = Path(__file__).resolve().parent
PROJECT = ANDROID.parent
MIN_API = "26"
MANIFEST = ANDROID / "AndroidManifest.xml"
ANDROID_NS = "{http://schemas.android.com/apk/res/android}"
LEGAL_NOTICES = {
    "assets/legal/LICENSE.txt": PROJECT / "LICENSE",
    "assets/legal/NOTICE.txt": PROJECT / "NOTICE",
    "assets/legal/ASSETS.md": PROJECT / "docs/development/rights.md",
    "assets/legal/Godot-LICENSE.txt": PROJECT / "third_party/godot/LICENSE.txt",
    "assets/legal/Godot-COPYRIGHT.txt": PROJECT / "third_party/godot/COPYRIGHT.txt",
}


def run(*args, **options):
    return subprocess.run([str(arg) for arg in args], check=True, **options)


def check_godot(*args):
    imported = run(*args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    print(imported.stdout)
    if re.search(r"(?:SCRIPT ERROR|^ERROR):", imported.stdout, re.M):
        raise SystemExit("Godot reported a resource or script compilation error")


def release_info():
    root = ET.parse(MANIFEST).getroot()
    attrs = {
        "package/unique_name": root.attrib["package"],
        "version/code": root.attrib[ANDROID_NS + "versionCode"],
        "version/name": root.attrib[ANDROID_NS + "versionName"],
        "package/name": root.find("application").attrib[ANDROID_NS + "label"],
    }
    presets = configparser.ConfigParser(interpolation=None)
    presets.read(PROJECT / "native3d/export_presets.cfg", encoding="utf-8")
    campaign = next(section for section in presets if presets[section].get("name") == '"Android Campaign Scene"')
    for key, expected in attrs.items():
        if presets[campaign + ".options"][key].strip('"') != expected:
            raise SystemExit(f"Android manifest and Godot campaign export disagree on {key}")
    return attrs


def zip_entry(archive, name, data, compression):
    info = zipfile.ZipInfo(name, date_time=(2009, 1, 1, 0, 0, 0))
    info.external_attr = 0o100644 << 16
    archive.writestr(info, data, compress_type=compression)


class ModuleEntries(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = []

    def handle_starttag(self, tag, attributes):
        if tag == "script":
            attrs = dict(attributes)
            if attrs.get("type") != "module" or not attrs.get("src"):
                raise ValueError("Offline scripts must have an external module entry.")
            self.sources.append(attrs["src"])


def rule_files(folder):
    entry = folder / "campaign-native.html"
    page = ModuleEntries()
    page.feed(entry.read_text(encoding="utf-8"))
    page.close()
    if not page.sources:
        raise ValueError(f"Missing offline module entry in {entry}")
    result = run("node", PROJECT / "tools/android-modules.mjs", folder, *page.sources,
                 stdout=subprocess.PIPE, text=True)
    return [entry, *(folder / name for name in json.loads(result.stdout))]


def build(args):
    sdk_env = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if not sdk_env:
        raise SystemExit("Set ANDROID_HOME to your Android SDK directory.")
    sdk = Path(sdk_env)
    tools = sdk / "build-tools" / "36.0.0"
    platform = sdk / "platforms" / "android-35" / "android.jar"
    if not (tools / "aapt2").is_file() or not platform.is_file():
        raise SystemExit("Install platforms;android-35 and build-tools;36.0.0 in ANDROID_HOME.")
    if not args.scene_apk and not shutil.which(args.godot):
        raise SystemExit("Set GODOT_BIN or --godot to the Godot 4.7.2 executable.")
    if not (args.assets / "campaign-native.html").is_file():
        raise SystemExit("The web assets directory must contain campaign-native.html.")

    offline_assets = {"assets/campaign/" + path.relative_to(args.assets).as_posix(): path
                      for path in rule_files(args.assets)}
    bundled_files = {**offline_assets, **LEGAL_NOTICES}
    for path in bundled_files.values():
        if not path.is_file():
            raise SystemExit(f"Missing required release file: {path}")
    info = release_info()
    filename = f"sanguo-xiaocheng-zhi-{info['version/name']}.apk"
    target = (args.output or PROJECT / "dist" / filename).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        work = Path(temp)
        classes, dex = work / "classes", work / "dex"
        classes.mkdir()
        dex.mkdir()
        boot_classpath = os.pathsep.join(map(str, [tools / "core-lambda-stubs.jar", platform]))
        run(java_tool("javac"), "-encoding", "UTF-8", "-source", "8", "-target", "8",
            "-Xlint:-options", "-bootclasspath", boot_classpath, "-d", classes,
            *sorted((ANDROID / "src").rglob("*.java")))
        with zipfile.ZipFile(work / "classes.jar", "w") as jar:
            for path in sorted(classes.rglob("*.class")):
                zip_entry(jar, path.relative_to(classes).as_posix(), path.read_bytes(), zipfile.ZIP_STORED)
        run(tools / "d8", "--release", "--min-api", MIN_API, "--lib", platform,
            "--output", dex, work / "classes.jar")
        scene = args.scene_apk
        if not scene:
            scene = work / "scene.apk"
            engine_project = PROJECT / "native3d"
            check_godot(args.godot, "--headless", "--path", engine_project, "--import")
            # The game loads this scene at runtime and the exporter otherwise accepts a broken script.
            check_godot(args.godot, "--headless", "--path", engine_project, "--check-only",
                        "--script", "res://campaign_stage.gd")
            check_godot(args.godot, "--headless", "--path", engine_project, "--export-release", "Android Campaign Scene", scene)
        # Keep the engine template's complete Android resource table and multidex runtime.
        # Link the single campaign manifest against that exact table before adding the host.
        manifest_pack = work / "manifest.apk"
        run(tools / "aapt2", "link", "-I", platform, "-I", scene,
            "--manifest", MANIFEST, "-o", manifest_pack)
        with zipfile.ZipFile(manifest_pack) as resource_table:
            manifest_xml = resource_table.read("AndroidManifest.xml")
        with zipfile.ZipFile(scene) as engine, zipfile.ZipFile(work / "raw.apk", "w") as apk:
            config = engine.read("assets/project.binary")
            if not re.search(rb"_custom_features.{1,48}campaign", config, flags=re.DOTALL):
                raise SystemExit("Godot export is missing the integrated campaign feature")
            engine_dex = 0
            for entry in engine.infolist():
                name = entry.filename
                if name == "AndroidManifest.xml" or re.fullmatch(r"META-INF/(?:MANIFEST\.MF|[^/]+\.(?:SF|RSA|DSA|EC))", name, re.I):
                    continue
                if re.fullmatch(r"classes(?:[2-9]|[1-9][0-9]+)?\.dex", name):
                    engine_dex += 1
                zip_entry(apk, name, engine.read(entry), entry.compress_type)
            if engine_dex == 0 or "assets/project.binary" not in engine.namelist():
                raise SystemExit("Scene export is missing the Godot runtime or project.")
            zip_entry(apk, "AndroidManifest.xml", manifest_xml, zipfile.ZIP_DEFLATED)
            zip_entry(apk, f"classes{engine_dex+1}.dex", (dex / "classes.dex").read_bytes(), zipfile.ZIP_STORED)
            for name, path in bundled_files.items():
                zip_entry(apk, name, path.read_bytes(), zipfile.ZIP_DEFLATED)
        run(tools / "zipalign", "-p", "4", work / "raw.apk", work / "aligned.apk")
        signed = work / "signed.apk"
        sign_apk(tools / "apksigner", work / "aligned.apk", signed)
        run(tools / "zipalign", "-c", "-p", "4", signed)
        run(tools / "apksigner", "verify", "--verbose", "--print-certs", signed)
        manifest = run(tools / "aapt2", "dump", "badging", signed, capture_output=True, text=True).stdout
        tree = run(tools / "aapt2", "dump", "xmltree", "--file", "AndroidManifest.xml", signed,
            capture_output=True, text=True).stdout
        if ("E: activity-alias" not in tree or tree.count("android.intent.category.LAUNCHER") != 2
                or 'android:targetActivity' not in tree or '"com.godot.game.GodotApp"' not in tree):
            raise SystemExit("Missing single Godot launcher alias")
        if "uses-permission:" in manifest:
            raise SystemExit("The offline game must not declare any permission")
        expected_metadata = [
            f"package: name='{info['package/unique_name']}'",
            f"versionCode='{info['version/code']}'", f"versionName='{info['version/name']}'",
            f"application-label:'{info['package/name']}'",
        ]
        if any(expected not in manifest for expected in expected_metadata):
            raise SystemExit("Packaged application identity, name or version differs from the Android manifest")
        with zipfile.ZipFile(signed) as apk:
            required_scene = {"assets/field.gdc", "assets/campaign_client.gdc", "assets/campaign_stage.gdc",
                              "assets/campaign_figure.gdc", "assets/shendu_figure.gdc",
                              "assets/art/atelier/shendu-face.webp.import", "assets/art/atelier/shendu-scroll.webp.import",
                              "assets/campaign_minimap.gdc", "assets/art/atelier/officer-thumbnails.webp.import",
                              "assets/art/fonts/campaign-serif.otf.import", "assets/art/fonts/campaign-sans.otf.import",
                              "assets/art/fonts/LICENSE.txt",
                              "lib/arm64-v8a/libgodot_android.so"}
            if not required_scene.issubset(apk.namelist()):
                raise SystemExit("Missing embedded native scene")
            if {name for name in apk.namelist() if name.startswith("assets/campaign/")} != set(offline_assets):
                raise SystemExit("Unexpected files in the rules runtime")
            for name, path in bundled_files.items():
                if apk.read(name) != path.read_bytes():
                    raise SystemExit(f"Packaged file differs from source: {name}")
        os.replace(signed, target)

    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    print(f"{target}  ({target.stat().st_size:,} bytes)\nSHA-256  {digest}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--assets", type=Path, default=PROJECT / "web")
    parser.add_argument("--godot", default=os.environ.get("GODOT_BIN", "godot"))
    parser.add_argument("--scene-apk", type=Path, help="Reuse a previously exported Android Campaign Scene from this source revision.")
    parser.add_argument("--output", type=Path, help="Override the versioned APK filename in dist/.")
    build(parser.parse_args())
