"""Run over SSH with a release archive on stdin. Never place this script in the public site."""
from hashlib import sha256
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen
import zipfile

LIVE = Path("/var/www/merrychristmas")
SERVICE = "merrychristmas-site"
BASE = {"index.html", "merrychristmas.py"}


def run(*args):
    subprocess.run(["sudo", "-n", *map(str, args)], check=True)


def health(port, manifest):
    url = "http://127.0.0.1:%d/" % port
    for _ in range(60):
        try:
            with urlopen(url, timeout=5) as response:
                if sha256(response.read()).hexdigest() == manifest["index.html"]:
                    break
        except OSError:
            pass
        time.sleep(0.15)
    else:
        raise RuntimeError("Home page check failed")
    for name in manifest.keys() - BASE:
        with urlopen(url + name, timeout=12) as response:
            if sha256(response.read()).hexdigest() != manifest[name]:
                raise RuntimeError("Asset mismatch: " + name)


def install(source, name, tag):
    pending = LIVE / (".pending-" + tag)
    run("install", "-m", "644", source / name, pending)
    run("mv", "-f", pending, LIVE / name)


def deploy(stage, archive):
    hashes, previous, changed, publish = json.loads(archive.read("manifest.json"))
    for name, digest in previous.items():
        if name not in BASE and not re.fullmatch(r"assets/v2/[\w.-]+",name):
            raise ValueError(name)
        if sha256((LIVE / name).read_bytes()).hexdigest() != digest:
            raise RuntimeError("Live version changed during staging: " + name)
    for name, digest in hashes.items():
        if name not in BASE and not re.fullmatch(r"assets/v2/[\w.-]+\.(mjs|bin|onnx|txt|wasm)",name):
            raise ValueError(name)
        if name in changed and name not in BASE and name in previous:
            raise RuntimeError("Immutable asset changed. Publish it with a new filename and update its reference: " + name)
        dest = stage / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        if name in changed or name in BASE:
            dest.write_bytes(archive.read(name))
        else:
            shutil.copyfile(LIVE / name, dest)
        if sha256(dest.read_bytes()).hexdigest() != digest:
            raise RuntimeError("Checksum failed: " + name)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = subprocess.Popen(["python3", "-I", "merrychristmas.py"], cwd=stage,
                              env=dict(os.environ, MERRY_PORT=str(port)))
    try:
        health(port, hashes)
    finally:
        server.terminate()
        server.wait(timeout=10)
    print("Staged server OK:", len(hashes), "files verified", flush=True)
    if not publish or not changed:
        print("Live site untouched.")
        return
    tag = time.strftime("%Y%m%d-%H%M%S") + "-" + str(os.getpid())
    backup = Path("/var/backups/merrychristmas") / tag
    run("mkdir", "-p", backup.parent)
    run("cp", "-a", LIVE, backup)
    print("Backup:", backup, flush=True)
    try:
        for name in sorted(changed, key=lambda n: n in BASE):
            install(stage, name, tag)
        run("systemctl", "restart", SERVICE)
        health(8012, hashes)
    except BaseException:
        for name in BASE:
            install(backup, name, tag)
        run("systemctl", "restart", SERVICE)
        health(8012, previous)
        print("Previous release restored.", file=sys.stderr)
        raise
    print("New release active.")


with tempfile.TemporaryDirectory(prefix="merry-preview-") as temp, tempfile.TemporaryFile() as bundle:
    shutil.copyfileobj(sys.stdin.buffer, bundle)
    with (Path.home()/".merrychristmas-release.lock").open("a") as lock, zipfile.ZipFile(bundle) as archive:
        fcntl.flock(lock, fcntl.LOCK_EX)
        deploy(Path(temp), archive)
