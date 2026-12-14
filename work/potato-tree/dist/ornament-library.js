import { distribute } from './slots.js';
export const presets = [
  { id: 'potato', name: '土豆', icon: '#i-potato' },
  { id: 'star', name: '星星', icon: '#i-stars' },
  { id: 'bauble', name: '彩球', icon: '#i-orbit' },
];
export const amorsumPreset = { id: 'amorsum', name: 'Amorsum 心环', icon: '#i-amorsum' };
const unlockKey = 'amorsum-easter-unlocked-v1';
export const imageLimit = 32;
const storageKey = 'potato-ornament-library-v1';
const imageSource = /^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;

function loadState(storage) {
  try {
    const raw = JSON.parse(storage.getItem(storageKey) ?? '{}');
    if (!raw || typeof raw !== 'object') throw new Error('Invalid ornament library');
    const images = [];
    const keys = new Set([...presets.map((item) => item.id), amorsumPreset.id]);
    if (Array.isArray(raw.images)) {
      for (const image of raw.images.slice(0, imageLimit)) {
        if (
          !image ||
          typeof image.id !== 'string' ||
          !/^photo-[a-f0-9-]+$/.test(image.id) ||
          keys.has(image.id)
        )
          continue;
        if (
          typeof image.name !== 'string' ||
          typeof image.src !== 'string' ||
          image.src.length > 370000 ||
          !imageSource.test(image.src)
        )
          continue;
        images.push({ id: image.id, name: image.name.slice(0, 36), src: image.src });
        keys.add(image.id);
      }
    }
    const whole = keys.has(raw.whole) ? raw.whole : 'potato';
    const slots = {};
    for (const [slot, id] of Object.entries(raw.slots ?? {})) {
      if (/^(0|[1-9][0-9]{0,2})$/.test(slot) && Number(slot) < 128 && keys.has(id)) slots[slot] = id;
    }
    return { whole, slots, images };
  } catch {
    return { whole: 'potato', slots: {}, images: [] };
  }
}

function dbRequest(req) {
  return new Promise((ok, fail) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
function put(db, state) {
  return new Promise((ok, fail) => {
    const tx = db.transaction('trees', 'readwrite');
    tx.oncomplete = () => ok(true);
    tx.onabort = () => fail(tx.error);
    tx.objectStore('trees').put(state, 'current');
  });
}
export async function openLibrary(storage, warning = () => {}) {
  let db, state;
  try {
    const req = indexedDB.open('potato-tree-v2', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('trees');
    db = await dbRequest(req);
    state = await dbRequest(db.transaction('trees').objectStore('trees').get('current'));
  } catch {
    db = null;
  }
  if (!state) {
    const old = loadState(storage);
    const size = Math.max(64, ...Object.keys(old.slots).map((x) => Number(x) + 1));
    state = {
      images: old.images,
      ids: [old.whole],
      list: Array.from({ length: size }, (_, i) => old.slots[i] ?? old.whole),
    };
    if (db)
      try {
        await put(db, state);
        try {
          storage?.removeItem(storageKey);
        } catch {}
      } catch {
        db = null;
      }
  }
  if (!db) warning('本地存储不可用，更改只在当前页面有效');
  let amorsumUnlocked = false;
  try {
    amorsumUnlocked =
      storage?.getItem?.(unlockKey) === '1' ||
      state.ids.includes(amorsumPreset.id) ||
      state.list.includes(amorsumPreset.id);
  } catch {
    amorsumUnlocked = state.ids.includes(amorsumPreset.id) || state.list.includes(amorsumPreset.id);
  }
  function save() {
    if (!db) return warning('更改只在当前页面有效');
    put(db, state).catch(() => warning('未能保存，请清理浏览器空间后重试'));
  }
  function least() {
    const counts = state.ids.map((id) => state.list.filter((x) => x === id).length);
    return state.ids[counts.indexOf(Math.min(...counts))];
  }
  return {
    get defaultId() {
      return state.ids[0];
    },
    get ids() {
      return [...state.ids];
    },
    get count() {
      return state.list.length;
    },
    get choices() {
      return [...presets, ...(amorsumUnlocked ? [amorsumPreset] : []), ...state.images];
    },
    get amorsumUnlocked() {
      return amorsumUnlocked;
    },
    unlockAmorsum() {
      const first = !amorsumUnlocked;
      amorsumUnlocked = true;
      try {
        storage?.setItem?.(unlockKey, '1');
      } catch {}
      return first;
    },
    get images() {
      return state.images.slice();
    },
    at(i) {
      return state.list[i] ?? state.ids[0];
    },
    affected(id) {
      return state.list.filter((x) => x === id).length;
    },
    resize(n) {
      if (n === state.list.length) return;
      while (state.list.length < n) state.list.push(least());
      state.list.length = n;
      save();
    },
    async add(images, replaceId = null) {
      const next = { ...state, images: state.images.slice() };
      if (replaceId) {
        const index = next.images.findIndex((image) => image.id === replaceId);
        if (index < 0) throw Error('图片已移除');
        next.images.splice(index, 1, ...images);
        const remap = (id) => (id === replaceId ? images[0].id : id);
        next.ids = state.ids.map(remap);
        next.list = state.list.map(remap);
      } else next.images.push(...images);
      if (next.images.length > imageLimit) throw Error('图库最多存 32 张，请先清理图片');
      if (db)
        try {
          await put(db, next);
        } catch {
          throw Error('本地空间不足，请清理后重试');
        }
      state = next;
      if (!db) warning('图片只在当前页面有效');
    },
    async remove(id) {
      const previous = { images: state.images, ids: state.ids, list: state.list.slice() };
      state.images = state.images.filter((x) => x.id !== id);
      state.ids = state.ids.filter((x) => x !== id);
      if (!state.ids.length) state.ids = ['potato'];
      state.list.forEach((x, i) => {
        if (x === id) state.list[i] = least();
      });
      if (db)
        try {
          await put(db, state);
        } catch {
          state = previous;
          throw Error('移除失败，请检查本地存储后重试');
        }
      else save();
    },
    replace(ids, slot) {
      if (slot === null) {
        state.ids = ids.slice();
        state.list = distribute(ids, state.list.length);
      } else state.list[slot] = ids[0];
      save();
    },
  };
}

export function cutoutAsset(canvas, name) {
  const { minX, minY, maxX, maxY } = visibleBounds(canvas.getContext('2d'), canvas.width, canvas.height);
  if (maxX < 0) throw Error('主体已被全部擦除，请保留部分图像');
  const w = maxX - minX + 1,
    h = maxY - minY + 1,
    k = Math.min(1, 640 / Math.max(w, h));
  const out = createCanvas(Math.ceil(w * k) + 4, Math.ceil(h * k) + 4);
  out.getContext('2d').drawImage(canvas, minX, minY, w, h, 2, 2, out.width - 4, out.height - 4);
  return { id: 'photo-' + crypto.randomUUID(), name, src: out.toDataURL('image/webp', 0.94) };
}
function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function visibleBounds(ctx, width, height) {
  const { data } = ctx.getImageData(0, 0, width, height);
  const bounds = { minX: width, maxX: -1, minY: height, maxY: -1, clear: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha <= 12) {
        bounds.clear++;
      } else {
        bounds.minX = Math.min(bounds.minX, x);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.minY = Math.min(bounds.minY, y);
        bounds.maxY = Math.max(bounds.maxY, y);
      }
    }
  }
  return bounds;
}

export async function readOrnament(file) {
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) || file.size > 16 * 1024 * 1024) {
    throw new Error('请选择 16 MB 以内的 PNG、JPG、WebP、GIF 或 AVIF 图片。');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 256 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const original = createCanvas(width, height);
    const ctx = original.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, width, height);
    const bounds = visibleBounds(ctx, width, height);
    if (bounds.maxX < 0) throw new Error('这张图片是全透明的。');
    let output;
    if (bounds.clear > width * height * 0.025) {
      const croppedWidth = bounds.maxX - bounds.minX + 1;
      const croppedHeight = bounds.maxY - bounds.minY + 1;
      output = createCanvas(croppedWidth + 4, croppedHeight + 4);
      output
        .getContext('2d')
        .drawImage(
          original,
          bounds.minX,
          bounds.minY,
          croppedWidth,
          croppedHeight,
          2,
          2,
          croppedWidth,
          croppedHeight,
        );
    } else {
      const pad = 8;
      output = createCanvas(width + pad * 2, height + pad * 2);
      const framed = output.getContext('2d');
      framed.fillStyle = '#fff0d0';
      framed.beginPath();
      framed.roundRect(0, 0, output.width, output.height, Math.min(13, output.width / 2, output.height / 2));
      framed.fill();
      framed.drawImage(original, pad, pad);
    }
    const basename = file.name.replace(/\.[^.]+$/, '').trim();
    return {
      id:
        'photo-' +
        Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join(''),
      name: (basename || '自定义挂件').slice(0, 36),
      src: output.toDataURL('image/webp', 0.88),
    };
  } catch (error) {
    if (error.message === '这张图片是全透明的。') throw error;
    throw new Error('图片读不出来，请换一张试试。', { cause: error });
  } finally {
    URL.revokeObjectURL(url);
  }
}
