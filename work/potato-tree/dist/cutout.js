import { createRecognizer, recognitionMessage } from './recognition.js';
import { cutoutAsset, readOrnament } from './ornament-library.js';
const $ = (id) => document.getElementById(id);
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}
function thumbnail(c, src) {
  if (c.thumbnail) return c.thumbnail;
  const { width: w, height: h } = c.mask,
    g = ctx(c.mask);
  const alpha = g.getImageData(0, 0, w, h).data;
  let left = w,
    top = h,
    right = 0,
    bottom = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (alpha[4 * (y * w + x) + 3] < 24) continue;
      left = Math.min(x, left);
      top = Math.min(y, top);
      right = Math.max(x, right);
      bottom = Math.max(y, bottom);
    }
  const pic = canvas(144, 112),
    p = ctx(pic);
  const cw = right - left + 1,
    ch = bottom - top + 1;
  if (cw > 0 && ch > 0) {
    const k = Math.min(140 / cw, 108 / ch),
      dx = (144 - cw * k) / 2,
      dy = (112 - ch * k) / 2;
    p.drawImage(
      src,
      (left * src.width) / w,
      (top * src.height) / h,
      (cw * src.width) / w,
      (ch * src.height) / h,
      dx,
      dy,
      cw * k,
      ch * k,
    );
    p.globalCompositeOperation = 'destination-in';
    p.drawImage(c.mask, left, top, cw, ch, dx, dy, cw * k, ch * k);
  }
  return (c.thumbnail = pic);
}
const ctx = (c) => c.getContext('2d', { willReadFrequently: true });
export async function editImage(file, asPhoto, count, capacity, previous = null) {
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) || file.size > 16 * 1024 * 1024)
    throw Error('请选择 16 MB 以内的图片');
  const img = new Image(),
    url = URL.createObjectURL(file);
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw Error('无法读取这张图片');
  } finally {
    URL.revokeObjectURL(url);
  }
  const factor = Math.min(1, 1600 / Math.max(img.width, img.height));
  const src = canvas(Math.round(img.width * factor), Math.round(img.height * factor));
  ctx(src).drawImage(img, 0, 0, src.width, src.height);
  const dialog = $('cut'),
    view = $('cut-view'),
    status = $('cut-status');
  const ratio = Math.min(1, 1120 / Math.max(src.width, src.height));
  const w = (view.width = Math.max(1, Math.round(src.width * ratio))),
    h = (view.height = Math.max(1, Math.round(src.height * ratio)));
  const v = ctx(view),
    layer = canvas(w, h);
  const choices = [],
    selected = [],
    undo = [];
  let busy = false,
    tool = 'pick',
    active = null,
    drawing = false,
    compare = false,
    result = null,
    closed = false;
  const tell = (t) => (status.textContent = t);
  const recognizer = createRecognizer(tell);
  const buttons = [...dialog.querySelectorAll('[data-tool]')];
  const total = Math.min(8, capacity);
  // All persistent coordinates are in image space, independent of CSS fit and DPR.
  const full = { x: 0, y: 0, w, h };
  let region = full,
    origin = null,
    draft = null,
    batch = 0,
    request = 0;
  const online = location.protocol !== 'file:' && total > 0;
  $('cut-title').textContent = previous ? '重新抠图或换主体' : '制作图片挂件';
  $('original').textContent = previous?.mask ? '恢复原图' : '保留原图';
  $('more-box').hidden = dialog.querySelector('[data-tool=point]').hidden = !online;
  $('rebox').textContent = online ? '重新框选' : '重新手绘';
  function box(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }
  function boxing(append = false) {
    ++request;
    recognizer.reset();
    busy = false;
    origin = draft = null;
    if (append) batch = choices.length;
    const removed = choices.splice(batch);
    for (let i = selected.length - 1; i >= 0; i--) if (removed.includes(selected[i])) selected.splice(i, 1);
    undo.length = 0;
    active = selected[selected.length - 1];
    region = full;
    $('cut-tools').hidden = true;
    $('extract').hidden = false;
    $('accept').hidden = !selected.length;
    mode('box');
    update();
  }
  function extract(rect) {
    if (busy || closed || !online) return;
    region = rect;
    origin = draft = null;
    $('extract').hidden = true;
    $('cut-tools').hidden = $('accept').hidden = false;
    mode('pick');
    infer();
  }
  function mode(next) {
    compare = false;
    tool = next;
    view.classList.toggle('boxing', next === 'box');
    $('brush').hidden = !['keep', 'erase'].includes(tool);
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    tell(
      {
        box: '在照片上拖框圈住完整主体，松开后自动抠图。照片仅在本机处理。',
        pick: '已自动选中框内主体。点选可切换，或再框一个。',
        point: '点击遗漏的物品，尝试单独提取。',
        keep: '在照片上涂抹需要保留的部分。',
        erase: '在照片上擦除多余部分。',
      }[tool],
    );
    render();
  }
  function output(c) {
    const out = canvas(src.width, src.height),
      g = ctx(out);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(c.mask, 0, 0, out.width, out.height);
    return out;
  }
  function render() {
    v.clearRect(0, 0, w, h);
    v.drawImage(src, 0, 0, w, h);
    $('compare').textContent = compare ? '看选区' : '看原图';
    if (compare) return;
    const rect = draft || (busy ? region : null);
    if (rect) {
      v.save();
      v.fillStyle = 'rgba(2,19,21,.62)';
      v.beginPath();
      v.rect(0, 0, w, h);
      v.rect(rect.x, rect.y, rect.w, rect.h);
      v.fill('evenodd');
      const scale = w / (view.clientWidth || w);
      v.lineWidth = scale * 1.7;
      v.strokeStyle = '#ffdb8e';
      v.strokeRect(rect.x, rect.y, rect.w, rect.h);
      v.fillStyle = '#fff2c7';
      for (const x of [rect.x, rect.x + rect.w])
        for (const y of [rect.y, rect.y + rect.h])
          v.fillRect(x - scale * 3, y - scale * 3, scale * 6, scale * 6);
      v.restore();
    }

    const g = ctx(layer);
    for (const c of choices) {
      const on = selected.includes(c);
      g.clearRect(0, 0, w, h);
      g.drawImage(c.mask, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = on ? '#ffbb55' : '#82e6ee';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      v.globalAlpha = on ? 0.34 : 0.16;
      v.drawImage(layer, 0, 0);
      v.globalAlpha = on ? 0.94 : 0.63;
      g.globalCompositeOperation = 'destination-out';
      const step = Math.max(1, Math.round(w / 320));
      for (const [dx, dy] of [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
      ])
        g.drawImage(c.mask, dx, dy);
      g.globalCompositeOperation = 'source-over';
      v.drawImage(layer, 0, 0);
      v.globalAlpha = 1;
    }
    if (active && ['keep', 'erase'].includes(tool)) {
      v.fillStyle = '#150e1c88';
      v.fillRect(0, 0, w, h);
      g.clearRect(0, 0, w, h);
      g.drawImage(src, 0, 0, w, h);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(active.mask, 0, 0);
      g.globalCompositeOperation = 'source-over';
      v.drawImage(layer, 0, 0);
    }
  }
  function update() {
    $('cut-list').replaceChildren(
      ...choices.map((c, i) => {
        const b = document.createElement('button'),
          pic = thumbnail(c, src);
        b.setAttribute('aria-pressed', String(selected.includes(c)));
        if (active === c) b.className = 'active';
        b.append(pic, (selected.includes(c) ? '✓ ' : '') + c.name);
        b.onclick = () => choose(c);
        return b;
      }),
    );
    const n = selected.length;
    $('accept').disabled = busy || !n;
    $('more-box').disabled = busy || n >= total || choices.length >= 32;
    $('compare').disabled = busy;
    buttons.forEach((button) => (button.disabled = busy));
    $('accept').textContent = n > 1 ? '确认并均分整树' : previous ? '保存修改' : '确认选择';
    $('undo').disabled = !undo.length || busy;
    const split = Array.from({ length: n }, (_, i) => Math.floor(count / n) + (i < count % n ? 1 : 0));
    const scope =
      n > 1
        ? ' · 各挂 ' + split.join('、') + ' 个'
        : previous?.used
          ? ' · 保存后同步更新 ' + previous.used + ' 个挂件'
          : '';
    $('cut-count').textContent = '已选 ' + n + ' / ' + total + scope;
    render();
  }
  function choose(c) {
    if (busy || tool === 'box') return;
    compare = false;
    if (selected.includes(c) && tool === 'pick') {
      selected.splice(selected.indexOf(c), 1);
      active = selected[selected.length - 1];
    } else {
      if (!selected.includes(c)) {
        if (selected.length >= total)
          return tell('当前最多还能选 ' + total + ' 个主体，请先取消部分选择或清理图库。');
        selected.push(c);
      }
      active = c;
    }
    update();
  }
  function addMask(m, side, mw, mh) {
    const small = canvas(side, side),
      g = ctx(small),
      d = g.createImageData(side, side);
    for (let i = 0; i < m.alpha.length; i++) d.data[4 * i + 3] = m.alpha[i];
    g.putImageData(d, 0, 0);
    const mask = canvas(w, h);
    const gMask = ctx(mask);
    gMask.imageSmoothingQuality = 'high';
    gMask.drawImage(small, 0, 0, mw, mh, region.x, region.y, region.w, region.h);
    const item = { mask, name: (m.person ? '人物' : '主体') + (choices.length + 1) };
    choices.push(item);
    return item;
  }
  async function infer(point) {
    if (busy || closed) return;
    if (point && choices.length >= 32) return tell('已达候选上限，请直接使用画笔修边。');
    const id = ++request;
    const auto = !point;
    busy = true;
    update();
    tell(
      auto
        ? '正在本机识别。首次使用需下载模型和运行库，照片不会上传。'
        : '正在本机补选，首次使用会加载补选模型…',
    );
    try {
      const { x: rx, y: ry, w: rw, h: rh } = region;
      const side = auto ? 640 : 1024,
        k = side / Math.max(rw, rh);
      const mw = Math.max(1, Math.round(rw * k)),
        mh = Math.max(1, Math.round(rh * k));
      const input = canvas(side, side),
        g = ctx(input);
      // Crop the full-resolution decoded source BEFORE the model resize.
      g.imageSmoothingQuality = 'high';
      g.drawImage(
        img,
        (rx * img.width) / w,
        (ry * img.height) / h,
        (rw * img.width) / w,
        (rh * img.height) / h,
        0,
        0,
        mw,
        mh,
      );
      const pixels = g.getImageData(0, 0, side, side).data;
      const masks = await recognizer.recognize({
        auto,
        w: mw,
        h: mh,
        pixels,
        x: point ? ((point.x - rx) * mw) / rw : 0,
        y: point ? ((point.y - ry) * mh) / rh : 0,
      });
      if (closed || id !== request) return;
      busy = false;
      // An uncommon object may have no detector label. Try the centre of the crop with SlimSAM.
      if (auto && !masks.length) {
        infer({ x: rx + rw / 2, y: ry + rh / 2 });
        return;
      }
      const maskSide = auto ? 640 : 256,
        sw = auto ? mw : mw / 4,
        sh = auto ? mh : mh / 4;
      const ranked = [];
      for (const m of masks) {
        let area = 0,
          cx = 0,
          cy = 0,
          central = 0;
        for (let y = 0; y < sh; y += 2)
          for (let x = 0; x < sw; x += 2) {
            if (m.alpha[y * maskSide + x] < 128) continue;
            area++;
            cx += x;
            cy += y;
            if (Math.abs(x / sw - 0.5) < 0.18 && Math.abs(y / sh - 0.5) < 0.18) central++;
          }
        if (!area) continue;
        const proximity = Math.hypot(cx / area / sw - 0.5, cy / area / sh - 0.5);
        ranked.push({
          m,
          central,
          score: (Math.sqrt(area) + Math.sqrt(central) * 2) / (1 + 4 * proximity),
        });
      }
      const sorted = ranked.sort((a, b) => b.score - a.score);
      // Suppress partial pieces of background at the edges of a hand-drawn crop.
      const candidates = sorted
        .filter((entry, i) => region === full || !i || entry.central || entry.score > sorted[0].score * 0.4)
        .slice(0, 32 - choices.length)
        .map(({ m }) => addMask(m, maskSide, sw, sh));
      mode('pick');
      if (candidates.length) choose(candidates[0]);
      else tell('没有找到清晰的主体，请重新框选或用“保留”画出轮廓。');
      update();
      if (candidates.length)
        $('cut-list').querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch (error) {
      if (closed || id !== request) return;
      recognizer.reset();
      busy = false;
      update();
      tell(recognitionMessage(error.name === 'Error' ? error.message : 'image'));
    }
  }
  function locationOf(e) {
    const r = view.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(w, ((e.clientX - r.left) * w) / r.width)),
      y: Math.max(0, Math.min(h, ((e.clientY - r.top) * h) / r.height)),
    };
  }
  function paint(p) {
    const g = ctx(active.mask);
    g.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over';
    g.lineWidth = (Number($('brush-size').value) * w) / view.getBoundingClientRect().width;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(drawing.x, drawing.y);
    g.lineTo(p.x + 0.01, p.y);
    g.stroke();
    active.thumbnail = null;
    drawing = p;
    render();
  }
  view.onpointerdown = (e) => {
    if (!total || busy || !e.isPrimary || e.button !== 0) return;
    if (tool === 'box') {
      origin = locationOf(e);
      draft = null;
      view.setPointerCapture(e.pointerId);
      return;
    }
    const p = locationOf(e);
    compare = false;
    if (tool === 'point') {
      if (p.x < region.x || p.x > region.x + region.w || p.y < region.y || p.y > region.y + region.h)
        return tell('这里在框外，请点“再框一个”或“重新框选”。');
      return infer(p);
    }
    if (tool === 'pick') {
      const hit = choices
        .slice()
        .reverse()
        .find((c) => ctx(c.mask).getImageData(p.x, p.y, 1, 1).data[3] > 110);
      if (hit) choose(hit);
      else tell('点“补选”可识别这里的物品。');
      return;
    }
    if (!active) {
      if (tool === 'erase') return tell('先点选一个主体，再擦除。');
      active = { mask: canvas(w, h), name: '手绘' + (choices.length + 1) };
      choices.push(active);
      selected.push(active);
    }
    const g = ctx(active.mask);
    undo.push({ item: active, before: g.getImageData(0, 0, w, h) });
    if (undo.length > 12) undo.shift();
    view.setPointerCapture(e.pointerId);
    drawing = p;
    paint(p);
  };
  view.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (origin) {
      draft = box(origin, locationOf(e));
      render();
      return;
    }
    if (drawing) paint(locationOf(e));
  };
  view.onpointerup = (e) => {
    if (!e.isPrimary || !origin) return;
    const rect = box(origin, locationOf(e));
    origin = draft = null;
    if ((Math.min(rect.w, rect.h) * view.clientWidth) / w < 14) {
      tell('请按住并拖动，框出完整的人物或物品。');
      render();
      return;
    }
    extract(rect);
  };
  view.onpointercancel = view.onlostpointercapture = () => {
    origin = draft = null;
    drawing = false;
    update();
  };
  $('undo').onclick = () => {
    const u = undo.pop();
    if (u) {
      ctx(u.item.mask).putImageData(u.before, 0, 0);
      u.item.thumbnail = null;
      update();
    }
  };
  $('compare').onclick = () => {
    compare = !compare;
    render();
  };
  buttons.forEach(
    (b) =>
      (b.onclick = () => {
        if (!busy) mode(b.dataset.tool);
      }),
  );
  $('cut-tools').hidden = $('accept').hidden = true;
  $('original').disabled = false;
  $('extract').hidden = location.protocol === 'file:';
  $('extract').disabled = !total;
  $('extract').onclick = () => extract(full);
  function manual() {
    choices.length = selected.length = undo.length = 0;
    active = null;
    $('cut-tools').hidden = $('accept').hidden = false;
    mode('keep');
    update();
    tell('用“保留”涂出主体，用“去掉”修边。智能抠图请在网页版使用。');
  }
  $('rebox').onclick = online ? () => boxing(false) : manual;
  $('more-box').onclick = () => boxing(true);
  $('original').onclick = async () => {
    $('original').disabled = true;
    try {
      result = asPhoto ? { photo: img } : { assets: [await readOrnament(file)] };
      if (!closed) dialog.close();
    } catch (e) {
      tell(e.message);
      $('original').disabled = false;
    }
  };
  $('accept').onclick = () => {
    try {
      result = {
        assets: selected.map((c) => ({
          ...cutoutAsset(output(c), c.name),
          mask: c.mask.toDataURL(),
        })),
      };
      dialog.close();
    } catch (e) {
      tell(e.message);
    }
  };
  if (previous?.mask) {
    const saved = new Image();
    saved.src = previous.mask;
    await saved.decode();
    const mask = canvas(w, h);
    ctx(mask).drawImage(saved, 0, 0, w, h);
    active = { name: previous.name, mask };
    choices.push(active);
    selected.push(active);
    $('cut-tools').hidden = $('accept').hidden = false;
    $('extract').hidden = true;
    mode('pick');
    update();
    tell('已恢复上次选区。可用“保留”和“去掉”修边，或点“' + $('rebox').textContent + '”换主体。');
  } else if (online) {
    boxing();
    if (previous && !previous.source) tell('这张旧图只保存了挂件画面，可在现有范围内重新抠图。');
  } else if (total) manual();
  else {
    tell('图库已满，请先移除挂件。');
    view.classList.remove('boxing');
    render();
  }
  dialog.showModal();
  dialog.scrollTop = 0;
  return new Promise((resolve) => {
    dialog.addEventListener(
      'close',
      () => {
        closed = true;
        recognizer.reset();
        for (const el of dialog.querySelectorAll('button')) el.onclick = null;
        $('cut-list').replaceChildren();
        view.onpointerdown =
          view.onpointermove =
          view.onpointerup =
          view.onpointercancel =
          view.onlostpointercapture =
            null;
        view.width = view.height = 1;
        resolve(result);
      },
      { once: true },
    );
  });
}
