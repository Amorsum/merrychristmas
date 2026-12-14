"""Build, test, and stage Amorsum Christmas. Only --publish switches the live site."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import shlex
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent
APP = ROOT / "work" / "potato-tree"
SERVER = ROOT / "work" / "server-deploy"
SITE = "https://merrychristmas.amorsum.top/"
SSH = Path.home() / ".ssh"


def check_public(expected):
    subprocess.run(["node", "verify-site.mjs", SITE, expected], cwd=APP, check=True)


def local():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Check only (default)")
    mode.add_argument("--publish", action="store_true", help="Back up and publish if changed")
    args = parser.parse_args()
    npm = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm:
        raise SystemExit("Install Node.js and npm first.")
    for task in (["run", "build"], ["test"]):
        subprocess.run([npm, *task], cwd=APP, check=True)
    files = {name: SERVER / name for name in ("index.html", "merrychristmas.py")}
    files.update({"assets/v2/" + p.name: p for p in (APP / "assets/v2").iterdir()
                  if p.is_file() and not p.is_symlink() and p.suffix in {".bin", ".mjs", ".txt", ".wasm", ".onnx"}})
    ssh = ["ssh", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
           "-o", "ConnectTimeout=12", "-o", "IdentitiesOnly=yes",
           "-o", "UserKnownHostsFile=" + str(SSH / "known_hosts_resulab_139_196_23_5"),
           "-i", str(SSH / "id_ed25519_resulab_139_196_23_5"), "admin@139.196.23.5"]
    # Fetch the live inventory first. Only changed files travel over SSH.
    remote = subprocess.check_output(ssh + ["cd /var/www/merrychristmas && sha256sum index.html merrychristmas.py assets/v2/*"], text=True)
    current = {path: digest for digest, path in (line.split(maxsplit=1) for line in remote.splitlines())}
    with ThreadPoolExecutor(4) as pool:
        hashes = dict(zip(files, pool.map(lambda p: sha256(p.read_bytes()).hexdigest(), files.values())))
    changed = [k for k in files if current.get(k) != hashes[k]]
    print("Changed files:", changed or "none", flush=True)
    with tempfile.TemporaryFile() as bundle:
        with zipfile.ZipFile(bundle, "w", zipfile.ZIP_DEFLATED, compresslevel=2) as archive:
            archive.writestr("manifest.json", json.dumps([hashes,current,changed,args.publish]))
            for name in set(changed) | {"index.html", "merrychristmas.py"}:
                archive.write(files[name], name)
        bundle.seek(0)
        cmd = "python3 -c " + shlex.quote((SERVER / "stage.py").read_text(encoding="utf-8"))
        subprocess.run(ssh+[cmd], stdin=bundle, check=True)
    check_public(hashes["index.html"] if args.publish else current["index.html"])


if __name__ == "__main__":
    local()
