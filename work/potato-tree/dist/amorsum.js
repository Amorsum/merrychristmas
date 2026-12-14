// Amorsum ("amo ergo sum") personal monogram, 3D medallion artwork, watermark & live 60fps transition.

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const prog = (t, t0, t1) => (t1 <= t0 ? (t >= t1 ? 1 : 0) : clamp01((t - t0) / (t1 - t0)));
const easeOutCubic = (x) => 1 - (1 - x) ** 3;
const easeOutQuart = (x) => 1 - (1 - x) ** 4;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2);
const easeOutBack = (x, s = 1.45) => {
  const x1 = x - 1;
  return 1 + (s + 1) * x1 ** 3 + s * x1 ** 2;
};

function sampleLine(p0, p1, n = 36) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    pts.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
  }
  return pts;
}

function sampleCubic(p0, p1, p2, p3, n = 56) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const mt = 1 - t;
    const x = mt ** 3 * p0[0] + 3 * mt ** 2 * t * p1[0] + 3 * mt * t ** 2 * p2[0] + t ** 3 * p3[0];
    const y = mt ** 3 * p0[1] + 3 * mt ** 2 * t * p1[1] + 3 * mt * t ** 2 * p2[1] + t ** 3 * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

function resample(pts, count = 120) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  const total = cum[cum.length - 1] || 1;
  const out = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / (count - 1)) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    out.push([
      pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f,
      pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f,
    ]);
  }
  return out;
}

// Master AS Heart-Loop geometry on 200x200 viewBox (exact match to amorsum-logo-dark.svg).
const MASTER_A = resample(
  [
    ...sampleLine([38, 150], [65, 62], 42),
    ...sampleCubic([65, 62], [71, 42], [89, 42], [96, 61], 56),
    ...sampleLine([96, 61], [114, 122], 42),
  ],
  120,
);

const MASTER_S = resample(
  [
    ...sampleCubic([154, 62], [146, 42], [116, 42], [103, 62], 50),
    ...sampleCubic([103, 62], [96, 73], [103, 88], [126, 97], 50),
    ...sampleCubic([126, 97], [150, 106], [162, 122], [153, 140], 50),
    ...sampleCubic([153, 140], [144, 156], [115, 156], [100, 144], 50),
  ],
  120,
);

// Upright letter skeletons used at the mid-flight morph handoff.
const START_A = resample(
  [...sampleLine([0, 1], [0.48, 0], 45), ...sampleLine([0.48, 0], [0.96, 1], 45)],
  120,
);
const START_S = resample(
  [
    ...sampleCubic([0.92, 0.2], [0.8, 0.0], [0.22, 0.0], [0.12, 0.24], 40),
    ...sampleCubic([0.12, 0.24], [0.05, 0.44], [0.28, 0.5], [0.54, 0.55], 40),
    ...sampleCubic([0.54, 0.55], [0.84, 0.62], [0.96, 0.78], [0.84, 0.94], 40),
    ...sampleCubic([0.84, 0.94], [0.68, 1.04], [0.24, 1.02], [0.08, 0.86], 40),
  ],
  120,
);

export function drawAmorsumMark(ctx, cx, cy, size, options = {}) {
  const { fg = '#F3EFE6', accent = '#C85A4B', strokeWidth = 7.4, dotScale = 1 } = options;
  const s = size / 200;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(s, s);
  ctx.strokeStyle = fg;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Path A
  ctx.beginPath();
  ctx.moveTo(38, 150);
  ctx.lineTo(65, 62);
  ctx.bezierCurveTo(71, 42, 89, 42, 96, 61);
  ctx.lineTo(114, 122);
  ctx.stroke();
  // Path S
  ctx.beginPath();
  ctx.moveTo(154, 62);
  ctx.bezierCurveTo(146, 42, 116, 42, 103, 62);
  ctx.bezierCurveTo(96, 73, 103, 88, 126, 97);
  ctx.bezierCurveTo(150, 106, 162, 122, 153, 140);
  ctx.bezierCurveTo(144, 156, 115, 156, 100, 144);
  ctx.stroke();
  // Terracotta heart dot
  if (dotScale > 0.01) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(76.5, 114, 5.8 * dotScale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPolyline(ctx, pts, color, width, alpha) {
  if (alpha <= 0.005 || pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

export function createAmorsumEasterEgg({ onFinish }) {
  const overlay = document.getElementById('amorsum-stage');
  const canvas = document.getElementById('amorsum-canvas');
  const badgeNote = document.getElementById('amorsum-unlock-note');
  if (!overlay || !canvas) return { play: () => {}, isOpen: () => false };

  const ctx = canvas.getContext('2d');
  let raf = 0;
  let running = false;
  let startMs = 0;
  let unlockedThisRun = false;
  let resolved = false;
  const duration = 4.25;

  const dustSeeds = Array.from({ length: 42 }, (_, i) => ({
    x: ((i * 73.13) % 100) / 100,
    y: ((i * 41.79) % 100) / 100,
    r: 0.9 + (i % 4) * 0.55,
    sp: 0.02 + (i % 5) * 0.009,
    ph: i * 1.17,
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    overlay.classList.remove('is-visible');
    const wasFirst = unlockedThisRun;
    setTimeout(() => {
      if (!running) overlay.hidden = true;
    }, 420);
    if (!resolved) {
      resolved = true;
      onFinish?.(wasFirst);
    }
  }

  function renderFrame(t) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const unit = Math.min(w, h);
    const logoSize = Math.max(170, Math.min(310, unit * 0.36));
    const fontSize = Math.max(40, Math.min(82, unit * 0.095));
    const serif = `"Garamond", "Cormorant Garamond", Georgia, "Times New Roman", serif`;

    // Warm dark charcoal radial vignette matching the Amorsum studio brand.
    const bg = ctx.createRadialGradient(cx, cy, unit * 0.04, cx, cy, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#1e1b18');
    bg.addColorStop(0.55, '#141311');
    bg.addColorStop(1, '#0c0b0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle floating golden starlight motes.
    for (const d of dustSeeds) {
      const px = ((d.x + Math.sin(t * 0.35 + d.ph) * 0.02) % 1) * w;
      const py = ((d.y - t * d.sp + 1) % 1) * h;
      const tw = 0.22 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2.4 + d.ph));
      ctx.fillStyle = `rgba(243, 224, 194, ${tw * 0.32})`;
      ctx.beginPath();
      ctx.arc(px, py, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Beat 1 & 2: Amorsum wordmark fades in, then m o r / u m exhale while A and s glide inward.
    const wordIn = easeOutCubic(prog(t, 0.08, 0.82));
    const trackEase = easeOutQuart(prog(t, 0.08, 1.05));
    const tracking = fontSize * (0.28 - 0.1 * trackEase);
    const chars = ['A', 'm', 'o', 'r', 's', 'u', 'm'];

    ctx.font = `400 ${fontSize}px ${serif}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
    let cursorX = cx - totalW / 2;
    const baseCenters = [];
    for (let i = 0; i < chars.length; i++) {
      baseCenters.push(cursorX + widths[i] / 2);
      cursorX += widths[i] + tracking;
    }

    // Letter glide timing (A = index 0, s = index 4)
    const glide = easeInOutCubic(prog(t, 0.88, 1.56));
    const morph = easeInOutCubic(prog(t, 1.48, 2.38));
    const serifFade = 1 - easeInOutCubic(prog(t, 1.32, 1.66));
    const strokeIn = easeInOutCubic(prog(t, 1.28, 1.62));
    const liftY = -logoSize * 0.09 * easeOutQuart(prog(t, 2.25, 3.05));

    // Final target bounding box for the AS monogram
    const logoCenterY = cy + liftY;
    const mapMaster = (pt) => [
      cx + ((pt[0] - 100) / 200) * logoSize,
      logoCenterY + ((pt[1] - 100) / 200) * logoSize,
    ];

    // Draw dissolving non-key letters: m, o, r, u, m
    const exhaleOrder = { 1: 0.0, 2: 0.05, 3: 0.1, 5: 0.04, 6: 0.09 };
    for (let i = 0; i < chars.length; i++) {
      if (i === 0 || i === 4) continue;
      const delay = exhaleOrder[i] || 0;
      const outP = easeOutCubic(prog(t, 0.84 + delay, 1.34 + delay));
      const alpha = wordIn * (1 - outP);
      if (alpha <= 0.005) continue;
      const driftX = (i < 4 ? -1 : 1) * outP * fontSize * 0.24;
      const driftY = -outP * fontSize * 0.18;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#F3EFE6';
      ctx.textAlign = 'center';
      ctx.fillText(chars[i], baseCenters[i] + driftX, cy + driftY);
      ctx.restore();
    }

    // Key letters A (0) and s (4) gliding to pre-morph anchor positions
    const aMidX = cx - logoSize * 0.15;
    const sMidX = cx + logoSize * 0.16;
    const aCurX = baseCenters[0] + (aMidX - baseCenters[0]) * glide;
    const sCurX = baseCenters[4] + (sMidX - baseCenters[4]) * glide;

    const keyAlpha = wordIn * serifFade;
    if (keyAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = keyAlpha;
      ctx.fillStyle = '#F3EFE6';
      ctx.textAlign = 'center';
      ctx.fillText('A', aCurX, cy);
      // s subtly scales toward uppercase S as it glides in
      ctx.save();
      const sScale = 1 + 0.18 * glide;
      ctx.translate(sCurX, cy + (1 - sScale) * fontSize * 0.08);
      ctx.scale(sScale, sScale);
      ctx.fillText('s', 0, 0);
      ctx.restore();
      ctx.restore();
    }

    // Beat 3: Point-by-point arc-length vector morph from upright A/S into the AS Heart-Loop!
    if (strokeIn > 0.005) {
      const boxH = fontSize * 0.72;
      const boxW = fontSize * 0.56;
      const aPts = [];
      const sPts = [];
      for (let i = 0; i < 120; i++) {
        const ax0 = aCurX + (START_A[i][0] - 0.48) * boxW;
        const ay0 = cy + (START_A[i][1] - 0.54) * boxH;
        const [ax1, ay1] = mapMaster(MASTER_A[i]);
        aPts.push([ax0 + (ax1 - ax0) * morph, ay0 + (ay1 - ay0) * morph]);

        const sx0 = sCurX + (START_S[i][0] - 0.5) * (boxW * 0.88);
        const sy0 = cy + (START_S[i][1] - 0.54) * boxH;
        const [sx1, sy1] = mapMaster(MASTER_S[i]);
        sPts.push([sx0 + (sx1 - sx0) * morph, sy0 + (sy1 - sy0) * morph]);
      }
      const strokeW = (logoSize / 200) * (5.2 + 2.2 * morph);
      drawPolyline(ctx, aPts, '#F3EFE6', strokeW, strokeIn);
      drawPolyline(ctx, sPts, '#F3EFE6', strokeW, strokeIn);
    }

    // Beat 4: Terracotta heartbeat dot blooms with warm radial halo + "amo ergo sum" rises beneath.
    const dotP = prog(t, 2.26, 2.74);
    if (dotP > 0) {
      const [dx, dy] = mapMaster([76.5, 114]);
      const baseR = (5.8 / 200) * logoSize;
      const pop = easeOutBack(dotP, 1.55);
      // Warm radial heartbeat aura
      const haloP = prog(t, 2.28, 3.25);
      if (haloP > 0 && haloP < 1) {
        const hr = baseR * (2.4 + 6.8 * easeOutCubic(haloP));
        const hAlpha = (1 - haloP) * 0.42;
        const halo = ctx.createRadialGradient(dx, dy, 0, dx, dy, hr);
        halo.addColorStop(0, `rgba(200, 90, 75, ${hAlpha})`);
        halo.addColorStop(0.5, `rgba(232, 136, 98, ${hAlpha * 0.35})`);
        halo.addColorStop(1, 'rgba(200, 90, 75, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(dx, dy, hr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.fillStyle = '#C85A4B';
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(0.5, baseR * pop), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const subP = easeOutCubic(prog(t, 2.55, 3.35));
    if (subP > 0.005) {
      const subSize = Math.max(13, Math.min(20, logoSize * 0.072));
      const subY = logoCenterY + logoSize * 0.48 + (1 - subP) * 14;
      ctx.save();
      ctx.globalAlpha = subP * 0.76;
      ctx.fillStyle = '#CFC7BA';
      ctx.font = `italic 400 ${subSize}px ${serif}`;
      ctx.textAlign = 'center';
      ctx.letterSpacing = `${(0.32 - 0.08 * subP).toFixed(3)}em`;
      ctx.fillText('amo ergo sum', cx, subY);
      ctx.restore();
    }

    // Gentle curtain fade out near end
    const exitP = prog(t, duration - 0.45, duration);
    if (exitP > 0) {
      overlay.style.opacity = String(1 - exitP);
    } else {
      overlay.style.opacity = '';
    }
  }

  function loop(now) {
    if (!running) return;
    const t = (now - startMs) / 1000;
    renderFrame(t);
    if (t >= duration) {
      finish();
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  overlay.addEventListener('click', finish);
  window.addEventListener('resize', () => {
    if (running) resize();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && running) {
      e.preventDefault();
      finish();
    }
  });

  return {
    isOpen: () => running,
    play(isFirstUnlock) {
      if (running) return;
      unlockedThisRun = !!isFirstUnlock;
      resolved = false;
      running = true;
      overlay.hidden = false;
      overlay.style.opacity = '';
      if (badgeNote) {
        badgeNote.textContent = isFirstUnlock
          ? '✦ 已解锁限定挂件「Amorsum 心环」· 轻点跳过'
          : 'Amorsum · 我爱故我在 · 轻点返回';
      }
      resize();
      startMs = performance.now();
      requestAnimationFrame(() => overlay.classList.add('is-visible'));
      raf = requestAnimationFrame(loop);
    },
  };
}
