import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const types = {
  '.mjs': 'text/javascript',
  '.bin': 'application/octet-stream',
  '.onnx': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain',
};
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const page = ['/', '/potato-tree.html', '/index.html'].includes(path);
  if (!page && !/^\/assets\/v2\/[a-zA-Z0-9._-]+\.(mjs|wasm|bin|onnx|txt)$/.test(path))
    return res.writeHead(404).end();
  try {
    const data = await readFile(
      new URL(page ? '../../outputs/potato-tree.html' : '.' + path, import.meta.url),
    );
    res
      .writeHead(200, {
        'Content-Type': page ? 'text/html; charset=utf-8' : types[extname(path)],
        'Cache-Control': 'no-store',
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(Number(process.env.PORT || 5738), '127.0.0.1', () => console.log('Preview ready'));
