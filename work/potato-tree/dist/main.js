import { winter } from './winter.js';
import { createSuspension, ready } from './suspension.js';
import { openLibrary } from './ornament-library.js';
import * as T from './vendor/three.module.js';
import { arrange, buildPotatoes, texture } from './models.js';
import { buildScenery } from './scenery.js';
import { connectControls, palettes } from './controls.js';
import { connectOrnamentEditor } from './ornament-editor.js';
import { buildOrnamentModels } from './ornament-models.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const stage = $('stage');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const initialCount = 64;
const maximumCount = 128;
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.23;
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

async function run() {
  await ready;
  const scene = new T.Scene();
  const rig = new T.Group();
  scene.add(rig);
  const scenery = buildScenery(scene, rig);
  const snowfall = winter(scene);
  const camera = new T.PerspectiveCamera(31, 1, 0.1, 65);
  const clock = new T.Clock();
  const potatoes = [];
  const cards = [];
  const ornamentModels = buildOrnamentModels();
  const suspension = createSuspension(scenery.gallery);
  let hung = [],
    transit = 0;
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

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    scenery.fitParcels(width <= 700);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, width < 760 ? 1.5 : 1.75));
    renderer.setSize(width, height, false);
  }

  function updateArrangement() {
    cancelDrag();
    const tree = state.shape === 'tree';
    if (tree) {
      hung = suspension.layout(potatoes, cards);
      scenery.stringBeads(hung);
      if (!transit) suspension.settle();
    } else {
      for (const item of potatoes) arrange(item, state.shape, potatoes.length);
      for (const card of cards) card.group.position.copy(card.display);
    }
    suspension.show(tree && !transit);
    scenery.setLayout(state.shape);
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
    updateArrangement();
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
      if (added) {
        item.group.position.set(0, 0.68, 3.1);
        item.started = elapsed;
      }
    }
    updateArrangement();
    if (added && available) {
      if (state.shape === 'tree')
        for (const it of potatoes.slice(-available)) suspension.tap(it, state.motion);
      scenery.burst(available > 1 ? 1.15 : 0.72);
    }
    controls.setCount(potatoes.length);
    updateCountLabel();
    return available;
  }

  function removeExtras() {
    library.resize(initialCount);
    for (const item of potatoes.splice(initialCount)) {
      scenery.gallery.remove(item.group);
    }
    controls.setCount(potatoes.length);
    updateCountLabel();
  }

  function respond(action, count) {
    switch (action) {
      case 'add':
        return add(count, true);
      case 'shape':
        transit = state.shape === 'tree' && state.motion > 0.01 ? 0.62 : 0;
        rotation = pitch = 0;
        updateArrangement();
        break;
      case 'palette':
        scenery.setPalette(palettes[state.palette]);
        break;
      case 'brightness':
        scenery.setBrightness(state.brightness);
        break;
      case 'wave':
        if (state.shape === 'tree' && state.motion > 0.01) suspension.wave();
        wave = elapsed;
        scenery.burst(1.1);
        break;
      case 'reset':
        transit = 0;
        rotation = pitch = 0;
        wave = -10;
        for (const item of potatoes) item.started = -10;
        removeExtras();
        updateArrangement();
        scenery.setPalette(palettes[state.palette]);
        scenery.setBrightness(state.brightness);
        break;
    }
  }

  function hang(map, kind, aspect) {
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
    updateArrangement();
  }

  function hangNote(message) {
    const map = texture(128, (ctx) => {
      ctx.fillStyle = '#ffd7a5';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#af6152';
      ctx.fillRect(0, 0, 128, 13);
      ctx.fillStyle = '#63352e';
      ctx.font = '17px "PingFang SC","Microsoft YaHei",sans-serif';
      const chars = Array.from(message.replace(/\s+/g, ' '));
      for (let i = 0; i < 4; i++) ctx.fillText(chars.slice(i * 6, i * 6 + 6).join(''), 12, 35 + i * 22);
    });
    hang(map, 'note', 0.91);
  }

  function hangPhoto(image) {
    const aspect = T.MathUtils.clamp(image.width / image.height, 0.59, 1.68);
    const map = texture(256, (ctx, size) => {
      ctx.fillStyle = '#f9d5a7';
      ctx.fillRect(0, 0, size, size);
      const targetAspect = (aspect * (size - 18)) / (size - 26);
      const cropWidth = Math.min(image.width, image.height * targetAspect);
      const cropHeight = cropWidth / targetAspect;
      ctx.drawImage(
        image,
        (image.width - cropWidth) / 2,
        (image.height - cropHeight) / 2,
        cropWidth,
        cropHeight,
        9,
        9,
        size - 18,
        size - 26,
      );
    });
    hang(map, 'photo', aspect);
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
      roots.set(it.replacement || it.model, it);
      roots.set(it.tie, it);
    }
    if (!ornamentEditor.isPlacing) for (const it of cards) roots.set(it.mesh, it);
    for (const hit of ray.intersectObjects([...roots.keys()], true)) {
      let obj = hit.object;
      while (obj && !roots.has(obj)) obj = obj.parent;
      const it = roots.get(obj);
      if (it && (it.tie === obj || !it.info || it.info.hit(hit.uv))) return it;
    }
  }
  function tap(it) {
    if (!it) return;
    if (ornamentEditor.isPlacing) {
      if (!it.kind) ornamentEditor.placeAt(it.index);
      return;
    }
    if (it.kind === 'note') {
      $('notes-dialog').showModal();
      return;
    }
    if (state.shape === 'tree' && state.motion > 0.01 && !transit) suspension.tap(it, state.motion);
    it.started = elapsed;
    controls.tone(318 + ((it.index || 0) % 16) * 25);
  }
  let drag;
  function localPoint(event) {
    cast(event);
    const hit = ray.ray.intersectPlane(drag.plane, new T.Vector3());
    return hit && rig.worldToLocal(hit);
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    const it = pick(event);
    drag = { it, id: event.pointerId, x: event.clientX, y: event.clientY, rotation, pitch };
    if (it && state.shape === 'tree' && !transit && !ornamentEditor.isPlacing && state.motion > 0.01) {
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
    if (!drag && event.pointerType === 'mouse') {
      canvas.classList.toggle('over-ornament', state.shape === 'tree' && !transit && !!pick(event));
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    const distance = Math.hypot(dx, dy);
    if (!drag.moved && distance < (drag.plane ? 3 : 6)) return;
    drag.moved = true;
    if (drag.plane) {
      const p = localPoint(event);
      if (p) {
        // Lift the held item toward the viewer along the pick ray as it clears its neighbours.
        const lift = 0.72 * T.MathUtils.smoothstep(distance, 6, 78);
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
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { it, moved } = drag;
    cancelDrag();
    if (event.type === 'pointerup' && !moved) tap(it);
  }
  window.addEventListener('blur', cancelDrag);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cancelDrag();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelDrag();
  });
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);
  const actions = {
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
  function animate() {
    const delta = Math.min(clock.getDelta(), 0.05);
    if ($('cut').open) return;
    elapsed = clock.elapsedTime;
    const change = 1 - Math.exp(-delta * 7.6);
    const moving = state.motion > 0.01;
    const narrow = stage.clientWidth <= 700;
    const baseDistance = narrow ? Math.max(17.5, (cards.length ? 13.8 : 12.4) / camera.aspect) : 15.7;
    distance = T.MathUtils.lerp(distance, baseDistance * (state.view === 'close' ? 0.78 : 1), change);
    cameraShift = T.MathUtils.lerp(cameraShift, narrow ? 0 : -Math.min(0.91, camera.aspect * 0.48), change);
    const framing = state.shape === 'lake' ? -0.64 : 0;
    cameraLift = T.MathUtils.lerp(cameraLift, (narrow ? 0.68 : 0) + framing, change);
    camera.position.set(cameraShift, 4.26 + pitch + (state.view === 'low' ? -2.18 : 0), distance);
    camera.lookAt(lookAt.set(cameraShift, 3.77 + cameraLift, 0));
    rig.rotation.y = moving ? T.MathUtils.lerp(rig.rotation.y, rotation, change) : rotation;
    if (state.shape === 'tree') {
      if (transit > 0) {
        for (const it of hung) {
          it.group.position.lerp(it.target, change);
          it.group.quaternion.slerp(it.restQ, change);
          it.group.scale.lerp(it.restScale, change);
        }
        transit = moving ? Math.max(0, transit - delta) : 0;
        if (!transit) {
          suspension.settle();
          suspension.show(true);
        }
      } else suspension.sync(state, delta);
    } else
      for (const item of potatoes) {
        const { target, group, scale, index } = item;
        group.position.lerp(target, moving ? change : 1);
        const idle = moving
          ? Math.sin(elapsed * (state.breeze ? 2.55 : 1.15) + item.phase) * state.motion
          : 0;
        const hit = moving ? Math.sin(Math.PI * T.MathUtils.clamp((elapsed - item.started) / 0.66, 0, 1)) : 0;
        const pulse = moving
          ? Math.sin(
              Math.PI * T.MathUtils.clamp((elapsed - wave - (63 - Math.min(index, 63)) * 0.013) / 0.76, 0, 1),
            )
          : 0;
        group.position.y +=
          (idle * (state.breeze ? 0.22 : 0.049) + (pulse * 0.58 + hit * 0.6) * state.motion) * change;
        group.scale.set(scale.x * (1 - 0.1 * hit), scale.y * (1 + 0.23 * hit), scale.z);
        group.rotation.z = item.yaw * 0.36 + idle * (state.breeze ? 0.67 : 0.18) + pulse * 0.23 + hit * 0.3;
        group.rotation.y = item.yaw + target.x * 0.082 + idle * 0.12;
      }
    if (state.shape !== 'tree')
      for (const [i, card] of cards.entries()) {
        card.group.rotation.set(0, moving ? Math.sin(elapsed * 0.91 + i) * 0.2 : 0, i % 2 ? 0.16 : -0.16);
      }
    const musicPlaying = document.documentElement.dataset.music === 'playing';
    scenery.animate(elapsed, delta, state.motion, musicPlaying);
    snowfall(camera, state, stage, delta, renderer.getPixelRatio());
    renderer.render(scene, camera);
  }

  add(library.count, false);
  for (const message of controls.notes) hangNote(message);
  scenery.setPalette(palettes.ember);
  scenery.setBrightness(state.brightness);
  new ResizeObserver(resize).observe(stage);
  resize();
  renderer.setAnimationLoop(animate);
}
