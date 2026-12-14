import * as ort from '../assets/v2/ort.wasm.min.mjs';
const onPage = typeof document !== 'undefined';
const base = new URL('./', onPage ? document.currentScript.src : self.location.href);
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = base.href;
let sam, embedding, send;
const files = {
  detect: [24032356, '99ee670820c4493aa13e20578b6a8e39781c319846dc41796a77765734beac5c'],
  encode: [8882165, 'cce23c7b2e5d4f330932738fb67ba518e04b0d99ccdd1cccd22a7da4e01f2971'],
  decode: [4903810, 'cb90b279f549d2cab7fd6e20c38522438c65d84bdcca3d2a764cff7d857fdce2'],
  runtime: [11210254, '71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4'],
};
async function download(name) {
  const [length, expected] = files[name],
    size = 2097152,
    bytes = new Uint8Array(length);
  let next = 0,
    finished = 0;
  const count = Math.ceil(length / size);
  const label = name === 'runtime' ? '运行库' : name === 'detect' ? '识别模型' : '补选模型';
  async function part() {
    while (next < count) {
      const index = next++,
        offset = index * size;
      const url = new URL(name + '-' + index + '.bin', base);
      for (let attempt = 0; attempt < 4; attempt++) {
        const ctrl = new AbortController();
        const timeout = setTimeout(() => ctrl.abort(), 45000);
        try {
          const res = await fetch(url, { signal: ctrl.signal, cache: attempt ? 'reload' : 'default' });
          if (!res.ok) throw Error('网络异常');
          const data = await res.arrayBuffer();
          if (data.byteLength !== Math.min(size, length - offset)) throw Error('下载未完成');
          bytes.set(new Uint8Array(data), offset);
          send({
            progress: '正在加载' + label + ' · ' + ++finished + ' / ' + count + '，照片仅在本机处理',
          });
          break;
        } catch (e) {
          if (attempt === 3) throw Error('network');
          send({ progress: '网络波动，正在重试' + label + '下载…' });
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        } finally {
          clearTimeout(timeout);
        }
      }
    }
  }
  await Promise.all([part(), part(), part()]);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('') !== expected)
    throw Error('integrity');
  return bytes;
}
let initialized = false;
async function session(file) {
  if (!initialized) {
    ort.env.wasm.wasmBinary = await download('runtime');
    initialized = true;
  }
  const bytes = await download(file);
  send({ progress: onPage ? '正在本机提取主体，页面可能短暂停顿…' : '正在本机提取主体…' });
  if (onPage) await new Promise((resolve) => setTimeout(resolve, 50));
  return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}
function normalize({ pixels, w, h }, size, bgr) {
  const n = size * size,
    x = new Float32Array(n * 3);
  const mean = [123.675, 116.28, 103.53],
    sd = [58.395, 57.12, 57.375];
  for (let i = 0; i < n; i++) {
    const valid = i % size < w && i < size * h;
    if (!valid && !bgr) continue;
    for (let c = 0; c < 3; c++) {
      const channel = bgr ? 2 - c : c;
      x[c * n + i] = ((valid ? pixels[4 * i + channel] : 114) - mean[channel]) / sd[channel];
    }
  }
  return new ort.Tensor('float32', x, [1, 3, size, size]);
}
function distinct(candidate, kept) {
  for (const prev of kept) {
    let common = 0;
    if (Math.min(candidate.area, prev.area) < 0.73 * Math.max(candidate.area, prev.area)) continue;
    for (let j = 0; j < candidate.alpha.length; j += 4)
      if (candidate.alpha[j] > 127 && prev.alpha[j] > 127) common += 4;
    if (common > 0.82 * Math.min(candidate.area, prev.area)) return false;
  }
  return true;
}
async function detect(data) {
  const s = await session('detect');
  try {
    const { dets, masks, labels } = await s.run({ input: normalize(data, 640, true) });
    const kept = [],
      n = 640 * 640;
    for (let i = 0; i < labels.data.length && kept.length < 24; i++) {
      if (!(dets.data[i * 5 + 4] >= 0.3)) continue;
      const alpha = new Uint8ClampedArray(n);
      let area = 0;
      for (let j = 0; j < n; j++) {
        const v = masks.data[i * n + j];
        alpha[j] = (v - 0.34) * 800;
        if (v > 0.5) area++;
      }
      const item = { alpha, area, person: Number(labels.data[i]) === 0 };
      if (area > 60 && distinct(item, kept)) kept.push(item);
    }
    return kept;
  } finally {
    await s.release();
  }
}
async function prompt(data) {
  if (!embedding) {
    const encoder = await session('encode');
    try {
      embedding = await encoder.run({ pixel_values: normalize(data, 1024, false) });
    } finally {
      await encoder.release();
    }
  }
  sam ??= await session('decode');
  const result = await sam.run({
    ...embedding,
    input_points: new ort.Tensor('float32', Float32Array.of(data.x, data.y, 0, 0), [1, 1, 2, 2]),
    input_labels: new ort.Tensor('int64', BigInt64Array.of(1n, -1n), [1, 1, 2]),
  });
  const scores = result.iou_scores.data;
  const start = scores.indexOf(Math.max(...scores)) * 65536;
  const alpha = new Uint8ClampedArray(65536);
  for (let j = 0; j < alpha.length; j++) alpha[j] = 127.5 + result.pred_masks.data[start + j] * 80;
  return [{ alpha }];
}
async function run(data, reply) {
  send = reply;
  try {
    if (!self.crypto?.subtle) throw Error('crypto');
    // Minimal SIMD module. Check before downloading the runtime and model.
    if (
      !self.WebAssembly?.validate(
        new Uint8Array([
          0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 8, 1, 6, 0, 65, 0, 253, 15, 11,
        ]),
      ) ||
      typeof BigInt64Array === 'undefined'
    )
      throw Error('unsupported');
    send({ ready: true });
    const masks = data.auto ? await detect(data) : await prompt(data);
    send(
      { masks },
      masks.map((m) => m.alpha.buffer),
    );
  } catch (e) {
    const message = String(e?.message || e);
    const error = ['network', 'integrity', 'crypto', 'unsupported'].includes(message)
      ? message
      : /out of memory|allocat|memory access|bad_alloc|memory limit|memory\.grow/i.test(message)
        ? 'memory'
        : 'runtime';
    send({ error });
  }
}
if (onPage) self.runCutout = run;
else self.onmessage = ({ data }) => run(data, (message, transfer) => self.postMessage(message, transfer));
