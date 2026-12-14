import { build } from 'esbuild';
import { buildSegment } from './build-segment.mjs';
const [moduleUrl, classicUrl] = await Promise.all([buildSegment(false), buildSegment(true)]);
await build({
  entryPoints: ['dist/main.js'],
  define: { __SEGMENT_MODULE__: moduleUrl, __SEGMENT_CLASSIC__: classicUrl },
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  legalComments: 'inline',
  outfile: 'potato-bundle.js',
});
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const url = (path) => new URL(path, import.meta.url);
const [template, css, script, favicon, license] = await Promise.all(
  [
    './dist/index.html',
    './dist/style.css',
    './potato-bundle.js',
    './dist/potato.svg',
    './dist/vendor/LICENSE',
  ].map((path) => readFile(url(path), 'utf8')),
);
const faviconUrl = 'data:image/svg+xml;base64,' + Buffer.from(favicon.trim()).toString('base64');
const apache = await readFile(url('assets/v2/Apache.txt'), 'utf8');
const page = template
  .trimStart()
  .replaceAll('\r\n', '\n')
  .replace('href="potato.svg"', 'href="' + faviconUrl + '"')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + css + '\n</style>')
  .replace('  <script type="module" src="main.js"></script>\n', '')
  .replace(
    '</body>',
    () => '<!-- Rapier 3D, Apache License 2.0\n' + apache.replaceAll('--', '—') + '-->\n</body>',
  )
  .replace(
    '</body>',
    () =>
      '<!-- Three.js license\n' +
      license +
      '-->\n<script>\n' +
      script.replace(/<\/script/gi, '<\\/script') +
      '\n</script>\n</body>',
  );
const bgm = (await readFile(url('assets/v2/jingle-bell-rock-v1.bin'))).toString('base64');
if (!page.includes('__INLINE_BGM__')) throw new Error('Missing music placeholder');
await mkdir(url('../server-deploy/'), { recursive: true });
await mkdir(url('../../outputs/'), { recursive: true });
await Promise.all([
  writeFile(
    url('../../outputs/potato-tree.html'),
    page.replace('__INLINE_BGM__', () => bgm),
  ),
  writeFile(url('../server-deploy/index.html'), page.replace('__INLINE_BGM__', '')),
]);
