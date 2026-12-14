import { winter } from './winter.js';
import { createSuspension, ready } from './suspension.js';
import { openLibrary } from './ornament-library.js';
import * as T from './vendor/three.module.js';
import { arrange, buildPotatoes, orbitPosition, texture } from './models.js';
import { buildScenery } from './scenery.js';
import { connectControls, palettes } from './controls.js';
import { connectOrnamentEditor } from './ornament-editor.js';
import { buildOrnamentModels } from './ornament-models.js';
import { createAmorsumEasterEgg } from './amorsum.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const stage = $('stage');
const rootEl = document.documentElement;
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const initialCount = 64;
const maximumCount = 128;
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
} catch {
  $('fallback').hidden = false;
  for (const button of document.querySelectorAll('button')) button.disabled = true;
  canvas.tabIndex = -1;
}
if (renderer)
  run().catch((e) => {
    console.error(e);
    $('fallback').hidden = false;
    $('fallback').textContent = '加载失败，请刷新后重试';
  });

// Additive golden stardust ribbon & burst pool for lively ornament entry animations.
function createSparkTrail(parent) {
  const max = 220;
  const positions = new Float32Array(max * 3);
  const ages = new Float32Array(max);
  const lives = new Float32Array(max);
  const sizes = new Float32Array(max);
  const velocities = Array.from({ length: max }, () => new T.Vector3());
  ages.fill(99);
  lives.fill(1);
  let cursor = 0;

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('aLife', new T.BufferAttribute(new Float32Array(max), 1));
  geo.setAttribute('aSize', new T.BufferAttribute(sizes, 1));

  const uniforms = { uColor: { value: new T.Color(0xffdfa4) } };
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      attribute float aLife, aSize;
      varying float vLife;
      void main() {
        vLife = aLife;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aLife > 0.0 ? clamp(aSize * (320.0 / max(1.5, -mv.z)), 2.0, 22.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vLife;
      void main() {
        if (vLife <= 0.005) discard;
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        float core = 1.0 - smoothstep(0.05, 0.24, r);
        float halo = exp(-7.5 * r * r);
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), core * 0.78);
        gl_FragColor = vec4(col, clamp((core * 0.92 + halo * 0.52) * vLife, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  parent.add(points);

  function spawn(pos, vel, life = 0.55, size = 0.32) {
    const i = cursor;
    cursor = (cursor + 1) % max;
    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;
    velocities[i].copy(vel);
    ages[i] = 0;
    lives[i] = life;
    sizes[i] = size;
  }

  const tmpVel = new T.Vector3();
  return {
    setColor(hex) {
      uniforms.uColor.value.setHex(hex);
    },
    emit(pos, spread = 0.25, count = 1, size = 0.3) {
      for (let k = 0; k < count; k++) {
        tmpVel.set(
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.35) * spread,
          (Math.random() - 0.5) * spread,
        );
        spawn(pos, tmpVel, 0.38 + Math.random() * 0.36, size * (0.7 + Math.random() * 0.65));
      }
    },
    burst(pos, count = 14) {
      for (let k = 0; k < count; k++) {
        const a = Math.random() * Math.PI * 2;
        const elev = (Math.random() - 0.35) * 1.4;
        const sp = 0.45 + Math.random() * 1.05;
        tmpVel.set(Math.cos(a) * sp, elev * sp, Math.sin(a) * sp);
        spawn(pos, tmpVel, 0.45 + Math.random() * 0.42, 0.34 + Math.random() * 0.28);
      }
    },
    step(dt) {
      const lifeAttr = geo.attributes.aLife;
      const posAttr = geo.attributes.position;
      const sizeAttr = geo.attributes.aSize;
      let any = false;
      for (let i = 0; i < max; i++) {
        if (ages[i] >= lives[i]) {
          lifeAttr.array[i] = 0;
          continue;
        }
        any = true;
        ages[i] += dt;
        const remain = Math.max(0, 1 - ages[i] / lives[i]);
        lifeAttr.array[i] = remain * remain;
        positions[i * 3] += velocities[i].x * dt;
        positions[i * 3 + 1] += velocities[i].y * dt;
        positions[i * 3 + 2] += velocities[i].z * dt;
        velocities[i].multiplyScalar(Math.max(0, 1 - dt * 2.4));
        velocities[i].y += dt * 0.18;
      }
      points.visible = any;
      if (any) {
        posAttr.needsUpdate = true;
        lifeAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
      }
    },
  };
}

const easeOutCubic = (x) => 1 - (1 - x) ** 3;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2);

async function run() {
  await ready;
  const scene = new T.Scene();
  const rig = new T.Group();
  scene.add(rig);
  const scenery = buildScenery(scene, rig);
  const sparks = createSparkTrail(scenery.gallery);
  const snowfall = winter(scene);
  const camera = new T.PerspectiveCamera(31, 1, 0.1, 120);
  const clock = new T.Clock();
  const potatoes = [];
  const cards = [];
  const ornamentModels = buildOrnamentModels();
  const suspension = createSuspension(scenery.gallery);
  let hung = [];
  let morphActive = false;
  let storage;
  try {
    storage = localStorage;
  } catch {}
  let controls;
  const alerts = [];
  const library = await openLibrary(storage, (t) => (controls ? controls.announce(t) : alerts.push(t)));
  await Promise.allSettled(library.images.map((a) => ornamentModels.prepare(a)));

  const createPotato = buildPotatoes();

  let elapsed = 0;
  let wave = -10;
  let rotation = 0;
  let pitch = 0;
  let cameraShift = 0;
  let cameraLift = 0;
  let distance = 15.7;
  let zoom = 1;
  let immersive = false;
  let idleTimer = 0;

  function isNarrow() {
    return stage.clientWidth <= 700;
  }

  function anyModalOpen() {
    return (
      amorsumEgg.isOpen() ||
      ornamentEditor?.isPlacing ||
      Boolean(document.querySelector('dialog[open]'))
    );
  }

  function setImmersive(next) {
    immersive = !!next;
    rootEl.dataset.immersive = immersive ? 'true' : 'false';
    const toggle = $('immersive-toggle');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(immersive));
      toggle.title = immersive ? '退出纯净观赏' : '纯净观赏';
    }
    const exitPill = $('immersive-exit');
    if (exitPill) exitPill.hidden = !immersive;
    if (!immersive) resetIdleTimer();
  }

  function resetIdleTimer() {
    clearTimeout(idleTimer);
    if (!isNarrow() || immersive || anyModalOpen()) return;
    idleTimer = setTimeout(() => {
      if (isNarrow() && !anyModalOpen() && !drag && !pinch) {
        setImmersive(true);
      }
    }, 4500);
  }

  function wakeControls() {
    if (immersive) setImmersive(false);
    else resetIdleTimer();
  }

  function setZoom(value) {
    zoom = T.MathUtils.clamp(value, 0.6, 2);
    const label = Math.round(zoom * 100) + '%';
    $('zoom-reset').textContent = label;
    $('zoom-reset').setAttribute('aria-label', '当前 ' + label + '，恢复默认视距');
    $('zoom-in').disabled = zoom >= 2;
    $('zoom-out').disabled = zoom <= 0.6;
  }
  const stepZoom = (step) => {
    resetIdleTimer();
    setZoom((Math.round(zoom * 100) + step) / 100);
  };
  $('zoom-in').onclick = () => stepZoom(10);
  $('zoom-out').onclick = () => stepZoom(-10);
  $('zoom-reset').onclick = () => {
    resetIdleTimer();
    setZoom(1);
  };
  $('immersive-toggle')?.addEventListener('click', () => setImmersive(!immersive));
  $('immersive-exit')?.addEventListener('click', () => setImmersive(false));

  // Keep the idle timer fresh whenever the user touches any HUD button or control.
  for (const selector of ['.masthead', '.control-bar', '.stage-tools', '.stage-meta']) {
    document.querySelector(selector)?.addEventListener('pointerdown', resetIdleTimer, { passive: true });
  }

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (drag) return;
      resetIdleTimer();
      const pixels =
        event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
      setZoom(zoom * Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.001)));
    },
    { passive: false },
  );

  const state = {
    shape: 'tree',
    palette: 'ember',
    weather: 'soft',
    breeze: false,
    motion: motionPreference.matches ? 0 : 0.45,
    brightness: 0.76,
    view: 'normal',
  };
  controls = connectControls({
    state,
    stage,
    canvas,
    respond,
    hangNote,
    hangPhoto,
    initialCount,
    maximumCount,
    motionPreference,
    defaultOrnament: () => library.defaultId,
    upload: (file) => ornamentEditor.upload(file, true),
  });
  if (alerts.length) controls.announce(alerts[0]);
  const ornamentEditor = connectOrnamentEditor({
    canvas,
    library,
    hangPhoto,
    models: ornamentModels,
    count: () => potatoes.length,
    changed: updateOrnaments,
    announce: controls.announce,
  });

  // Amorsum Easter egg: triggered by clicking top-left AS brand or tapping the 3D tree-top star.
  const amorsumEgg = createAmorsumEasterEgg({
    onFinish(unlockedFirstTime) {
      resetIdleTimer();
      if (!unlockedFirstTime) return;
      ornamentEditor.refresh();
      // Gift one Amorsum Heart-Loop medallion onto the tree with a golden stardust spiral flight!
      if (potatoes.length < maximumCount) {
        const idx = potatoes.length;
        add(1, false);
        library.replace(['amorsum'], idx);
        ornamentModels.apply(potatoes[idx], 'amorsum');
        updateArrangement(false);
        startDrop(potatoes[idx], 0);
        scenery.burst(1.25);
        controls.announce('已解锁「Amorsum 心环」限定挂件并挂上圣诞树');
      } else {
        // If already at 128 ornaments, bless a prominent front-facing ornament slot.
        const slot = Math.min(18, potatoes.length - 1);
        library.replace(['amorsum'], slot);
        ornamentModels.apply(potatoes[slot], 'amorsum');
        updateArrangement(false);
        startDrop(potatoes[slot], 0);
        scenery.burst(1.25);
        controls.announce('已解锁「Amorsum 心环」限定挂件');
      }
      updateCountLabel();
    },
  });

  function triggerAmorsumEgg() {
    clearTimeout(idleTimer);
    if (amorsumEgg.isOpen()) return;
    const isFirst = library.unlockAmorsum();
    controls.tone(528);
    amorsumEgg.play(isFirst);
  }

  document.querySelector('.brand')?.addEventListener('click', (event) => {
    event.preventDefault();
    triggerAmorsumEgg();
  });

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const narrow = width <= 700;
    camera.fov = narrow ? 36 : 31;
    camera.aspect = width / height;
    scenery.fitParcels(narrow);
    camera.updateProjectionMatrix();
    // Crisp high-DPI rendering across both mobile Retina and desktop screens.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(width, height, false);
    if (!narrow && immersive) setImmersive(false);
    else resetIdleTimer();
  }

  const morphQ = new T.Quaternion();
  const morphEuler = new T.Euler();
  const morphUp = new T.Vector3(0, 1, 0);

  function captureMorph(items) {
    const useMotion = state.motion > 0.01 && !motionPreference.matches;
    if (!useMotion) {
      for (const it of items) it.morph = null;
      morphActive = false;
      return;
    }
    const n = Math.max(1, items.length - 1);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const fromPos = it.group.position.clone();
      const fromQuat = it.group.quaternion.clone();
      const fromScale = it.group.scale.clone();
      const toPos = state.shape !== 'tree' && it.kind ? it.display.clone() : it.target.clone();
      const formScale = state.shape === 'tree' ? 1 : state.shape === 'heart' ? 0.8 : 0.74;
      const toScale =
        state.shape === 'tree' && it.restScale
          ? it.restScale.clone()
          : it.scale.clone().multiplyScalar(formScale);
      let toQuat;
      if (state.shape === 'tree' && it.restQ) {
        toQuat = it.restQ.clone();
      } else {
        morphEuler.set(0, (it.yaw || 0) + toPos.x * 0.08, (it.yaw || 0) * 0.25);
        toQuat = morphQ.setFromEuler(morphEuler).clone();
      }
      // Graceful bowed 3D helical midpoint so ornaments curve elegantly rather than sliding in rigid lines.
      const midPos = fromPos.clone().lerp(toPos, 0.5);
      const chord = fromPos.distanceTo(toPos);
      const radial = new T.Vector3(midPos.x, 0, midPos.z);
      if (radial.lengthSq() < 0.01) radial.set(Math.cos(i), 0, Math.sin(i));
      radial.normalize();
      const tangent = new T.Vector3().crossVectors(morphUp, radial).normalize();
      const swirl = (i % 2 === 0 ? 1 : -1) * Math.min(1.15, 0.22 + chord * 0.2);
      midPos.addScaledVector(radial, Math.min(0.85, chord * 0.14));
      midPos.addScaledVector(tangent, swirl);
      midPos.y += Math.min(0.75, 0.16 + chord * 0.1);

      it.morph = {
        fromPos,
        midPos,
        toPos,
        fromQuat,
        toQuat,
        fromScale,
        toScale,
        delay: (i / n) * 0.26,
        duration: 0.72,
        time: 0,
      };
    }
    morphActive = true;
  }

  function updateArrangement(animateMorph = false, instantScenery = false) {
    cancelDrag();
    const all = [...potatoes, ...cards];
    const tree = state.shape === 'tree';
    if (tree) {
      hung = suspension.layout(potatoes, cards);
      scenery.stringBeads(hung);
      if (!animateMorph) suspension.settle();
    } else {
      for (const item of potatoes) arrange(item, state.shape, potatoes.length, elapsed);
      for (const [i, card] of cards.entries()) {
        // Place cards gracefully in front of non-tree sculptures.
        const a = (i - (cards.length - 1) / 2) * 0.42;
        const r = state.shape === 'lake' ? 2.4 : 2.9;
        card.display.set(
          Math.sin(a) * r,
          state.shape === 'lake' ? 1.55 + (i % 3) * 0.48 : 2.35 + (i % 4) * 0.85,
          Math.cos(a) * 1.45 + 0.65,
        );
        if (!animateMorph) card.group.position.copy(card.display);
      }
    }
    if (animateMorph) {
      captureMorph(all);
      if (morphActive) {
        suspension.show(false);
        scenery.burst(0.85);
      } else {
        suspension.show(tree);
      }
    } else {
      morphActive = false;
      for (const it of all) it.morph = null;
      suspension.show(tree);
    }
    scenery.setLayout(state.shape, instantScenery);
  }

  function updateCountLabel() {
    const onlyPotatoes = potatoes.every((item) => ornamentEditor.at(item.index) === 'potato');
    const newPotato = ornamentEditor.defaultId === 'potato';
    $('ornament-unit').textContent = onlyPotatoes ? '颗土豆' : '个挂件';
    $('add-label').textContent = newPotato ? '加一颗' : '加挂件';
    $('batch').textContent = newPotato ? '添加 8 颗' : '添加 8 个挂件';
  }

  function updateOrnaments(slot, animate) {
    if (slot === null) {
      for (const item of potatoes) ornamentModels.apply(item, ornamentEditor.at(item.index));
      if (animate) wave = elapsed;
    } else {
      const item = potatoes[slot];
      if (!item) return;
      ornamentModels.apply(item, ornamentEditor.at(slot));
      if (animate) item.started = elapsed;
    }
    updateArrangement(false);
    if (animate && state.shape === 'tree' && state.motion > 0.01) {
      if (slot === null) suspension.wave();
      else suspension.tap(potatoes[slot], state.motion);
    }
    updateCountLabel();
  }

  function add(count, added) {
    const available = Math.min(count, maximumCount - potatoes.length);
    library.resize(potatoes.length + available);
    for (let i = 0; i < available; i++) {
      const item = createPotato(potatoes.length);
      item.model.userData.potato = item;
      scenery.gallery.add(item.group);
      potatoes.push(item);
      ornamentModels.apply(item, ornamentEditor.at(item.index));
    }
    updateArrangement(false);
    if (added && available) {
      potatoes.slice(-available).forEach((item, order) => startDrop(item, order));
      scenery.burst(available > 1 ? 1.15 : 0.78);
    }
    controls.setCount(potatoes.length);
    updateCountLabel();
    return available;
  }

  // Graceful 3D spiral-arc swoop entry with stardust ribbon & elastic latch swing.
  function startDrop(item, order = 0) {
    if (state.motion <= 0.01 || motionPreference.matches) return;
    const target = state.shape !== 'tree' && item.kind ? item.display : item.target;
    const baseAngle = Math.atan2(target.x, target.z);
    const sweepSign = order % 2 === 0 ? 1 : -1;
    const sweepAngle = sweepSign * (2.05 + (item.phase % 0.65));
    const startAngle = baseAngle + sweepAngle;
    const targetR = Math.max(0.55, Math.hypot(target.x, target.z));
    const startR = targetR + 1.9 + (order % 3) * 0.25;
    const startY = Math.min(8.3, target.y + 2.15 + (order % 2) * 0.45);
    const duration = item.kind ? 0.92 : 0.84;

    item.drop = {
      time: -order * 0.095,
      duration,
      startAngle,
      sweepAngle,
      startR,
      targetR,
      startY,
      sweepSign,
      sparkAcc: 0,
      lastPos: new T.Vector3(Math.sin(startAngle) * startR, startY, Math.cos(startAngle) * startR),
      velDir: new T.Vector3(),
    };
    item.group.position.copy(item.drop.lastPos);
    item.group.scale.setScalar(0.01);
  }

  const tmpDropPos = new T.Vector3();
  function advanceDrop(item, delta) {
    const drop = item.drop;
    if (!drop) return;
    drop.time += delta;
    if (drop.time < 0) {
      item.group.scale.setScalar(0.001);
      return;
    }
    const rawT = Math.min(1, drop.time / drop.duration);
    const target = state.shape !== 'tree' && item.kind ? item.display : item.target;
    const baseScale = state.shape === 'tree' && item.restScale ? item.restScale : item.scale;

    if (rawT >= 1 || state.motion <= 0.01) {
      item.drop = null;
      item.group.position.copy(target);
      item.group.scale.copy(baseScale);
      if (state.motion > 0.01) {
        sparks.burst(target, item.kind ? 10 : 14);
        if (state.shape === 'tree') {
          const impulse = drop.velDir.clone().clampLength(0.6, 2.35);
          impulse.y = Math.max(0.1, impulse.y * 0.25);
          suspension.tap(item, state.motion, impulse);
          suspension.rippleAt(item, state.motion);
        } else {
          item.started = elapsed;
        }
      }
      return;
    }

    const e = easeOutCubic(rawT);
    const angle = drop.startAngle - drop.sweepAngle * e;
    const radius = T.MathUtils.lerp(drop.startR, drop.targetR, e) + Math.sin(Math.PI * rawT) * 0.36;
    const arcLift = Math.sin(Math.PI * rawT) * (item.kind ? 0.65 : 0.42);
    const y = T.MathUtils.lerp(drop.startY, target.y, easeInOutCubic(rawT)) + arcLift;

    tmpDropPos.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    // Blend smoothly into exact target coordinates in the final 25% to prevent any snap.
    const lock = T.MathUtils.smoothstep(rawT, 0.72, 1.0);
    tmpDropPos.lerp(target, lock);

    if (delta > 0.0001) {
      drop.velDir.copy(tmpDropPos).sub(drop.lastPos).divideScalar(delta * 4.2);
    }
    drop.lastPos.copy(tmpDropPos);
    item.group.position.copy(tmpDropPos);

    // Lively bloom overshoot on scale + expressive banking/flutter along the spiral flight.
    const bloom =
      rawT < 0.78
        ? 0.36 + 0.72 * easeOutCubic(rawT / 0.78)
        : 1.08 - 0.08 * easeInOutCubic((rawT - 0.78) / 0.22);
    item.group.scale.copy(baseScale).multiplyScalar(bloom);
    const bank = Math.sin(Math.PI * rawT) * (item.kind ? 0.44 : 0.36) * drop.sweepSign;
    const spin = (1 - e) * Math.PI * 1.35 * drop.sweepSign;
    item.group.rotation.set(
      Math.sin(Math.PI * rawT) * (item.kind ? 0.28 : 0.16),
      (item.restYaw ?? item.yaw ?? 0) + spin,
      bank,
    );

    // Emit warm stardust ribbon sparks along the curve.
    drop.sparkAcc += delta;
    if (drop.sparkAcc >= 0.022) {
      drop.sparkAcc = 0;
      sparks.emit(tmpDropPos, 0.32, 2, 0.28);
    }
  }

  function removeExtras() {
    library.resize(initialCount);
    for (const item of potatoes.splice(initialCount)) {
      scenery.gallery.remove(item.group);
    }
    updateArrangement(false);
    controls.setCount(potatoes.length);
    updateCountLabel();
  }

  function respond(action, count) {
    resetIdleTimer();
    switch (action) {
      case 'add':
        return add(count, true);
      case 'reset-count':
        removeExtras();
        break;
      case 'shape':
        for (const item of [...potatoes, ...cards]) item.drop = null;
        // Gently bring camera yaw/pitch back toward canonical hero view during morph.
        rotation = 0;
        pitch = 0;
        updateArrangement(true);
        break;
      case 'palette':
        scenery.setPalette(palettes[state.palette]);
        sparks.setColor(palettes[state.palette].light[0]);
        break;
      case 'brightness':
        scenery.setBrightness(state.brightness);
        break;
      case 'wave':
        if (state.shape === 'tree' && state.motion > 0.01 && !morphActive) suspension.wave();
        wave = elapsed;
        scenery.burst(1.1);
        break;
      case 'reset':
        setZoom(1);
        for (const item of [...potatoes, ...cards]) {
          item.drop = null;
          item.morph = null;
        }
        morphActive = false;
        rotation = pitch = 0;
        wave = -10;
        for (const item of potatoes) item.started = -10;
        removeExtras();
        scenery.setPalette(palettes[state.palette]);
        sparks.setColor(palettes[state.palette].light[0]);
        scenery.setBrightness(state.brightness);
        break;
    }
  }

  function hang(map, kind, aspect, animate) {
    const priorCards = cards.filter((card) => card.kind === kind);
    if (priorCards.length >= (kind === 'note' ? 6 : 4)) {
      const old = priorCards[0];
      cards.splice(cards.indexOf(old), 1);
      scenery.gallery.remove(old.group);
      old.mesh.material.map.dispose();
      old.mesh.material.dispose();
      old.mesh.geometry.dispose();
    }
    const card = new T.Mesh(
      new T.PlaneGeometry(0.44, 0.44 / aspect),
      new T.MeshBasicMaterial({ map, side: T.DoubleSide, toneMapped: false }),
    );
    const group = new T.Group(),
      height = 0.44 / aspect;
    const tie = potatoes[0].tie.clone();
    tie.position.set(0, height / 2 + 0.025, 0);
    group.add(card, tie);
    const j = cards.length;
    const it = {
      kind,
      group,
      tie,
      mesh: card,
      height,
      phase: j * 1.1,
      target: new T.Vector3(),
      scale: new T.Vector3(1, 1, 1),
      yaw: j % 2 ? -0.24 : 0.24,
      display: new T.Vector3(
        (j % 2 ? -1 : 1) * (1 + (j % 3) * 0.33),
        2.29 + (j % 5) * 0.74,
        1.82 - (j % 3) * 0.3,
      ),
    };
    cards.push(it);
    scenery.gallery.add(group);
    updateArrangement(false);
    if (animate) startDrop(it, 0);
  }

  function hangNote(message, animate = true) {
    const map = texture(256, (ctx, size) => {
      ctx.scale(size / 128, size / 128);
      ctx.fillStyle = '#fae7c8';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#b45348';
      ctx.fillRect(0, 0, 128, 13);
      ctx.fillStyle = '#4c2a24';
      ctx.font = '17px "PingFang SC","Microsoft YaHei",sans-serif';
      const chars = Array.from(message.replace(/\s+/g, ' '));
      for (let i = 0; i < 4; i++) ctx.fillText(chars.slice(i * 6, i * 6 + 6).join(''), 12, 35 + i * 22);
    });
    hang(map, 'note', 0.91, animate);
  }

  function hangPhoto(image) {
    const aspect = T.MathUtils.clamp(image.width / image.height, 0.59, 1.68);
    const map = texture(512, (ctx, size) => {
      ctx.fillStyle = '#f6e7cc';
      ctx.fillRect(0, 0, size, size);
      const pad = Math.round(size * 0.036);
      const foot = Math.round(size * 0.068);
      const targetAspect = (aspect * (size - pad * 2)) / (size - pad - foot);
      const cropWidth = Math.min(image.width, image.height * targetAspect);
      const cropHeight = cropWidth / targetAspect;
      ctx.drawImage(
        image,
        (image.width - cropWidth) / 2,
        (image.height - cropHeight) / 2,
        cropWidth,
        cropHeight,
        pad,
        pad,
        size - pad * 2,
        size - pad - foot,
      );
    });
    hang(map, 'photo', aspect, true);
  }

  const ray = new T.Raycaster();
  const point = new T.Vector2();
  function cast(event) {
    const rect = canvas.getBoundingClientRect();
    point.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    );
    ray.setFromCamera(point, camera);
  }
  function pick(event) {
    cast(event);
    const roots = new Map();
    for (const it of potatoes) {
      if (it.drop || it.morph) continue;
      roots.set(it.replacement || it.model, it);
      roots.set(it.tie, it);
    }
    if (!ornamentEditor.isPlacing) {
      for (const it of cards) if (!it.drop && !it.morph) roots.set(it.mesh, it);
      if (state.shape === 'tree' && !morphActive) {
        roots.set(scenery.crownHit, { isCrownStar: true });
      }
    }
    for (const hit of ray.intersectObjects([...roots.keys()], true)) {
      let obj = hit.object;
      while (obj && !roots.has(obj)) obj = obj.parent;
      const it = roots.get(obj);
      if (it?.isCrownStar) return it;
      if (it && (it.tie === obj || !it.info || it.info.hit(hit.uv))) return it;
    }
  }
  function tap(it) {
    if (!it) {
      // Tapping empty sky on mobile cleanly toggles immersive mode; on desktop wakes if hidden.
      if (isNarrow() && !ornamentEditor.isPlacing) setImmersive(!immersive);
      else if (immersive) setImmersive(false);
      return;
    }
    if (it.isCrownStar) {
      triggerAmorsumEgg();
      return;
    }
    if (ornamentEditor.isPlacing) {
      if (!it.kind) ornamentEditor.placeAt(it.index);
      return;
    }
    if (it.kind === 'note') {
      $('notes-dialog').showModal();
      return;
    }
    if (state.shape === 'tree' && state.motion > 0.01 && !morphActive) suspension.tap(it, state.motion);
    it.started = elapsed;
    controls.tone(318 + ((it.index || 0) % 16) * 25);
    resetIdleTimer();
  }
  let drag;
  const touches = new Map();
  let pinch;
  function span() {
    const [a, b] = touches.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  }
  function localPoint(event) {
    cast(event);
    const hit = ray.ray.intersectPlane(drag.plane, new T.Vector3());
    return hit && rig.worldToLocal(hit);
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, event);
      if (touches.size >= 2) {
        cancelDrag();
        for (const id of touches.keys()) canvas.setPointerCapture(id);
        pinch = { span: span(), zoom };
        rootEl.dataset.interacting = 'true';
        return;
      }
    }
    if (!event.isPrimary || event.button !== 0 || drag) return;
    const it = pick(event);
    drag = { it, id: event.pointerId, x: event.clientX, y: event.clientY, rotation, pitch };
    if (
      it &&
      !it.isCrownStar &&
      state.shape === 'tree' &&
      !morphActive &&
      !ornamentEditor.isPlacing &&
      state.motion > 0.01
    ) {
      drag.plane = new T.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new T.Vector3()),
        it.group.getWorldPosition(new T.Vector3()),
      );
      const start = localPoint(event);
      drag.offset = it.group.position.clone().sub(start);
      drag.eye = rig.worldToLocal(camera.position.clone());
      drag.depth = drag.eye.distanceTo(start);
      rotation = rig.rotation.y;
    }
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (event) => {
    if (touches.has(event.pointerId)) {
      touches.set(event.pointerId, event);
      if (pinch) {
        setZoom((pinch.zoom * span()) / pinch.span);
        return;
      }
    }
    if (!drag && event.pointerType === 'mouse') {
      const hovered = pick(event);
      canvas.classList.toggle('over-ornament', !morphActive && !!hovered);
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    const d = Math.hypot(dx, dy);
    if (!drag.moved && d < (drag.plane ? 3 : 6)) return;
    drag.moved = true;
    rootEl.dataset.interacting = 'true';
    if (drag.plane) {
      const p = localPoint(event);
      if (p) {
        const lift = 0.72 * T.MathUtils.smoothstep(d, 6, 78);
        p.lerp(drag.eye, lift / drag.depth);
        suspension.drag(drag.it, p.add(drag.offset));
      }
    } else {
      rotation = drag.rotation + dx * 0.0085;
      pitch = T.MathUtils.clamp(drag.pitch + dy * 0.009, -1.4, 1.65);
    }
  });
  function cancelDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    suspension.release();
    canvas.classList.remove('dragging', 'over-ornament');
    if (!pinch) delete rootEl.dataset.interacting;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function endDrag(event) {
    if (touches.delete(event.pointerId)) {
      pinch = touches.size >= 2 ? { span: span(), zoom } : null;
      if (!pinch && !drag) delete rootEl.dataset.interacting;
    }
    if (drag?.id !== event.pointerId) return;
    const { it, moved } = drag;
    cancelDrag();
    if (moved) resetIdleTimer();
    if (event.type === 'pointerup' && !moved) tap(it);
  }
  function cancelGesture() {
    touches.clear();
    pinch = null;
    delete rootEl.dataset.interacting;
    cancelDrag();
  }
  window.addEventListener('blur', cancelGesture);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cancelGesture();
      if (immersive && !anyModalOpen()) setImmersive(false);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelGesture();
  });
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);
  const actions = {
    '+': () => stepZoom(10),
    '=': () => stepZoom(10),
    '-': () => stepZoom(-10),
    0: () => {
      resetIdleTimer();
      setZoom(1);
    },
    ArrowLeft: () => {
      rotation -= 0.2;
    },
    ArrowRight: () => {
      rotation += 0.2;
    },
    ArrowUp: () => {
      pitch = Math.min(1.65, pitch + 0.18);
    },
    ArrowDown: () => {
      pitch = Math.max(-1.4, pitch - 0.18);
    },
    Enter: controls.shake,
    ' ': controls.shake,
  };
  canvas.addEventListener('keydown', (event) => {
    const action = actions[event.key];
    if (typeof action !== 'function') return;
    event.preventDefault();
    action();
  });

  const lookAt = new T.Vector3();
  const quadA = new T.Vector3();
  const quadB = new T.Vector3();
  function stepMorph(items, delta) {
    let stillActive = false;
    for (const it of items) {
      const m = it.morph;
      if (!m) continue;
      m.time += delta;
      if (m.time < m.delay) {
        stillActive = true;
        continue;
      }
      const u = Math.min(1, (m.time - m.delay) / m.duration);
      const e = easeInOutCubic(u);
      // Quadratic Bézier interpolation along the bowed helical path.
      quadA.lerpVectors(m.fromPos, m.midPos, e);
      quadB.lerpVectors(m.midPos, m.toPos, e);
      it.group.position.lerpVectors(quadA, quadB, e);
      it.group.quaternion.slerpQuaternions(m.fromQuat, m.toQuat, e);
      it.group.scale.lerpVectors(m.fromScale, m.toScale, e);
      if (u >= 1) {
        it.morph = null;
      } else {
        stillActive = true;
      }
    }
    return stillActive;
  }

  function animate() {
    const delta = Math.min(clock.getDelta(), 0.05);
    if ($('cut').open) return;
    elapsed = clock.elapsedTime;
    const change = 1 - Math.exp(-delta * 7.6);
    const moving = state.motion > 0.01;
    const narrow = isNarrow();

    // Heroic framing: spacious breathing room above desktop control bar, majestic hero sizing on mobile.
    const baseDistance = narrow ? Math.max(17.2, (cards.length ? 11.4 : 10.2) / camera.aspect) : 16.0;
    const targetDistance = (baseDistance * (state.view === 'close' ? 0.78 : 1)) / zoom;
    distance = T.MathUtils.lerp(distance, targetDistance, moving ? change : 1);
    cameraShift = T.MathUtils.lerp(cameraShift, narrow ? 0 : -Math.min(0.86, camera.aspect * 0.44), change);
    const framing = state.shape === 'lake' ? -0.52 : 0;
    const layoutLift = narrow ? (immersive ? 0.04 : 0.2) : -0.28;
    cameraLift = T.MathUtils.lerp(cameraLift, layoutLift + framing, change);
    camera.position.set(cameraShift, 4.18 + pitch + (state.view === 'low' ? -2.18 : 0), distance);
    camera.lookAt(lookAt.set(cameraShift, 3.74 + cameraLift, 0));
    rig.rotation.y = moving ? T.MathUtils.lerp(rig.rotation.y, rotation, change) : rotation;

    const allItems = [...potatoes, ...cards];
    if (morphActive) {
      morphActive = stepMorph(allItems, delta);
      if (!morphActive && state.shape === 'tree') {
        suspension.settle();
        suspension.show(true);
        if (moving) suspension.wave();
      }
    } else if (state.shape === 'tree') {
      suspension.sync(state, delta);
      for (const item of hung) advanceDrop(item, delta);
    } else {
      const heartPulse =
        state.shape === 'heart' && moving ? 1 + 0.024 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 1.9), 3) * state.motion : 1;
      const formScale = state.shape === 'heart' ? 0.8 : 0.74;
      for (const item of potatoes) {
        const { target, group, scale, index } = item;
        if (state.shape === 'orbit' && item.orbitMeta) {
          const speedScale = moving ? 0.55 + 0.85 * state.motion : 0;
          orbitPosition(
            item.orbitMeta.ring,
            item.orbitMeta.baseAngle + elapsed * item.orbitMeta.ring.speed * speedScale,
            target,
          );
        }
        if (item.drop) group.position.copy(target);
        else {
          if (state.shape === 'heart') {
            quadA.set(target.x * heartPulse, 4.18 + (target.y - 4.18) * heartPulse, target.z * heartPulse);
            group.position.lerp(quadA, moving ? change : 1);
          } else {
            group.position.lerp(target, moving ? change : 1);
          }
        }
        const idle = moving
          ? Math.sin(elapsed * (state.breeze ? 2.4 : 1.15) + item.phase) * state.motion
          : 0;
        const hit = moving ? Math.sin(Math.PI * T.MathUtils.clamp((elapsed - item.started) / 0.66, 0, 1)) : 0;
        const pulse = moving
          ? Math.sin(
              Math.PI * T.MathUtils.clamp((elapsed - wave - (63 - Math.min(index, 63)) * 0.013) / 0.76, 0, 1),
            )
          : 0;
        const lakeBob =
          state.shape === 'lake' && moving ? Math.sin(elapsed * 1.35 + item.phase) * 0.08 * state.motion : 0;
        group.position.y +=
          (idle * (state.breeze ? 0.2 : 0.045) + lakeBob + (pulse * 0.55 + hit * 0.56) * state.motion) * change;
        group.scale.set(
          scale.x * formScale * (1 - 0.09 * hit),
          scale.y * formScale * (1 + 0.2 * hit),
          scale.z * formScale,
        );
        group.rotation.z = item.yaw * 0.28 + idle * (state.breeze ? 0.58 : 0.16) + pulse * 0.22 + hit * 0.28;
        group.rotation.y = item.yaw + target.x * 0.082 + idle * 0.12;
        advanceDrop(item, delta);
      }
      for (const [i, card] of cards.entries()) {
        card.group.position.lerp(card.display, moving ? change : 1);
        card.group.rotation.set(0, moving ? Math.sin(elapsed * 0.91 + i) * 0.2 : 0, i % 2 ? 0.14 : -0.14);
        advanceDrop(card, delta);
      }
    }

    sparks.step(delta);
    const musicPlaying = document.documentElement.dataset.music === 'playing';
    scenery.animate(elapsed, delta, state.motion, musicPlaying);
    snowfall(camera, state, stage, delta, renderer.getPixelRatio());
    renderer.render(scene, camera);
  }

  add(library.count, false);
  for (const message of controls.notes) hangNote(message, false);
  scenery.setLayout(state.shape, true);
  scenery.setPalette(palettes.ember);
  sparks.setColor(palettes.ember.light[0]);
  scenery.setBrightness(state.brightness);
  new ResizeObserver(resize).observe(stage);
  resize();
  renderer.setAnimationLoop(animate);
}
