"""Keep Android build and instrumentation signatures in sync across local checkouts."""
import os
from pathlib import Path
import secrets
import subprocess
import tempfile


LOCAL_DIR = Path(__file__).resolve().parent / ".local-signing"
LOCAL_KEY = LOCAL_DIR / "chuanling-test.p12"
PASSWORD_ENV = "SANGUO_SIGNING_PASSWORD"


def java_tool(name):
    java_home = os.environ.get("JAVA_HOME")
    return Path(java_home) / "bin" / name if java_home else name


def install_if_missing(source, target):
    """Publish a complete private file, allowing parallel builds to reuse the winner."""
    try:
        os.link(source, target)
    except FileExistsError:
        pass


def sign_apk(signer, source, output, *, keystore=None):
    supplied_key = keystore or os.environ.get("SANGUO_KEYSTORE")
    key = Path(supplied_key).expanduser() if supplied_key else LOCAL_KEY
    alias = os.environ.get("SANGUO_KEY_ALIAS", "local-test")
    password = os.environ.get(PASSWORD_ENV)
    if key != LOCAL_KEY:
        if not key.is_file() or not password:
            raise SystemExit(f"External signing requires an existing keystore and {PASSWORD_ENV}.")
    else:
        LOCAL_DIR.mkdir(mode=0o700, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=LOCAL_DIR) as work:
            work = Path(work)
            password_file = LOCAL_DIR / "store.pass"
            if not password:
                if not password_file.exists():
                    if key.exists():
                        raise SystemExit(f"Set {PASSWORD_ENV} to the existing local signing key's password.")
                    pending = work / "password"
                    pending.write_text(secrets.token_urlsafe(32) + "\n", encoding="utf-8")
                    pending.chmod(0o600)
                    install_if_missing(pending, password_file)
                password = password_file.read_text(encoding="utf-8").strip()
            if not key.exists():
                pending = work / "key.p12"
                subprocess.run([
                    java_tool("keytool"), "-genkeypair", "-keystore", pending, "-storetype", "PKCS12",
                    "-storepass:env", PASSWORD_ENV, "-keypass:env", PASSWORD_ENV, "-alias", alias,
                    "-keyalg", "RSA", "-keysize", "3072", "-validity", "10000",
                    "-dname", "CN=Sanguo Xiaocheng Zhi Local Test",
                ], check=True, env={**os.environ, PASSWORD_ENV: password})
                pending.chmod(0o600)
                install_if_missing(pending, key)

    subprocess.run([
        signer, "sign", "--ks", key, "--ks-key-alias", alias, "--ks-pass", "env:" + PASSWORD_ENV,
        "--v1-signing-enabled", "false", "--v4-signing-enabled", "false", "--out", output, source,
    ], check=True, env={**os.environ, PASSWORD_ENV: password})
