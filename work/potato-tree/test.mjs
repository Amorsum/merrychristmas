import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { ready, createSuspension } from './dist/suspension.js';
import * as T from './dist/vendor/three.module.js';
import { distribute, slots, rail } from './dist/slots.js';
import { openLibrary } from './dist/ornament-library.js';
await ready;
const storage = { getItem: () => JSON.stringify({ whole: 'star', slots: { 17: 'bauble' } }) };
let lib = await openLibrary(storage);
assert.equal(lib.at(17), 'bauble');
for (let k = 1; k <= 8; k++)
  for (let n = 64; n <= 128; n++) {
    const ids = Array.from({ length: k }, (_, i) => String(i));
    const assignments = distribute(ids, n);
    ids.forEach((id, i) =>
      assert.equal(assignments.filter((x) => x === id).length, Math.floor(n / k) + (i < n % k ? 1 : 0)),
    );
  }
lib.replace(['a', 'b', 'c'], null);
lib.resize(65);
assert.equal(lib.at(64), 'b');
lib.replace(['star'], 6);
lib.resize(128);
lib = await openLibrary(storage);
assert.equal(lib.count, 128);
assert.equal(lib.at(6), 'star');
await lib.remove('b');
assert.equal(lib.affected('b'), 0);
lib.resize(64);
assert.equal(lib.at(6), 'star');
console.log('Migration, assignment, refill and persistence OK');
await lib.add([{ id: 'photo-1' }]);
lib.replace(['photo-1', 'bauble'], null);
lib.replace(['star'], 6);
const assignments = Array.from({ length: lib.count }, (_, i) => lib.at(i));
await lib.add([{ id: 'photo-2', mask: 'selection' }], 'photo-1');
lib = await openLibrary(storage);
assert.deepEqual(lib.ids, ['photo-2', 'bauble']);
assert.deepEqual(lib.images, [{ id: 'photo-2', mask: 'selection' }]);
assignments.forEach((id, i) => assert.equal(lib.at(i), id === 'photo-1' ? 'photo-2' : id));
console.log('Editing a shared image preserves mixed assignments and single-slot overrides');
for (let n = 64; n <= 128; n++)
  for (let cards = 0; cards <= 10; cards++) {
    const locations = slots(n, cards);
    assert.equal(new Set(locations.map((x) => x.index)).size, n + cards);
    for (const slot of locations) {
      assert.equal(slot.point, rail[slot.index]);
      assert.ok(slot.scale > 0.48);
    }
  }
for (const end of [rail[0], rail.at(-1)]) assert.ok(Math.hypot(end.x, end.z) < 0.118);
console.log('715 layouts: all hooks on the rail, both ends inside the mast collars');
const make = (i, kind) => ({
  group: new T.Group(),
  target: new T.Vector3(),
  scale: new T.Vector3(1.1, 1.19, 1.04),
  tie: { position: new T.Vector3(0.024, 0.38, -0.018) },
  kind,
  height: 0.73,
  yaw: 0.32,
  ornamentId: 'potato',
});
for (const n of [64, 128]) {
  const engine = createSuspension(new T.Group());
  const all = engine.layout(
    Array.from({ length: n }, (_, i) => make(i)),
    Array.from({ length: 10 }, (_, i) => make(i, i < 6 ? 'note' : 'photo')),
  );
  engine.settle();
  let err = 0,
    last = 0;
  for (let frame = 0; frame < 780; frame++) {
    if (frame < 200 && frame % 36 === 0) engine.wave();
    if (frame === 20) engine.drag(all[2], new T.Vector3(1, 6, 1));
    if (frame === 65) engine.release();
    engine.sync({ motion: 0.99, breeze: frame < 200 }, 1 / 60);
    for (const it of all) {
      const p = it.hook.clone().applyQuaternion(it.group.quaternion).add(it.group.position);
      assert.ok(it.anchor.distanceTo(rail[it.railIndex]) < 1e-6);
      if (it.joint) assert.ok(it.anchor.distanceTo(it.joint.anchor1()) < 1e-5);
      const dist = p.distanceTo(it.anchor) - it.length;
      if (it.joint) err = Math.max(err, dist);
      else assert.ok(dist < 3.6);
      if (frame > 350) assert.ok(it.joint);
      if (frame > 720) last = Math.max(last, dist);
      assert.ok(Number.isFinite(dist));
    }
  }
  console.log(n, { err, last, sleep: all.filter((x) => x.body.isSleeping()).length });
  assert.ok(last < 0.03 && err < 0.12);
  engine.dispose();
}

// Exercise a stationary hold, a fast flick, and a second grab during recovery.
for (const n of [64, 128]) {
  const root = new T.Group();
  const sim = createSuspension(root);
  const items = sim.layout(
    Array.from({ length: n }, (_, i) => make(i)),
    [],
  );
  sim.settle();
  const it = items.at(-1);
  assert.equal(root.children[0].count, 4 * n);
  const step = (n) => {
    for (let i = 0; i < n; i++) sim.sync({ motion: 0.45, breeze: false }, 1 / 60);
  };
  const pull = new T.Vector3(1.68, 0.65, 0.7);
  sim.drag(it, it.target.clone().add(pull));
  step(30);
  const x = () => it.group.position.x - it.target.x;
  assert.ok(x() > 1.5 && x() < 1.75);
  sim.release();
  step(34);
  assert.ok(x() < -0.15);
  sim.drag(it, it.target.clone().sub(pull));
  step(10);
  sim.release();
  step(300);
  assert.ok(it.joint && it.group.position.distanceTo(it.target) < 0.06);
  sim.drag(it, it.target.clone().add(pull));
  sim.release();
  step(10);
  assert.ok(x() > 0.1);
  step(300);
  assert.ok(it.joint && it.group.position.distanceTo(it.target) < 0.06);
  assert.equal(root.children[0].count, 4 * n);
  console.log(n, 'hold, overshoot, re-grab, flick and resting threads OK');
  sim.dispose();
}
