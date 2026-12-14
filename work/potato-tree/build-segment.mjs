import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

// Classic workers cannot rely on dynamic module loading. Bundle the matching
// single-threaded browser factory from the pinned ONNX Runtime distribution.
const staticRuntime = {
  name: 'static-ort',
  setup(builder) {
    builder.onLoad({ filter: /ort\.wasm\.min\.mjs$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      const dynamic = /import\(\/\*webpackIgnore:true\*\/\w+\)/g;
      if (source.match(dynamic)?.length !== 1) throw Error('Review ONNX Runtime module loader');
      return { contents: source.replace(dynamic, "import('./ort-wasm-simd-threaded.mjs')"), loader: 'js' };
    });
    builder.onLoad({ filter: /ort-wasm-simd-threaded\.mjs$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      // Drop the Node/pthread bootstrap with its top-level await.
      const end = source.indexOf('var isPthread =');
      if (end < 0 || !source.slice(0, end).trimEnd().endsWith('export default ortWasmThreaded;'))
        throw Error('Review ONNX Runtime browser factory');
      return { contents: source.slice(0, end), loader: 'js' };
    });
  },
};

export async function buildSegment(classic) {
  const { metafile } = await build({
    entryPoints: ['dist/segment.js'],
    bundle: true,
    minify: true,
    legalComments: 'inline',
    format: classic ? 'iife' : 'esm',
    target: 'es2020',
    external: ['module'],
    // The disposable page has an about:blank location. Capture the script URL
    // synchronously for URL resolution inside the async WASM factory.
    banner: classic
      ? {
          js: 'const cutoutURL = typeof document === "undefined" ? self.location.href : document.currentScript.src;',
        }
      : {},
    define: classic ? { 'import.meta.url': 'cutoutURL' } : {},
    plugins: classic ? [staticRuntime] : [],
    outdir: 'assets/v2',
    entryNames: classic ? 'segment-classic-[hash]' : 'segment-module-[hash]',
    outExtension: { '.js': '.mjs' },
    metafile: true,
  });
  return JSON.stringify('/' + Object.keys(metafile.outputs)[0]);
}
