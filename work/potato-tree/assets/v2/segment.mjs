import * as ort from './ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
let sam, embedding;
async function session(file) {
  const res = await fetch(new URL(file + '.onnx', import.meta.url));
  if (!res.ok) throw Error('模型下载失败');
  return ort.InferenceSession.create(await res.arrayBuffer(), {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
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
self.onmessage = async ({ data }) => {
  try {
    const masks = data.auto ? await detect(data) : await prompt(data);
    self.postMessage(
      { masks },
      masks.map((m) => m.alpha.buffer),
    );
  } catch (e) {
    console.error(e);
    self.postMessage({ error: true });
  }
};
