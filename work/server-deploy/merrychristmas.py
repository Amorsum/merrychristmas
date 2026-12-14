from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copyfileobj
from urllib.parse import urlsplit
import os

root = Path(__file__).resolve().parent
page = root / "index.html"
types = {".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
         ".bin": "application/octet-stream", ".onnx": "application/octet-stream", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8"}
files = {"/": page, "/index.html": page}
for asset in (root / "assets/v2").glob("*"):
    if asset.is_file() and not asset.is_symlink() and asset.suffix in types:
        files["/assets/v2/" + asset.name] = asset
tags = {}
for path in set(files.values()):
    digest = sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(131072), b""):
            digest.update(block)
    tags[path] = '"' + digest.hexdigest() + '"'


class SiteHandler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(30)

    def do_HEAD(self):
        self.serve(False)

    def do_GET(self):
        self.serve(True)

    def serve(self, include_body):
        try:
            path = files.get(urlsplit(self.path).path)
        except ValueError:
            path = None
        if path is None:
            self.send_error(404)
            return
        fresh = self.headers.get("If-None-Match") == tags[path]
        self.send_response(304 if fresh else 200)
        self.send_header("Cache-Control", "no-cache, no-transform" if path == page else "public, max-age=31536000, immutable")
        self.send_header("ETag", tags[path])
        self.send_header("X-Content-Type-Options", "nosniff")
        if path == page:
            self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'")
        if not fresh:
            self.send_header("Content-Type", types[path.suffix])
            self.send_header("Content-Length", str(path.stat().st_size))
        self.end_headers()
        if include_body and not fresh:
            try:
                with path.open("rb") as source:
                    copyfileobj(source, self.wfile, 131072)
            except (ConnectionError, TimeoutError):
                pass

    def log_request(self, code="-", size="-"):
        if code not in (200, 304):
            super().log_request(code, size)


with ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("MERRY_PORT", "8012"))), SiteHandler) as server:
    server.serve_forever()
