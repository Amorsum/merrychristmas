import * as T from './vendor/three.module.js';

export function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

export function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function makeGlowMap() {
  return texture(96, (ctx, size) => {
    const mid = size / 2;
    const fade = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
    for (const [at, alpha] of [
      [0, 1],
      [0.09, 0.92],
      [0.22, 0.44],
      [0.48, 0.12],
      [1, 0],
    ]) {
      fade.addColorStop(at, 'rgba(255,255,255,' + alpha + ')');
    }
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
  });
}

function potatoSkin() {
  return texture(256, (ctx, size) => {
    const random = rng(3387);
    ctx.fillStyle = '#d8944d';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4900; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 0.3 + random() ** 3 * 5;
      ctx.fillStyle = i % 3 ? 'rgba(111,54,30,.14)' : 'rgba(255,222,153,.24)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.45, radius, random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 122; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 0.5 + random() ** 2 * 2;
      ctx.fillStyle = 'rgba(103,46,25,.5)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.5, radius, i, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function potatoFace(expression) {
  return texture(128, (ctx) => {
    for (const x of [27, 101]) {
      const blush = ctx.createRadialGradient(x, 72, 0, x, 72, 14);
      blush.addColorStop(0, 'rgba(224,97,75,.9)');
      blush.addColorStop(1, 'rgba(240,107,91,0)');
      ctx.fillStyle = blush;
      ctx.fillRect(x - 14, 58, 28, 28);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#442419';
    for (const x of [39, 89]) {
      ctx.beginPath();
      if (expression === 2) {
        ctx.moveTo(x - 7, 58);
        ctx.quadraticCurveTo(x, 65, x + 7, 58);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#39241b';
        ctx.ellipse(x, 55, 6.8, 8.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff0c9';
        ctx.beginPath();
        ctx.arc(x - 1.9, 52, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.beginPath();
    if (expression === 1) {
      ctx.fillStyle = '#442419';
      ctx.moveTo(55, 66);
      ctx.quadraticCurveTo(64, 70, 73, 66);
      ctx.quadraticCurveTo(64, 92, 55, 66);
      ctx.fill();
    } else {
      ctx.moveTo(56, 70);
      ctx.quadraticCurveTo(64, 80, 72, 70);
      ctx.stroke();
    }
  });
}

export function buildPotatoes() {
  const skin = potatoSkin();
  const colors = [0xffffff, 0xf5dab5, 0xffe8cb, 0xfff1c7, 0xffdbaf, 0xe4c2a1];
  const skins = colors.map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        map: skin,
        bumpMap: skin,
        bumpScale: 0.017,
        roughness: 0.72,
        metalness: 0.025,
      }),
  );
  const faces = [0, 1, 2].map(
    (expression) =>
      new T.MeshBasicMaterial({
        map: potatoFace(expression),
        transparent: true,
        depthWrite: false,
        alphaTest: 0.01,
        toneMapped: false,
      }),
  );
  const loop = new T.TorusGeometry(0.044, 0.009, 6, 15);
  const gold = new T.MeshStandardMaterial({
    color: 0xffc781,
    roughness: 0.32,
    metalness: 0.52,
    emissive: 0x6f351b,
    emissiveIntensity: 0.47,
  });
  const body = new T.SphereGeometry(1, 24, 18);
  const vertices = body.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const y = vertices.getY(i);
    const z = vertices.getZ(i);
    const profile = 1 + 0.043 * Math.sin(x * 5.8 + y * 2.8 - z) + 0.016 * Math.cos(y * 10.8 - x + z * 2.6);
    vertices.setXYZ(
      i,
      0.303 * x * profile * (1 - 0.13 * y) + 0.05 * y * y,
      0.357 * y * profile,
      0.269 * z * profile,
    );
  }
  body.computeVertexNormals();
  const decal = new T.PlaneGeometry(0.386, 0.32, 12, 10);
  const decalVertices = decal.getAttribute('position');
  for (let i = 0; i < decalVertices.count; i++) {
    const x = decalVertices.getX(i);
    const y = decalVertices.getY(i) + 0.03;
    const z = 0.279 * Math.sqrt(Math.max(0.01, 1 - (x / 0.303) ** 2 - (y / 0.357) ** 2)) + 0.024;
    decalVertices.setXYZ(i, x + 0.008, y, z);
  }
  return (index) => {
    const random = rng(16 + index * 93619);
    const group = new T.Group();
    const model = new T.Mesh(body, skins[index % skins.length]);
    const face = new T.Mesh(decal, faces[index % 13 === 0 ? 1 : index % 9 === 0 ? 2 : 0]);
    const tie = new T.Mesh(loop, gold);
    tie.position.set(0.024, 0.38, -0.018);
    group.add(model, face, tie);
    group.scale.set(0.9 + random() * 0.24, 0.87 + random() * 0.34, 0.88 + random() * 0.2);
    return {
      group,
      model,
      face,
      tie,
      scale: group.scale.clone(),
      index,
      yaw: (random() - 0.5) * 0.85,
      phase: random() * Math.PI * 2,
      started: -10,
      target: new T.Vector3(),
    };
  };
}

export function arrange(item, layout, count) {
  const i = item.index;
  const a = i * 2.399963;
  const target = item.target;
  switch (layout) {
    case 'heart': {
      const theta = ((Math.floor(i / 2) + (i % 2) * 0.37) * Math.PI * 2) / Math.ceil(count / 2);
      const s = i % 2 ? 0.67 : 1;
      const x = 16 * Math.sin(theta) ** 3 * 0.165 * s;
      const y =
        13 * Math.cos(theta) - 5 * Math.cos(2 * theta) - 2 * Math.cos(3 * theta) - Math.cos(4 * theta);
      return target.set(x, 4.04 + y * 0.171 * s, i % 2 ? 0.56 : -0.13);
    }
    case 'lake': {
      const radius = 1.1 + (i % 4) * 0.6;
      return target.set(
        Math.cos(a) * radius,
        1.2 + (i % 4) * 0.99 + Math.sin(a * 2) * 0.36,
        Math.sin(a) * radius,
      );
    }
    case 'stars': {
      const spread = 1.7 + (i % 8) * 0.15;
      return target.set(
        Math.sin(a) * spread + Math.sin(a * 0.53) * 0.85,
        0.72 + 6.1 * (((i * 17) % count) / count),
        Math.cos(a) * (1.12 + (i % 4) * 0.43),
      );
    }
    case 'orbit': {
      if (!i) return target.set(0, 3.8, 0.48);
      const ring = i % 4;
      const theta = (Math.floor(i / 4) / Math.ceil(count / 4)) * 2 * Math.PI + ring * 0.54;
      const radius = 0.77 + ring * 0.65;
      return target.set(
        Math.cos(theta) * radius,
        3.8 + Math.sin(theta) * (0.42 + ring * 0.62),
        Math.sin(theta + ring * 0.34) * (0.52 + ring * 0.49),
      );
    }
    default:
      // In tree mode the suspension system owns the position below each rail hook.
      return target;
  }
}
