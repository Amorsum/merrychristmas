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
  map.anisotropy = 4;
  return map;
}

export function makeGlowMap() {
  return texture(128, (ctx, size) => {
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
  return texture(512, (ctx, size) => {
    const random = rng(3387);
    ctx.fillStyle = '#d8944d';
    ctx.fillRect(0, 0, size, size);
    const k = size / 256;
    for (let i = 0; i < 6200; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = (0.3 + random() ** 3 * 5) * k;
      ctx.fillStyle = i % 3 ? 'rgba(111,54,30,.13)' : 'rgba(255,222,153,.22)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.45, radius, random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 140; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = (0.5 + random() ** 2 * 2) * k;
      ctx.fillStyle = 'rgba(103,46,25,.48)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.5, radius, i, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function potatoFace(expression) {
  return texture(256, (ctx, size) => {
    ctx.scale(size / 128, size / 128);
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
  const body = new T.SphereGeometry(1, 28, 20);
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
      orbitMeta: null,
    };
  };
}

// Sculpted 3D formations with genuine depth, rhythm and live orbital metadata.
export function arrange(item, layout, count, elapsed = 0) {
  const i = item.index;
  const u = count > 1 ? i / (count - 1) : 0;
  const golden = i * 2.399963229728653;
  const target = item.target;
  item.orbitMeta = null;

  switch (layout) {
    case 'heart': {
      // Plush 3D volumetric heart: crisp outer silhouette + airy front/back pillowed contour.
      const shell = i % 3;
      const shellCount = Math.max(1, Math.ceil(count / 3));
      const rank = Math.floor(i / 3);
      const theta = ((rank + shell * 0.34) / shellCount) * Math.PI * 2;
      const hx = 16 * Math.sin(theta) ** 3;
      const hy =
        13 * Math.cos(theta) - 5 * Math.cos(2 * theta) - 2 * Math.cos(3 * theta) - Math.cos(4 * theta);
      const scale = shell === 0 ? 1.06 : shell === 1 ? 0.76 : 0.46;
      const zSign = shell === 0 ? Math.sin(theta * 2) * 0.18 : shell === 1 ? 0.72 : -0.68;
      const pillow = (1 - Math.abs(Math.sin(theta)) * 0.22) * zSign;
      return target.set(hx * 0.182 * scale, 4.18 + hy * 0.18 * scale, pillow);
    }

    case 'lake': {
      // Airy floating water-lantern spiral hovering over the mirror lake with clear open reflection space.
      const rNorm = Math.sqrt((i + 0.5) / Math.max(1, count));
      const radius = 0.78 + rNorm * 3.1;
      const x = Math.cos(golden) * radius;
      const z = Math.sin(golden) * radius * 0.82;
      const amphitheater = Math.max(0, -z / 2.8) * 1.12;
      const ripple = 0.26 * Math.sin(radius * 1.9 - golden * 0.35);
      const y = 0.72 + rNorm * 1.38 + amphitheater + ripple;
      return target.set(x, y, z);
    }

    case 'stars': {
      // Wide sweeping 3D tilted dual-arm spiral galaxy across the winter night sky.
      const arm = i % 2;
      const rank = Math.floor(i / 2) / Math.max(1, Math.ceil(count / 2) - 1);
      const radius = 0.58 + Math.pow(rank, 0.76) * 3.55;
      const angle = arm * Math.PI + rank * Math.PI * 2.55 + Math.sin(i * 12.7) * 0.2;
      const localX = Math.cos(angle) * radius;
      const localZ = Math.sin(angle) * radius;
      const localY = Math.sin(i * 7.3) * 0.42 * (1 - 0.3 * rank) + (rank - 0.5) * 0.64;
      const tiltX = 0.46;
      const tiltZ = -0.32;
      const y1 = localY * Math.cos(tiltX) - localZ * Math.sin(tiltX);
      const z1 = localY * Math.sin(tiltX) + localZ * Math.cos(tiltX);
      const x2 = localX * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
      const y2 = localX * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
      return target.set(x2, 4.08 + y2 * 1.08, z1 * 0.88);
    }

    case 'orbit': {
      // Wide multi-inclination armillary planetary rings that smoothly revolve around the luminous star core.
      const rings = [
        { rx: 1.45, rz: 1.28, tiltX: 0.36, tiltZ: 0.26, speed: 0.42 },
        { rx: 2.22, rz: 1.98, tiltX: -0.44, tiltZ: -0.32, speed: -0.32 },
        { rx: 2.98, rz: 2.66, tiltX: 0.54, tiltZ: -0.2, speed: 0.24 },
        { rx: 3.68, rz: 3.24, tiltX: -0.28, tiltZ: 0.46, speed: -0.18 },
      ];
      // Assign ornaments proportionally by ring circumference so density feels balanced.
      const weights = [0.15, 0.23, 0.29, 0.33];
      let ringIdx = 0;
      let acc = 0;
      for (let r = 0; r < rings.length; r++) {
        acc += weights[r];
        if (u <= acc || r === rings.length - 1) {
          ringIdx = r;
          break;
        }
      }
      const ring = rings[ringIdx];
      const startFrac = weights.slice(0, ringIdx).reduce((a, b) => a + b, 0);
      const localFrac = (u - startFrac) / weights[ringIdx];
      const baseAngle = localFrac * Math.PI * 2 + ringIdx * 0.9;
      item.orbitMeta = { ring, baseAngle };
      return orbitPosition(ring, baseAngle + elapsed * ring.speed, target);
    }

    default:
      // In tree mode the suspension system owns the position below each rail hook.
      return target;
  }
}

export function orbitPosition(ring, angle, out = new T.Vector3()) {
  const lx = Math.cos(angle) * ring.rx;
  const lz = Math.sin(angle) * ring.rz;
  const y1 = -lz * Math.sin(ring.tiltX);
  const z1 = lz * Math.cos(ring.tiltX);
  const x2 = lx * Math.cos(ring.tiltZ) - y1 * Math.sin(ring.tiltZ);
  const y2 = lx * Math.sin(ring.tiltZ) + y1 * Math.cos(ring.tiltZ);
  return out.set(x2, 3.85 + y2, z1);
}
