"""Run the signed campaign's season UI in an empty emulator profile. No game data is erased."""
import hashlib
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(ROOT / "android"))
from signing import sign_apk

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("apk", type=Path)
parser.add_argument("--serial", required=True)
parser.add_argument("--result-dir", type=Path, required=True)
args = parser.parse_args()
args.result_dir.mkdir(parents=True, exist_ok=True)
sdk = Path(os.environ.get("ANDROID_SDK_ROOT") or os.environ["ANDROID_HOME"])
java = Path(os.environ["JAVA_HOME"]) / "bin"
version = lambda path: tuple(map(int, re.findall(r"\d+", path.name)))
tools = max((sdk / "build-tools").iterdir(), key=version)
lib = max((sdk / "platforms").glob("android-*"), key=version) / "android.jar"
adb = [str(sdk / "platform-tools/adb"), "-s", args.serial]

def checked(*cmd, **kw):
    return subprocess.run(list(map(str,cmd)),check=True, **kw)

with tempfile.TemporaryDirectory(prefix="chuanling-journey-test-") as temp:
    temp = Path(temp)
    classes, dex = temp / "classes", temp / "dex"
    classes.mkdir()
    dex.mkdir()
    checked(java / "javac", "-source","8","-target","8","-bootclasspath",
            str(tools / "core-lambda-stubs.jar")+os.pathsep+str(lib),
            "-d", classes, HERE / "Journey.java")
    checked(java / "jar","cf",temp / "classes.jar","-C",classes,".")
    checked(tools / "d8","--min-api","26","--lib",lib,"--output",dex,temp / "classes.jar")
    checked(tools / "aapt2","link","-I",lib,"--manifest",HERE / "AndroidManifest.xml","-o",temp / "test.apk")
    js = checked("node","--input-type=module","-e",
                 "import {playNativeSeason} from './tools/verify-native-season.mjs';process.stdout.write(playNativeSeason.toString())",
                 cwd=ROOT, capture_output=True).stdout
    with zipfile.ZipFile(temp / "test.apk","a") as apk:
        apk.write(dex / "classes.dex","classes.dex")
        apk.writestr("assets/journey.js",js)
    checked(tools / "zipalign","-f","4",temp / "test.apk",temp / "aligned.apk")
    sign_apk(tools / "apksigner", temp / "aligned.apk", temp / "instrument.apk",
             keystore=os.environ.get("CHUANLING_QA_KEYSTORE"))
    checked(*adb, "wait-for-device", timeout=60)
    user = checked(*adb,"shell","am","get-current-user",capture_output=True,text=True).stdout.strip()
    checked(*adb,"install","--user",user,"-r",args.apk)
    checked(*adb,"install","--user",user,"-r",temp / "instrument.apk")
    transcript = checked(*adb,"shell","am","instrument","--user",user,"-w","cn.chuanling.journeytest/.Journey",capture_output=True,text=True).stdout
    (args.result_dir / "instrumentation.log").write_text(transcript)
    print(transcript,flush=True)
    result = re.search(r"^INSTRUMENTATION_RESULT: journey=(.+)$",transcript,re.M)
    if not result or "INSTRUMENTATION_CODE: -1" not in transcript:
        raise SystemExit("Android UI journey failed")
    findings = json.loads(result[1])
    # Read back the product's persisted save after instrumentation exits. The
    # disposable AOSP userdebug image grants read access to local test evidence.
    prefs = checked(*adb,"exec-out","su","0","cat",f"/data/user/{user}/cn.chuanling.bingzhi/shared_prefs/campaign.xml",capture_output=True).stdout
    saved = json.loads(ET.fromstring(prefs).find("./string[@name='save']").text)
    assert saved["seasonNumber"] == 2 and saved["pastSeasons"][-1]["status"] == "won"
    assert saved["world"]["armies"][0]["busy"]["type"] == "scout"
    assert saved["merit"]["xp"] == findings["renown"] and saved["roster"]["tickets"] == findings["tickets"]
    findings["disk"] = {"season":saved["seasonNumber"],"previous":saved["pastSeasons"][-1]["status"],
                        "activeOrder":saved["world"]["armies"][0]["busy"]["type"]}
    findings["apk_sha256"]=hashlib.sha256(args.apk.read_bytes()).hexdigest()
    findings["device"]=checked(*adb,"shell","getprop","ro.build.fingerprint",capture_output=True,text=True).stdout.strip()
    (args.result_dir / "journey.json").write_text(json.dumps(findings,ensure_ascii=False,indent=2)+"\n")
    keys = re.findall(r"^INSTRUMENTATION_STATUS: capture=([a-z0-9-]+)$",transcript,re.M)
    assert keys == [stage["key"] for stage in findings["steps"]],"Missing an Android Surface capture"
    names = ["journey-"+key+".png" for key in keys]
    for name in names:
        with (args.result_dir / name).open("wb") as output:
            checked(*adb,"exec-out","su","0","cat",f"/data/user/{user}/cn.chuanling.bingzhi/files/{name}",stdout=output)
