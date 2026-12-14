import * as T from './vendor/three.module.js';
import R from '@dimforge/rapier3d-compat';
import { slots } from './slots.js';
export const ready = R.init();
const V = T.Vector3,
  up = new V(0, 1, 0),
  temp = new T.Object3D(),
  axis = new V();
const xyz = (v) => new V(v.x, v.y, v.z);
const dt = 1 / 60;

// The upper end is a physical eyelet on the shared spiral.
function threads() {
  const mesh = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 6),
    new T.MeshBasicMaterial({
      color: 0xffdeb2,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      toneMapped: false,
    }),
    138 * 4,
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}
function rod(mesh, i, a, b, r) {
  axis.subVectors(b, a);
  temp.position.lerpVectors(a, b, 0.5);
  temp.scale.set(r, axis.length(), r);
  temp.quaternion.setFromUnitVectors(up, axis.normalize());
  temp.updateMatrix();
  mesh.setMatrixAt(i, temp.matrix);
}
function collider(item, scale) {
  const { ornamentId: id, info } = item;
  const { x, y, z } = scale;
  const D = R.ColliderDesc;
  const hull = (points) =>
    D.convexHull(new Float32Array(points.flatMap(([a, b, c]) => [a * x, b * y, c * z])));
  if (item.kind) return D.cuboid(0.22 * x, item.height * 0.5 * y, 0.014 * z);
  if (id === 'bauble') return D.ball(0.266 * Math.max(x, y, z));
  if (id === 'amorsum') return D.cuboid(0.27 * x, 0.27 * y, 0.045 * z);
  if (id === 'star') {
    const pts = [];
    for (let i = 0; i < 5; i++)
      for (const depth of [-0.062, 0.062]) {
        const a = (i * 2 * Math.PI) / 5;
        pts.push([0.345 * Math.sin(a), 0.345 * Math.cos(a), depth]);
      }
    return hull(pts);
  }
  if (info) return hull(info.points) || D.cuboid(0.5 * x * info.width, 0.5 * y * info.height, 0.018 * z);
  const pts = [];
  for (let j = -2; j <= 2; j++)
    for (let i = 0; i < 8; i++) {
      const r = Math.cos((j * Math.PI) / 4);
      pts.push([
        0.3 * r * Math.cos((i * Math.PI) / 4),
        0.35 * Math.sin((j * Math.PI) / 4),
        0.27 * r * Math.sin((i * Math.PI) / 4),
      ]);
    }
  return hull(pts);
}
export function createSuspension(parent) {
  const strings = threads();
  const knots = new T.InstancedMesh(
    new T.SphereGeometry(0.037, 12, 8),
    new T.MeshStandardMaterial({ color: 0xffda8b, emissive: 0x914719, roughness: 0.26, metalness: 0.58 }),
    138,
  );
  knots.frustumCulled = false;
  parent.add(strings, knots);
  let world,
    root,
    items = [],
    clock = 0,
    debt = 0,
    grab = null,
    paused = false;
  const a = new V(),
    b = new V(),
    curve = new V(),
    last = new V(),
    end = new V();
  function draw() {
    let used = 0;
    const hairline = 0.0085 - 0.0012 * T.MathUtils.smoothstep(items.length, 64, 128);
    for (const it of items) {
      if (it.drop) continue;
      const { anchor, group, hook, length } = it;
      end.copy(hook).applyQuaternion(group.quaternion).add(group.position);
      last.copy(anchor);
      // Keep the resting strand legible. Only the strand under tension gets a highlight.
      const offset = group.position.distanceTo(it.target);
      const focus = T.MathUtils.smoothstep(offset, 0, 0.55);
      const radius = hairline + focus * 0.0038;
      const slack = Math.sqrt(Math.max(0, length * length - anchor.distanceToSquared(end)));
      for (let k = 1; k <= 4; k++) {
        const t = k / 4;
        curve.lerpVectors(anchor, end, t);
        curve.y -= slack * 1.6 * t * (1 - t);
        curve.x += slack * 0.55 * t * (1 - t);
        rod(strings, used++, last, curve, radius);
        last.copy(curve);
      }
    }
    strings.count = used;
    if (used) strings.instanceMatrix.needsUpdate = true;
  }
  function layout(ornaments, cards) {
    grab = null;
    debt = 0;
    world?.free();
    world = new R.World({ x: 0, y: -9.81, z: 0 });
    world.numSolverIterations = 8;
    root = world.createRigidBody(R.RigidBodyDesc.fixed());
    world.createCollider(R.ColliderDesc.cylinder(3.5, 0.068).setTranslation(0, 3.63, 0), root);
    const locations = slots(ornaments.length, cards.length);
    items = [...ornaments, ...cards];
    knots.count = items.length;
    knots.instanceMatrix.needsUpdate = true;
    for (const [i, it] of items.entries()) {
      const { group, target, scale, tie, kind, ornamentId: id } = it;
      const { index, point, scale: size } = locations[i];
      it.railIndex = index;
      it.anchor = new V(point.x, point.y, point.z);
      it.restScale = scale.clone().multiplyScalar(size);
      it.restScale.y = Math.min(it.restScale.y, 0.82);
      it.restYaw = it.yaw * 0.52 + point.x * 0.092;
      it.restQ = new T.Quaternion().setFromAxisAngle(up, it.restYaw);
      it.hook = tie.position.clone().multiply(it.restScale);
      it.length = (0.215 + (0.035 * (i % 4)) / 3) * Math.min(1, size / 0.8);
      // Work down from the rail to the actual eyelet, including off-centre image hooks.
      target.copy(it.anchor).sub(b.copy(it.hook).applyQuaternion(it.restQ));
      target.y -= it.length;
      temp.position.copy(it.anchor);
      temp.quaternion.identity();
      temp.scale.setScalar(size);
      temp.updateMatrix();
      knots.setMatrixAt(i, temp.matrix);
      const mass =
        (kind === 'note'
          ? 0.11
          : kind
            ? 0.21
            : it.info
              ? 0.25
              : id === 'bauble'
                ? 1.35
                : id === 'star'
                  ? 0.73
                  : 1) *
        size ** 2;
      const body = (it.body = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(...target.toArray())
          .setRotation(it.restQ)
          .setLinearDamping(0.86)
          .setAngularDamping(1.25)
          .setCanSleep(true)
          .setCcdEnabled(true),
      ));
      const shape = collider(it, it.restScale).setFriction(0.46).setRestitution(0.24);
      if (it.info) {
        const com = new V(...it.info.com).multiply(it.restScale);
        const { width: w, height: h } = it.info;
        const inertia = new V(h * h + 0.002, w * w + 0.002, h * h + w * w).multiplyScalar(
          (mass * size * size) / 12,
        );
        shape.setMassProperties(mass, com, inertia, { x: 0, y: 0, z: 0, w: 1 });
      } else shape.setMass(mass);
      it.collider = world.createCollider(shape, body);
      attach(it);
      it.pulse = Infinity;
    }
    return items;
  }
  function attach(it) {
    it.collider.setCollisionGroups(0xffffffff);
    it.joint = world.createImpulseJoint(R.JointData.rope(it.length, it.anchor, it.hook), root, it.body, true);
    it.returnTime = 0;
  }

  const move = new V(),
    velocity = new V(),
    error = new V(),
    deltaQ = new T.Quaternion(),
    desiredQ = new T.Quaternion();
  // The top knot stays fixed. While pulled, replace the short inextensible
  // joint with a compliant tether. Keep the body dynamic for contacts.
  function elasticStep(it) {
    const { body, target, restQ } = it;
    const held = grab?.it === it;
    velocity.copy(body.linvel());
    move.copy(body.translation()).sub(target);
    const impulse = a;
    // Long pulls leave the shell of the tree. Let the selected ornament clear
    // the crowded interior without snagging on the mast or launching its neighbours.
    if (
      (held && grab.goal.distanceTo(target) > 0.75) ||
      (!held && it.returnTime > 0.65 && move.length() > 0.3)
    ) {
      if (it.collider.collisionGroups() !== 0) it.collider.setCollisionGroups(0);
    }
    if (held) {
      // First-order tracking keeps the grab point under the pointer without overshoot.
      const desired = error.copy(grab.goal).sub(body.translation()).multiplyScalar(30).clampLength(0, 12);
      impulse.copy(desired).sub(velocity).multiplyScalar(0.83);
    } else {
      it.returnTime += dt;
      // Softer sideways damping gives a visible overshoot. Settle the vertical
      // stretch faster to avoid bouncing like a rubber ball.
      impulse
        .set(
          -34 * move.x - 3.1 * velocity.x,
          -52 * move.y - 7.2 * velocity.y,
          -34 * move.z - 3.1 * velocity.z,
        )
        .multiplyScalar(dt);
    }
    impulse.y += 9.81 * dt;
    body.applyImpulse(impulse.multiplyScalar(body.mass()), true);

    // A restrained lean keeps faces and thin cutouts upright when dragged high.
    const axis = error.set(-move.z, 0, move.x);
    const angle = Math.min(0.42, axis.length() * 0.48);
    desiredQ.setFromAxisAngle(axis.normalize(), angle).multiply(restQ);
    deltaQ.copy(body.rotation()).invert().premultiply(desiredQ);
    b.set(deltaQ.x, deltaQ.y, deltaQ.z).multiplyScalar(deltaQ.w < 0 ? -22 : 22);
    body.setAngvel(b.clampLength(0, 5), true);
    if (!held && it.returnTime > 0.26 && move.length() < 0.065 && velocity.length() < 1.25) {
      attach(it);
    }
  }

  function release() {
    if (!grab) return;
    const { it } = grab;
    const body = it.body;
    // A flick may begin and end between adjacent physics ticks.
    velocity.copy(body.linvel());
    velocity.addScaledVector(error.copy(grab.goal).sub(body.translation()), 3);
    body.setLinvel(velocity.clampLength(0, 3.2), true);
    grab = null;
  }
  function simulate(state) {
    clock += dt;
    for (const [i, it] of items.entries()) {
      const { body, restYaw } = it;
      if (it.pulse <= clock && it.joint) {
        body.applyImpulse(
          { x: body.mass() * state.motion * 2, y: 0, z: body.mass() * state.motion * 0.59 },
          true,
        );
        it.pulse = Infinity;
      }
      if (state.breeze && it.joint) {
        const f = 0.007 * state.motion * Math.sqrt(body.mass());
        body.applyImpulse(
          { x: f * Math.sin(3 * clock + i * 0.34), y: 0, z: f * Math.cos(2.3 * clock + i * 0.11) },
          true,
        );
      }
      if (!it.joint) {
        elasticStep(it);
        continue;
      }
      if (!body.isSleeping()) {
        const q = body.rotation();
        const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
        const d = Math.sin(restYaw - yaw);
        if (Math.abs(d) > 0.015)
          body.applyTorqueImpulse(
            { x: 0, y: d * body.mass() * dt * (it.info || it.kind ? 0.34 : 0.12), z: 0 },
            false,
          );
      }
    }
    world.step();
  }
  function rest(it) {
    if (!it.joint) attach(it);
    it.group.position.copy(it.target);
    it.group.quaternion.copy(it.restQ);
    it.group.scale.copy(it.restScale);
    it.body.setTranslation(it.target, false);
    it.body.setRotation(it.restQ, false);
    it.body.sleep();
  }
  return {
    layout,
    show(value) {
      knots.visible = strings.visible = value;
      if (!value) grab = null;
    },
    sync(state, delta) {
      const moving = state.motion > 0.01;
      if (!moving) {
        if (!paused) items.forEach(rest);
        paused = true;
        grab = null;
      } else {
        paused = false;
        debt = Math.min(debt + delta, dt * 4);
        while (debt >= dt) {
          simulate(state);
          debt -= dt;
        }
        for (const it of items) {
          it.group.position.copy(it.body.translation());
          it.group.quaternion.copy(it.body.rotation());
          it.group.scale.copy(it.restScale);
          if (!(it.group.position.distanceTo(it.target) < 3.8)) rest(it);
        }
      }
      draw();
    },
    settle() {
      paused = false;
      items.forEach(rest);
      draw();
    },
    tap(it, motion, dir = null) {
      if (!it?.body) return;
      if (dir) {
        b.set(dir.x, dir.y, dir.z).multiplyScalar(motion * it.body.mass());
      } else {
        b.set(1.8, 0.15, 0.85).multiplyScalar(motion * it.body.mass());
      }
      it.body.applyImpulse(b, true);
    },
    rippleAt(it, motion) {
      if (!it || motion <= 0.01) return;
      const nearby = items
        .filter((other) => other !== it && other.body && !other.drop)
        .map((other) => ({ other, d: Math.abs((other.railIndex ?? 0) - (it.railIndex ?? 0)) }))
        .sort((p, q) => p.d - q.d)
        .slice(0, 2);
      for (const [k, entry] of nearby.entries()) {
        const s = (k === 0 ? 0.58 : 0.34) * motion * entry.other.body.mass();
        const sign = k === 0 ? 1 : -1;
        entry.other.body.applyImpulse({ x: sign * 0.9 * s, y: 0.08 * s, z: 0.55 * s }, true);
      }
    },
    wave() {
      items.forEach((it, i) => (it.pulse = clock + 0.1 * it.target.y + (i % 4) * 0.017));
    },
    drag(it, goal) {
      if (grab?.it !== it) {
        release();
        if (it.joint) world.removeImpulseJoint(it.joint, true);
        it.joint = null;
        it.pulse = Infinity;
        it.returnTime = 0;
        grab = { it, goal: new V() };
      }
      const offset = grab.goal.copy(goal).sub(it.target);
      const d = offset.length();
      if (d > 1.65) offset.setLength(1.65 + 1.15 * Math.tanh((d - 1.65) / 1.15));
      grab.goal.add(it.target);
      grab.goal.y = T.MathUtils.clamp(grab.goal.y, 0.38, 7.42);
    },
    release,
    dispose() {
      world?.free();
    },
  };
}
