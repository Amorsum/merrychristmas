import * as T from './vendor/three.module.js';
import { drawAmorsumMark } from './amorsum.js';

function amorsumBadgeFactory() {
  // High-res medallion face featuring the exact Amorsum AS heart-loop & terracotta dot.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const cx = 256;
  const cy = 256;
  const bg = ctx.createRadialGradient(cx, cy - 30, 18, cx, cy, 248);
  bg.addColorStop(0, '#2a2622');
  bg.addColorStop(0.62, '#171513');
  bg.addColorStop(1, '#0e0d0c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);
  // Hairline antique-gold inner ring
  ctx.strokeStyle = 'rgba(245, 206, 138, 0.52)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245, 206, 138, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 208, 0, Math.PI * 2);
  ctx.stroke();
  // Exact AS Heart-Loop vector emblem
  drawAmorsumMark(ctx, cx, cy - 12, 274, { fg: '#F5EFE4', accent: '#C85A4B', strokeWidth: 8.6 });
  // Delicate footer inscription
  ctx.fillStyle = 'rgba(232, 214, 186, 0.72)';
  ctx.font = 'italic 400 22px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('amo ergo sum', cx, 412);

  const faceMap = new T.CanvasTexture(canvas);
  faceMap.colorSpace = T.SRGBColorSpace;
  faceMap.anisotropy = 4;

  const coin = new T.CylinderGeometry(0.285, 0.285, 0.056, 40);
  coin.rotateX(Math.PI / 2);
  const edgeMat = new T.MeshStandardMaterial({
    color: 0xe9be79,
    metalness: 0.68,
    roughness: 0.28,
    emissive: 0x5c3416,
    emissiveIntensity: 0.35,
  });
  const faceMat = new T.MeshStandardMaterial({
    map: faceMap,
    roughness: 0.42,
    metalness: 0.14,
    emissive: 0x3b2c20,
    emissiveIntensity: 0.26,
  });
  const bezel = new T.TorusGeometry(0.288, 0.017, 10, 44);
  const cap = new T.CylinderGeometry(0.044, 0.056, 0.064, 14);
  const backDisc = new T.CircleGeometry(0.276, 40);

  return () => {
    const model = new T.Group();
    const disc = new T.Mesh(coin, [edgeMat, faceMat, faceMat]);
    const front = new T.Mesh(backDisc, faceMat);
    front.position.z = 0.0295;
    const back = new T.Mesh(backDisc, faceMat);
    back.position.z = -0.0295;
    back.rotation.y = Math.PI;
    const rim = new T.Mesh(bezel, edgeMat);
    const neck = new T.Mesh(cap, edgeMat);
    neck.position.y = 0.305;
    model.add(disc, front, back, rim, neck);
    return { model, tieY: 0.36 };
  };
}

function starFactory() {
  const outline = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? 0.16 : 0.33;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  const shape = new T.ExtrudeGeometry(outline, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.027,
    bevelSize: 0.018,
    bevelSegments: 2,
    steps: 1,
  });
  shape.translate(0, 0, -0.04);
  const metal = new T.MeshStandardMaterial({
    color: 0xffd38d,
    metalness: 0.34,
    roughness: 0.29,
    emissive: 0xaa4b16,
    emissiveIntensity: 0.28,
  });
  return () => ({ model: new T.Mesh(shape, metal), tieY: 0.376 });
}

function baubleFactory() {
  const sphere = new T.SphereGeometry(0.267, 22, 14);
  const neck = new T.CylinderGeometry(0.058, 0.07, 0.08, 12);
  const metal = new T.MeshStandardMaterial({
    color: 0xf6cb8a,
    metalness: 0.52,
    roughness: 0.26,
    emissive: 0x67371f,
    emissiveIntensity: 0.31,
  });
  const glaze = [0x98e7d3, 0xc25771, 0x91a5db, 0xf5bf74].map(
    (color) =>
      new T.MeshPhysicalMaterial({
        color,
        metalness: 0.17,
        roughness: 0.26,
        clearcoat: 0.76,
        clearcoatRoughness: 0.2,
      }),
  );
  const band = new T.TorusGeometry(0.26, 0.007, 6, 30);
  return (index) => {
    const model = new T.Group();
    const body = new T.Mesh(sphere, glaze[index % glaze.length]);
    const key = new T.Mesh(neck, metal);
    key.position.y = 0.273;
    const line = new T.Mesh(band, metal);
    line.rotation.x = Math.PI / 2;
    line.position.y = -0.067;
    model.add(body, key, line);
    return { model, tieY: 0.344 };
  };
}

export function buildOrnamentModels() {
  const makers = new Map([
    ['star', starFactory()],
    ['bauble', baubleFactory()],
    ['amorsum', amorsumBadgeFactory()],
  ]);
  const loading = new Map();

  function prepare(asset) {
    if (makers.has(asset.id)) return Promise.resolve();
    if (loading.has(asset.id)) return loading.get(asset.id);
    const picture = new Image();
    picture.src = asset.src;
    const task = picture
      .decode()
      .then(() => {
        if (loading.get(asset.id) !== task) return;
        const ratio = picture.naturalWidth / picture.naturalHeight;
        const width = Math.min(0.64, 0.7 * ratio);
        const height = width / ratio;
        const map = new T.Texture(picture);
        map.needsUpdate = true;
        map.colorSpace = T.SRGBColorSpace;
        const canvas = document.createElement('canvas');
        const w = (canvas.width = picture.naturalWidth),
          h = (canvas.height = picture.naturalHeight);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(picture, 0, 0);
        const data = ctx.getImageData(0, 0, w, h).data;
        const opaque = (x, y) => data[(y * w + x) * 4 + 3] > 30;
        let m = 0,
          mx = 0,
          my = 0;
        const edges = [];
        for (let x = 0; x < w; x++) {
          let top = h,
            bottom = -1;
          for (let y = 0; y < h; y++)
            if (opaque(x, y)) {
              m++;
              mx += x;
              my += y;
              top = Math.min(top, y);
              bottom = y;
            }
          if (bottom >= 0) edges.push({ x, top, bottom });
        }
        if (!m) throw Error('透明图片没有主体');
        const center = mx / m;
        const cost = (p) => Math.abs(center - p.x) / w + (0.23 * p.top) / h;
        const hook = edges.reduce((a, b) => (cost(a) < cost(b) ? a : b));
        const points = [];
        for (const p of edges.filter(
          (p, i) => i % Math.ceil(edges.length / 16) === 0 || i === edges.length - 1,
        )) {
          for (const y of [p.top, p.bottom])
            for (const z of [-0.02, 0.02]) points.push([(p.x / w - 0.5) * width, (0.5 - y / h) * height, z]);
        }
        const info = {
          width,
          height,
          points,
          com: [(center / w - 0.5) * width, (0.5 - my / m / h) * height, 0],
          hit: (uv) =>
            opaque(Math.min(w - 1, Math.floor(uv.x * w)), Math.min(h - 1, Math.floor((1 - uv.y) * h))),
        };
        const sheet = new T.PlaneGeometry(width, height);
        const ink = new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.07, toneMapped: false });
        const make = () => {
          const model = new T.Group();
          const front = new T.Mesh(sheet, ink);
          const back = new T.Mesh(sheet, ink);
          front.position.z = 0.009;
          back.position.z = -0.009;
          back.rotation.y = Math.PI;
          model.add(front, back);
          return {
            model,
            tieY: (0.5 - hook.top / h) * height + 0.021,
            tieX: (hook.x / w - 0.5) * width,
            info,
          };
        };
        make.dispose = () => {
          sheet.dispose();
          ink.dispose();
          map.dispose();
        };
        makers.set(asset.id, make);
      })
      .finally(() => {
        if (loading.get(asset.id) === task) loading.delete(asset.id);
      });
    loading.set(asset.id, task);
    return task;
  }

  return {
    prepare,
    remove(id) {
      makers.get(id)?.dispose?.();
      loading.delete(id);
      makers.delete(id);
    },
    apply(item, id) {
      const make = makers.get(id);
      const visibleId = make ? id : 'potato';
      if (item.ornamentId === visibleId) return;
      if (item.replacement) item.group.remove(item.replacement);
      item.ornamentId = visibleId;
      item.model.visible = item.face.visible = !make;
      if (make) {
        const { model, tieY, tieX = 0, info } = make(item.index);
        item.replacement = model;
        item.tie.position.set(tieX, tieY, 0);
        item.info = info;
        item.group.add(model);
      } else {
        item.replacement = undefined;
        item.tie.position.set(0.024, 0.38, -0.018);
        item.info = null;
      }
    },
  };
}
