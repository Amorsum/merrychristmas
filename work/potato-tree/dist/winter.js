import * as T from './vendor/three.module.js';
import { rng } from './models.js';

const tau = Math.PI * 2;
// Paint a distant winter valley once per aspect ratio. Heights are fractions
// of the visible sky, so narrow screens keep the same horizon as desktop.
function valley(W, H, theme) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    rand = rng(24482);
  g.scale(H, H);
  const w = W / H,
    small = w < 1.08;
  function polygon(points, color) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  function dot(x, y, r, color) {
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.fillStyle = color;
    g.fill();
  }
  function glow(x, y, r, color) {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, color);
    f.addColorStop(1, color.slice(0, 7) + '00');
    g.fillStyle = f;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const colors = {
    ember: ['#05181e', '#0b3536', '#3d797c', '#bdd8dc'],
    mint: ['#061b1f', '#0f443f', '#409184', '#c5ede2'],
    ice: ['#07142f', '#162d54', '#547eab', '#c6d8f0'],
    rose: ['#1e112a', '#461e38', '#934c64', '#f2c3c6'],
  }[theme];
  const auroraPalette = {
    ember: ['#3fb8a626', '#ffbe731e', '#2c7e7c24'],
    mint: ['#46e0b82c', '#98f5d620', '#2b8a8426'],
    ice: ['#6ea2ff2c', '#b7a6ff22', '#4982c826'],
    rose: ['#ff7eb326', '#ffc2991e', '#8f477d28'],
  }[theme];
  const sky = g.createLinearGradient(0, 0, 0, 1);
  [0, 0.48, 0.77, 1].forEach((f, i) => sky.addColorStop(f, colors[i]));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, 1);
  // Subtle northern-night aurora ribbons across the upper sky.
  g.save();
  g.globalCompositeOperation = 'screen';
  for (let b = 0; b < 3; b++) {
    const cx = w * (0.28 + b * 0.24);
    const cy = 0.22 + (b % 2) * 0.08;
    const rx = w * (small ? 0.56 : 0.34);
    const ry = 0.14 + b * 0.025;
    g.save();
    g.translate(cx, cy);
    g.rotate(b === 1 ? -0.14 : 0.11);
    g.scale(rx, ry);
    const veil = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    veil.addColorStop(0, auroraPalette[b]);
    veil.addColorStop(0.55, auroraPalette[b].slice(0, 7) + '10');
    veil.addColorStop(1, auroraPalette[b].slice(0, 7) + '00');
    g.fillStyle = veil;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  g.restore();
  glow(w * (small ? 0.5 : 0.55), 0.38, 0.46, '#69b19d44');
  glow(w * (small ? 0.5 : 0.55), 0.12, 0.22, '#ffd9853b');
  for (let i = 0; i < Math.floor(w * 115); i++) {
    const x = rand() * w,
      y = rand() * 0.73,
      r = 0.00045 + rand() * 0.00145;
    dot(x, y, r, i % 5 === 0 ? '#fff6debb' : '#ffeac588');
    if (i % 7 === 0) {
      glow(x, y, 0.02, '#fee0ab44');
      polygon(
        [
          [x - r * 3.4, y],
          [x - r * 0.45, y - r * 0.45],
          [x, y - r * 4.4],
          [x + r * 0.45, y - r * 0.45],
          [x + r * 3.4, y],
          [x + r * 0.45, y + r * 0.45],
          [x, y + r * 4.4],
          [x - r * 0.45, y + r * 0.45],
        ],
        '#fff4d6dc',
      );
    }
  }
  function pine(x, y, h, color, snow, lights = false) {
    g.save();
    g.translate(x, y);
    g.scale(h, h);
    g.fillStyle = color;
    g.fillRect(-0.024, -0.86, 0.048, 0.86);
    for (let i = 0; i < 10; i++) {
      const top = -1 + 0.078 * i,
        bottom = top + 0.2 + rand() * 0.04;
      const span = 0.057 + i * 0.018 + rand() * 0.014;
      const sprig = [[0, top]];
      for (let j = 0; j <= 16; j++) {
        const u = j / 8 - 1;
        sprig.push([span * u, bottom - 0.046 * Math.abs(u) - rand() * 0.047]);
      }
      polygon(sprig, color);
      if (snow) {
        for (const side of [-1, 1]) {
          const m = side * span;
          polygon(
            [
              [0, top],
              [m * 0.48, top + 0.094],
              [m * 0.4, top + 0.084],
              [m, top + 0.158],
              [m * 0.58, top + 0.139],
              [m * 0.7, top + 0.159],
              [0, top + 0.08],
            ],
            snow,
          );
        }
      }
    }
    if (lights)
      for (let i = 0; i < 26; i++) {
        const dy = rand() * 0.72 + 0.12,
          dx = (rand() - 0.5) * dy * 0.42;
        glow(dx, dy - 1, 0.052, '#ffb03083');
        dot(dx, dy - 1, 0.0065, i % 4 ? '#ffda93' : '#ff7360');
      }
    g.restore();
  }
  for (let l = 0; l < 3; l++) {
    const y = 0.825 + l * 0.024;
    for (let x = -0.08; x < w + 0.1; x += 0.01 + rand() * 0.025) {
      const rise = 0.038 * Math.cos(x * 6 + l) - 0.085 * Math.pow(Math.abs(x / w - 0.5) * 2, 2);
      pine(x, y + rise, 0.07 + rand() * (0.085 + l * 0.032), ['#356267', '#1a4750', '#12353d'][l]);
    }
    polygon(
      [
        [0, y - 0.035],
        [w * 0.3, y + 0.025],
        [w * 0.78, y],
        [w, y - 0.042],
        [w, 1],
        [0, 1],
      ],
      ['#356267', '#1a4750', '#12353d'][l],
    );
  }
  const snow = g.createLinearGradient(0, 0.79, 0, 1);
  snow.addColorStop(0, '#91b9be');
  snow.addColorStop(0.48, '#568493');
  snow.addColorStop(1, '#193c4b');
  g.beginPath();
  g.moveTo(0, 0.783);
  g.bezierCurveTo(w * 0.3, 0.852, w * 0.64, 0.873, w, 0.783);
  g.lineTo(w, 1);
  g.lineTo(0, 1);
  g.fillStyle = snow;
  g.fill();
  function cabin(x, y, s) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.fillStyle = '#58372e';
    g.fillRect(0.18, -0.69, 0.6, 0.69);
    polygon(
      [
        [-0.45, 0],
        [-0.45, -0.52],
        [-0.04, -0.94],
        [0.38, -0.52],
        [0.38, 0],
      ],
      '#351f22',
    );
    g.fillStyle = '#452c2d';
    g.fillRect(0.52, -1.03, 0.106, 0.43);
    g.fillStyle = '#c8e0e2';
    g.fillRect(0.5, -1.05, 0.15, 0.045);
    polygon(
      [
        [-0.06, -0.98],
        [0.46, -0.98],
        [0.94, -0.52],
        [0.37, -0.52],
      ],
      '#8dacbe',
    );
    polygon(
      [
        [-0.58, -0.49],
        [-0.04, -1.03],
        [0.51, -0.49],
        [0.43, -0.46],
        [-0.04, -0.91],
        [-0.5, -0.46],
      ],
      '#dbe6e6',
    );
    for (const a of [-0.32, 0.075, 0.48]) {
      glow(a + 0.075, -0.27, 0.31, '#ffa63a90');
      g.fillStyle = '#ffda7e';
      for (let i = 0; i < 4; i++)
        g.fillRect(a + (i % 2) * 0.08, -0.38 + Math.floor(i / 2) * 0.12, 0.061, 0.097);
    }
    dot(-0.04, -0.62, 0.063, '#ffe4a3');
    glow(-0.04, -0.62, 0.16, '#ffac3988');
    g.restore();
    glow(x, y, s * 0.6, '#ffa9593d');
  }
  if (!small) {
    cabin(w * 0.18, 0.83, 0.087);
    cabin(w * 0.86, 0.836, 0.113);
    pine(w * 0.105, 0.874, 0.254, '#0e3037', '#acc9cc9a', true);
    pine(w * 0.93, 0.875, 0.31, '#0e2c32', '#a1c1c5ad', true);
  }
  for (const side of [0, 1]) {
    for (let i = 0; i < 4; i++) {
      const d = (i * 0.044 + 0.005) * (small ? 0.52 : 1);
      pine(
        side ? w - d : d,
        0.89 + i * 0.006,
        (0.39 - i * 0.064) * (small ? 0.69 : 1),
        '#06252a',
        '#93b7be9a',
        i === 1 || i === 3,
      );
    }
  }
  // Foreground drift and softly lit clearing.
  g.fillStyle = '#9dc4cd70';
  g.beginPath();
  g.moveTo(0, 0.924);
  g.quadraticCurveTo(w * 0.59, 0.813, w, 0.927);
  g.lineTo(w, 1);
  g.lineTo(0, 1);
  g.fill();
  glow(w * (small ? 0.5 : 0.54), 0.9, small ? 0.26 : 0.28, '#ffe0a828');
  const shade = g.createLinearGradient(0, 0.88, 0, 1);
  shade.addColorStop(0, '#08232c00');
  shade.addColorStop(1, '#04191ff2');
  g.fillStyle = shade;
  g.fillRect(0, 0.88, w, 0.12);
  for (let i = 0; i < 340 * w; i++) dot(rand() * w, 0.87 + rand() * 0.13, rand() * 0.0015, '#e8f1ff5c');
  if (!small) glow(0.06, 0.43, 0.56, '#02131688');
  // A swept bough and a garland of filament lights at each upper corner, framing the floating top bar.
  for (const right of [false, true]) {
    g.save();
    if (right) {
      g.translate(w, 0);
      g.scale(-1, 1);
    }
    const reach = w * (small ? 0.32 : right ? 0.275 : 0.335),
      sag = small ? 0.022 : 0.072;
    const at = (f) => -0.018 + sag * Math.sin(Math.PI * (f * 0.96 + 0.16)) + 0.024 * (1 - f);
    g.beginPath();
    for (let i = 0; i <= 100; i++) g.lineTo((i * reach) / 100, at(i / 100));
    g.strokeStyle = '#5e462a';
    g.lineWidth = 0.0026;
    g.stroke();
    for (let i = 0; i < Math.floor(reach * 320); i++) {
      const f = rand(),
        x = f * reach,
        y = (1 - f) * 0.036 - 0.016;
      g.save();
      g.translate(x, y);
      g.rotate(rand() * 2.2 - 0.75);
      g.scale(1, (1 - f) * 0.54 + 0.52);
      for (let j = 0; j < 9; j++) {
        const dx = (rand() - 0.5) * 0.03;
        g.beginPath();
        g.moveTo(0, 0.004 * j);
        g.lineTo(dx, 0.029 + 0.004 * j + rand() * 0.016);
        g.strokeStyle = ['#194938', '#0b2e25', '#316045', '#143e2b'][j % 4];
        g.lineWidth = 0.0015;
        g.stroke();
      }
      g.restore();
    }
    // Delicate crimson holly berries tucked along the pine boughs.
    for (let i = 0; i < Math.max(4, Math.floor(reach * 24)); i++) {
      const f = 0.06 + rand() * 0.78;
      const bx = f * reach;
      const by = (1 - f) * 0.03 + rand() * 0.022;
      dot(bx, by, 0.0036, '#b82436');
      dot(bx - 0.001, by - 0.001, 0.0013, '#ff9aa4');
    }
    const bulbs = Math.max(5, Math.floor(reach / 0.046));
    for (let i = 0; i < bulbs; i++) {
      const f = (i + 0.34) / bulbs,
        x = reach * f,
        y = at(f) + 0.005;
      const red = i % 4 === 2;
      glow(x, y, 0.048, red ? '#ff382688' : '#ffbc389e');
      glow(x, y, 0.017, red ? '#ff5c3ab8' : '#ffd264da');
      dot(x, y, 0.0056, red ? '#ff7864' : '#fff3b0');
      dot(x - 0.001, y - 0.001, 0.0028, '#fff7d6');
    }
    g.restore();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function winter(scene) {
  let map,
    key,
    elapsed = 0;
  const rand = rng(2584);
  const snow = new T.BufferGeometry(),
    seeds = [];
  for (let i = 0; i < 1700; i++) seeds.push(rand(), rand(), rand());
  snow.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
  const uniforms = { time: { value: 0 }, height: { value: 800 }, wind: { value: 0 }, aspect: { value: 1 } };
  const flakes = new T.Points(
    snow,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      vertexShader: `
    uniform float time,height,wind,aspect;
    varying float fade;
    void main(){
      float d=position.z*position.z;
      float t=time*(.043+.104*d);
      float v=fract(position.y-t);
      float x=fract(position.x+(.023*sin(2.*time+31.*position.y)+.028*sin(time*.44+position.z*37.)+time*.006+wind)/aspect);
      gl_Position=vec4(x*2.-1.,v*2.-1.,mix(.999,.982,d),1.);
      gl_PointSize=max(1.3,(.0021+.007*d*d)*height);
      fade=(.38+.55*position.z)*smoothstep(0.,.11,v)*smoothstep(0.,.055,1.-v);
    }`,
      fragmentShader: `
      varying float fade;
      void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.93,.98,1.,(1.-smoothstep(.09,.5,r))*fade);}
    `,
    }),
  );
  flakes.frustumCulled = false;
  flakes.renderOrder = 5;
  scene.add(flakes);
  // A twisted strip of foil, lit on both sides. One instanced draw for all streamers.
  const strip = new T.PlaneGeometry(1, 1, 1, 26);
  const pos = strip.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      a = y * 8.5,
      edge = pos.getX(i) * 0.155;
    pos.setXYZ(i, Math.sin(a) * 0.089 + edge * Math.cos(a), y, Math.cos(a) * 0.08 - edge * Math.sin(a));
  }
  strip.computeVertexNormals();
  const foil = new T.InstancedMesh(
    strip,
    new T.MeshStandardMaterial({ roughness: 0.37, metalness: 0.38, side: T.DoubleSide }),
    66,
  );
  foil.frustumCulled = false;
  scene.add(foil);
  const pivot = new T.Object3D(),
    colors = [0xdf1734, 0xffc555, 0xf9e2a3, 0x12976e, 0xd5283a];
  const drops = Array.from({ length: 66 }, (_, i) => {
    foil.setColorAt(i, new T.Color(colors[i % colors.length]));
    return {
      u: rand(),
      v: rand(),
      depth: rand(),
      angle: rand() * tau,
      size: 0.21 + rand() ** 2 * 0.39,
      speed: 0.058 + 0.083 * rand(),
    };
  });
  return (camera, state, stage, delta, scale) => {
    const aspect = camera.aspect;
    const next = aspect.toFixed(4) + state.palette;
    if (next !== key) {
      key = next;
      const h = Math.min(2200, Math.max(1200, Math.round(stage.clientHeight * scale)), 3400 / aspect);
      map?.dispose();
      map = valley(Math.round(aspect * h), Math.round(h), state.palette);
      map.anisotropy = 4;
      scene.background = map;
    }
    const density = state.weather === 'off' ? 0 : state.weather === 'full' ? 1.9 : 1;
    flakes.visible = foil.visible = density > 0;
    if (!density) return;
    elapsed += delta * (state.motion > 0.01 ? 0.7 + 0.65 * state.motion : 0);
    uniforms.time.value = elapsed;
    if (state.breeze && state.motion > 0.01) uniforms.wind.value += 0.022 * delta;
    uniforms.height.value = stage.clientHeight * scale;
    uniforms.aspect.value = aspect;
    snow.setDrawRange(0, Math.min(1700, Math.round(340 * density * aspect)));
    foil.count = Math.min(66, Math.round(20 * aspect * density));
    for (let i = 0; i < foil.count; i++) {
      const { u, v, depth, angle, size, speed } = drops[i];
      const t = elapsed * speed + v,
        phase = angle + elapsed * 1.5;
      const x = (u < 0.5 ? -1 : 1) * (0.38 + Math.abs(u - 0.5) * 1.26);
      const y = 1.17 - 2.36 * (t % 1);
      const z = depth * 8 - 5;
      const span = (camera.position.z - z) * Math.tan((camera.fov * Math.PI) / 360);
      pivot.position.set(camera.position.x + x * span * aspect + Math.sin(phase) * 0.33, 4 + y * span, z);
      pivot.rotation.set(0.38 * Math.sin(phase), angle + elapsed * 2.13, 0.65 * Math.cos(phase) + angle);
      pivot.scale.setScalar(size);
      pivot.updateMatrix();
      foil.setMatrixAt(i, pivot.matrix);
    }
    foil.instanceMatrix.needsUpdate = true;
  };
}
