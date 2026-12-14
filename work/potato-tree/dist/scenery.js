import { rail } from './slots.js';
import * as T from './vendor/three.module.js';
import { Reflector } from './vendor/Reflector.js';
import { makeGlowMap, rng, texture } from './models.js';
import { orbitPosition } from './models.js';

function ribbon(vertices, width, color, opacity, parent) {
  const curve = new T.CatmullRomCurve3(vertices, true);
  const material = new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  material.userData.baseOpacity = opacity;
  const mesh = new T.Mesh(new T.TubeGeometry(curve, Math.max(48, vertices.length), width, 6, true), material);
  parent.add(mesh);
  return mesh;
}

// Procedural walnut/pine bark texture (albedo + bump) for the Christmas tree trunk.
function buildBarkTexture() {
  return texture(512, (ctx, size) => {
    const random = rng(77419);
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#3a2216');
    grad.addColorStop(0.5, '#4c2f1f');
    grad.addColorStop(1, '#362015');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    // Vertical bark furrows and subtle warm highlights.
    for (let i = 0; i < 420; i++) {
      const x = random() * size;
      const y = random() * size;
      const w = 1.5 + random() * 5.5;
      const h = 38 + random() * 140;
      const dark = random() > 0.38;
      ctx.fillStyle = dark
        ? `rgba(22, 11, 7, ${0.18 + random() * 0.28})`
        : `rgba(148, 102, 66, ${0.09 + random() * 0.16})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, w * 0.5);
      ctx.fill();
    }
    // Fine fibrous grain.
    for (let i = 0; i < 900; i++) {
      const x = random() * size;
      const y = random() * size;
      ctx.fillStyle = random() > 0.5 ? 'rgba(18, 9, 6, 0.22)' : 'rgba(176, 126, 84, 0.1)';
      ctx.fillRect(x, y, 1.2, 12 + random() * 26);
    }
  });
}

// Sculpted 3D feathered pine-bough cluster with per-vertex evergreen + frosted snow-tip shading.
function makeBoughGeometry() {
  const positions = [];
  const colors = [];
  // Deep velvety Nordic spruce tones with restrained silver-frost tips so bright lights never wash them out.
  const cBase = new T.Color(0x04150f);
  const cMid = new T.Color(0x0a2e21);
  const cOuter = new T.Color(0x144b35);
  const cFrost = new T.Color(0x7caea4);
  const tmpA = new T.Color();
  const tmpB = new T.Color();
  const tmpC = new T.Color();

  function pushTri(ax, ay, az, ca, bx, by, bz, cb, cx, cy, cz, cc) {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }

  // Build one angled needle tuft wedge radiating along (dirX, dirY, dirZ).
  function addSprig(ox, oy, oz, len, wid, lift, yaw, frostMix) {
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const rot = (lx, ly, lz) => [
      ox + lx * cosY + lz * sinY,
      oy + ly,
      oz - lx * sinY + lz * cosY,
    ];
    const [bx, by, bz] = rot(0, 0, 0);
    const [mx, my, mz] = rot(0, lift + wid * 0.28, len * 0.54);
    const [lx, ly, lz] = rot(-wid, lift * 0.45 - wid * 0.08, len * 0.46);
    const [rx, ry, rz] = rot(wid, lift * 0.45 - wid * 0.08, len * 0.46);
    const [tx, ty, tz] = rot(0, lift * 0.72 - len * 0.14, len);
    const [ux, uy, uz] = rot(0, -wid * 0.24, len * 0.42);

    tmpA.copy(cBase).lerp(cMid, 0.45);
    tmpB.copy(cMid).lerp(cOuter, 0.55);
    tmpC.copy(cOuter).lerp(cFrost, frostMix);

    // Upper left & right facets (catch warm light + subtle frost tip).
    pushTri(bx, by, bz, tmpA, lx, ly, lz, tmpB, mx, my, mz, tmpB);
    pushTri(bx, by, bz, tmpA, mx, my, mz, tmpB, rx, ry, rz, tmpB);
    pushTri(mx, my, mz, tmpB, lx, ly, lz, tmpB, tx, ty, tz, tmpC);
    pushTri(mx, my, mz, tmpB, tx, ty, tz, tmpC, rx, ry, rz, tmpB);
    // Underside facets (deep shadowed spruce for crisp 3D volume).
    pushTri(bx, by, bz, cBase, ux, uy, uz, cBase, lx, ly, lz, tmpA);
    pushTri(bx, by, bz, cBase, rx, ry, rz, tmpA, ux, uy, uz, cBase);
    pushTri(ux, uy, uz, cBase, tx, ty, tz, tmpB, lx, ly, lz, tmpA);
    pushTri(ux, uy, uz, cBase, rx, ry, rz, tmpA, tx, ty, tz, tmpB);
  }

  // Main drooping spine + 3 pairs of splayed lateral sub-sprigs for lush coniferous silhouette.
  addSprig(0, 0, 0, 1.0, 0.24, 0.06, 0, 0.28);
  addSprig(0, -0.02, 0.16, 0.72, 0.21, 0.04, 0.52, 0.18);
  addSprig(0, -0.02, 0.16, 0.72, 0.21, 0.04, -0.52, 0.18);
  addSprig(0, -0.04, 0.42, 0.58, 0.18, 0.03, 0.42, 0.22);
  addSprig(0, -0.04, 0.42, 0.58, 0.18, 0.03, -0.42, 0.22);
  addSprig(0, -0.07, 0.66, 0.42, 0.14, 0.02, 0.28, 0.32);
  addSprig(0, -0.07, 0.66, 0.42, 0.14, 0.02, -0.28, 0.32);

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// Build tiered evergreen pine canopy hugging the interior of the spiral rail without clipping ornaments.
function buildPineCanopy(tree) {
  const boughGeo = makeBoughGeometry();
  const boughMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    emissive: new T.Color(0x061b14),
    emissiveIntensity: 0.18,
    flatShading: true,
  });

  const random = rng(51829);
  const transforms = [];
  const tints = [];
  const dummy = new T.Object3D();
  const tierCount = 14;

  // Rail cone radius at height y: matches slots.js (y=7.015 -> r=0.43, y=1.205 -> r=2.91).
  const railRadiusAt = (y) => {
    const u = T.MathUtils.clamp((7.015 - y) / 5.81, 0, 1.05);
    return 0.43 + 2.48 * u;
  };

  for (let tier = 0; tier < tierCount; tier++) {
    const frac = tier / (tierCount - 1); // 0 = bottom, 1 = top
    const yBase = 1.24 + frac * 5.74;
    const outerR = railRadiusAt(yBase);
    // Keep outer tips inside 76%-88% of rail radius so ornaments sit proudly against deep pine.
    const targetReach = outerR * (0.85 - frac * 0.04);
    const boughsInTier = Math.round(22 - frac * 11);
    const tierPhase = tier * 2.39996 + random() * 0.4;

    for (let k = 0; k < boughsInTier; k++) {
      const a = tierPhase + (k / boughsInTier) * Math.PI * 2 + (random() - 0.5) * 0.22;
      const y = yBase + (random() - 0.5) * (0.24 - frac * 0.1);
      const reach = Math.max(0.3, targetReach * (0.84 + random() * 0.24));
      const spread = reach * (0.62 + random() * 0.24);
      const thickness = reach * (0.42 + random() * 0.2);
      const startR = Math.min(0.14, outerR * 0.07);

      dummy.position.set(Math.sin(a) * startR, y, Math.cos(a) * startR);
      dummy.rotation.set(0, a, 0);
      // Graceful downward droop (kept clean above the base stand and warm trunk foot).
      const droop = 0.22 - frac * 0.18 + (random() - 0.5) * 0.1;
      dummy.rotateX(droop);
      dummy.rotateZ((random() - 0.5) * 0.2);
      dummy.scale.set(spread, thickness, reach);
      dummy.updateMatrix();
      transforms.push(dummy.matrix.clone());

      // Rich organic deep-pine hue variation per bough.
      const shade = 0.78 + random() * 0.34;
      tints.push(new T.Color(shade * 0.86, shade * 1.06, shade * 0.94));
    }

    // Secondary shorter inner-fill boughs to give dense interior volume.
    if (tier < tierCount - 1) {
      const fillCount = Math.max(6, Math.round(boughsInTier * 0.58));
      for (let k = 0; k < fillCount; k++) {
        const a = tierPhase + ((k + 0.5) / fillCount) * Math.PI * 2 + (random() - 0.5) * 0.28;
        const y = yBase + 0.2 + (random() - 0.5) * 0.12;
        const reach = Math.max(0.24, targetReach * (0.58 + random() * 0.18));
        dummy.position.set(Math.sin(a) * 0.07, y, Math.cos(a) * 0.07);
        dummy.rotation.set(0, a, 0);
        dummy.rotateX(0.16 - frac * 0.12);
        dummy.scale.set(reach * 0.74, reach * 0.5, reach);
        dummy.updateMatrix();
        transforms.push(dummy.matrix.clone());
        const shade = 0.65 + random() * 0.22;
        tints.push(new T.Color(shade * 0.82, shade * 0.98, shade * 0.9));
      }
    }
  }

  // Soft evergreen collar right beneath the Bethlehem star (radiating gently outward, no dark spikes).
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.18;
    dummy.position.set(0, 7.04 + (k % 2) * 0.05, 0);
    dummy.rotation.set(0, a, 0);
    dummy.rotateX(0.08);
    dummy.scale.set(0.22, 0.18, 0.34);
    dummy.updateMatrix();
    transforms.push(dummy.matrix.clone());
    tints.push(new T.Color(0.92, 1.12, 1.0));
  }

  const foliage = new T.InstancedMesh(boughGeo, boughMat, transforms.length);
  for (let i = 0; i < transforms.length; i++) {
    foliage.setMatrixAt(i, transforms[i]);
    foliage.setColorAt(i, tints[i]);
  }
  foliage.instanceMatrix.needsUpdate = true;
  if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
  tree.add(foliage);

  // Soft warm micro-lights nestled inside the pine boughs so the tree glows organically from within.
  const bulbCount = 84;
  const bulbPos = [];
  const bulbSeeds = [];
  for (let i = 0; i < bulbCount; i++) {
    const f = 0.04 + (i / (bulbCount - 1)) * 0.92;
    const y = 1.05 + f * 5.85;
    const r = railRadiusAt(y) * (0.48 + random() * 0.34);
    const a = i * 2.39996 + random() * 0.5;
    bulbPos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    bulbSeeds.push(random() * Math.PI * 2, 1.1 + random() * 1.8, i % 4 === 0 ? 1 : 0);
  }
  const bulbGeo = new T.BufferGeometry();
  bulbGeo.setAttribute('position', new T.Float32BufferAttribute(bulbPos, 3));
  bulbGeo.setAttribute('aSeed', new T.Float32BufferAttribute(bulbSeeds, 3));
  const innerUniforms = {
    uTime: { value: 0 },
    uPower: { value: 0.78 },
    uEnergy: { value: 0 },
    uColorA: { value: new T.Color(0xffd796) },
    uColorB: { value: new T.Color(0xff9a6e) },
  };
  const innerLights = new T.Points(
    bulbGeo,
    new T.ShaderMaterial({
      uniforms: innerUniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uTime, uPower, uEnergy;
        varying float vTwinkle, vKind;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float w = 0.5 + 0.5 * sin(uTime * aSeed.y + aSeed.x);
          vTwinkle = (0.35 + 0.65 * pow(w, 1.7)) * (0.82 + 0.35 * uEnergy) * uPower;
          vKind = aSeed.z;
          gl_PointSize = clamp(mix(0.24, 0.36, w) * (310.0 / max(1.6, -mv.z)), 2.8, 22.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColorA, uColorB;
        varying float vTwinkle, vKind;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          float core = 1.0 - smoothstep(0.05, 0.2, r);
          float halo = exp(-6.8 * r * r);
          vec3 tint = mix(uColorA, uColorB, vKind);
          vec3 col = mix(tint, vec3(1.0, 0.97, 0.9), core * 0.7);
          gl_FragColor = vec4(col, clamp((core * 0.85 + halo * 0.52) * vTwinkle, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
    }),
  );
  tree.add(innerLights);

  return { boughMat, innerUniforms };
}

// One continuous ribbon. Fade the far side of each turn so it reads as a delicate garland spiral.
function treeRibbon(tree) {
  const positions = [],
    uvs = [],
    indices = [];
  const steps = rail.length - 1;
  const path = new T.Curve();
  path.getPointAt = path.getPoint = (t, out = new T.Vector3()) => {
    const u = Math.max(0, Math.min(1, t)) * steps;
    const i = Math.min(steps - 1, Math.floor(u));
    return out.copy(rail[i]).lerp(rail[i + 1], u - i);
  };
  path.getTangentAt = path.getTangent;
  const brass = new T.MeshStandardMaterial({
    color: 0xffd598,
    metalness: 0.56,
    roughness: 0.3,
    emissive: 0x7c451a,
    emissiveIntensity: 0.65,
  });
  // Slightly slimmer jewelry-like brass rail so the pine foliage breathes visually.
  tree.add(new T.Mesh(new T.TubeGeometry(path, steps, 0.0125, 8, false), brass));
  for (const [idx, end] of [rail[0], rail[steps]].entries()) {
    const collarRadius = idx === 0 ? 0.095 : 0.21;
    const collar = new T.Mesh(new T.CylinderGeometry(collarRadius, collarRadius * 1.04, 0.11, 28), brass);
    collar.position.y = end.y;
    tree.add(collar);
    for (const offset of [-0.052, 0.052]) {
      const lip = new T.Mesh(new T.TorusGeometry(collarRadius * 1.03, 0.011, 6, 30), brass);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = end.y + offset;
      tree.add(lip);
    }
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const { x, y, z } = rail[i];
    positions.push(x, y - 0.072, z, x, y + 0.072, z);
    uvs.push(t, -1, t, 1);
    const j = i * 2;
    if (i) indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const uniforms = { tint: { value: new T.Color(0xffd49c) }, time: { value: 0 }, power: { value: 1 } };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      varying float front;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 outward=normalize(mat3(modelViewMatrix)*vec3(position.x,0.,position.z));
        front=dot(outward,normalize(-p.xyz));
        vUv=uv;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float time, power;
      varying float front;
      varying vec2 vUv;
      void main(){
        float t=vUv.x;
        float z=smoothstep(-.65,.9,front);
        float gleam=pow(.5+.5*cos(t*81.-time*.72),5.);
        float w=.26+.095*z+.044*gleam;
        float x=abs(vUv.y);
        float aa=max(.025,fwidth(vUv.y)*.55);
        float core=1.-smoothstep(w-aa,w+aa,x);
        float halo=exp(-5.8*x*x);
        float fade=.34+.66*smoothstep(0.,.028,t)*(1.-smoothstep(.96,1.,t));
        float light=(.16+.34*z+.19*gleam)*power*fade;
        gl_FragColor=vec4(mix(tint,vec3(1.),.26+.33*gleam),light*(core*.82+halo*.175));
        #include <colorspace_fragment>
      }`,
  });
  tree.add(new T.Mesh(geometry, material));
  return uniforms;
}

function makeFlareMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const cx = 64;
  const core = ctx.createRadialGradient(cx, cx, 0, cx, cx, 56);
  core.addColorStop(0, 'rgba(255,252,238,0.95)');
  core.addColorStop(0.22, 'rgba(255,232,178,0.52)');
  core.addColorStop(0.55, 'rgba(255,208,136,0.12)');
  core.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 128, 128);
  ctx.save();
  ctx.translate(cx, cx);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? 58 : 38;
    const width = i % 2 === 0 ? 3.2 : 2;
    const ray = ctx.createLinearGradient(-len, 0, len, 0);
    ray.addColorStop(0, 'rgba(255,244,214,0)');
    ray.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,250,235,0.88)' : 'rgba(255,238,198,0.55)');
    ray.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, width, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function spiralLights(tree) {
  const count = 96;
  const positions = [];
  const seeds = [];
  const random = rng(90421);
  const last = rail.length - 1;
  for (let i = 0; i < count; i++) {
    const f = 0.025 + (i / (count - 1)) * 0.95;
    const idx = Math.min(last, Math.round(f * last));
    const p = rail[idx];
    const radial = Math.hypot(p.x, p.z) || 1;
    const push = 0.032 + random() * 0.035;
    positions.push(
      p.x + (p.x / radial) * push,
      p.y + (random() - 0.5) * 0.045,
      p.z + (p.z / radial) * push,
    );
    seeds.push(random() * Math.PI * 2, 1.4 + random() * 2.1, i % 3 === 0 ? 1 : 0);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new T.Float32BufferAttribute(seeds, 3));
  const uniforms = {
    uTime: { value: 0 },
    uPower: { value: 0.85 },
    uEnergy: { value: 0 },
    uColorA: { value: new T.Color(0xffe0a3) },
    uColorB: { value: new T.Color(0xffb580) },
  };
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uTime, uPower, uEnergy;
        varying float vTwinkle;
        varying float vKind;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float speed = aSeed.y * (1.0 + uEnergy * 0.65);
          float wave = 0.5 + 0.5 * sin(uTime * speed + aSeed.x);
          vTwinkle = (0.42 + 0.58 * pow(wave, 1.5)) * (0.85 + 0.4 * uEnergy) * uPower;
          vKind = aSeed.z;
          float baseSize = mix(0.28, 0.38, wave) * (1.0 + 0.25 * uEnergy);
          gl_PointSize = clamp(baseSize * (340.0 / max(1.5, -mv.z)), 3.2, 26.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColorA, uColorB;
        varying float vTwinkle, vKind;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          float core = 1.0 - smoothstep(0.06, 0.22, r);
          float halo = exp(-7.5 * r * r);
          vec3 tint = mix(uColorA, uColorB, vKind);
          vec3 col = mix(tint, vec3(1.0, 0.98, 0.92), core * 0.78);
          float alpha = clamp((core * 0.9 + halo * 0.58) * vTwinkle, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }`,
    }),
  );
  tree.add(points);
  return uniforms;
}

function risingStardust(scene) {
  const count = 82;
  const positions = [];
  const meta = [];
  const random = rng(61337);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 0.45 + Math.pow(random(), 0.72) * 3.25;
    positions.push(Math.cos(angle) * radius, random(), Math.sin(angle) * radius);
    meta.push(0.055 + random() * 0.095, random() * Math.PI * 2, 0.24 + random() * 0.34);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aMeta', new T.Float32BufferAttribute(meta, 3));
  const uniforms = {
    uDrift: { value: 0 },
    uTime: { value: 0 },
    uPower: { value: 0.85 },
    uEnergy: { value: 0 },
    uColor: { value: new T.Color(0xffdfa0) },
  };
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
      vertexShader: `
        attribute vec3 aMeta;
        uniform float uDrift, uTime, uPower, uEnergy;
        varying float vAlpha;
        void main() {
          float cycle = fract(position.y + uDrift * aMeta.x);
          float y = mix(-0.15, 8.15, cycle);
          float cone = mix(1.08, 0.38, cycle);
          float swirl = uTime * (0.16 + 0.1 * aMeta.x) + aMeta.y + cycle * 2.2;
          float c = cos(swirl), s = sin(swirl);
          vec3 p = vec3(
            (position.x * c - position.z * s) * cone,
            y,
            (position.x * s + position.z * c) * cone
          );
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float edge = smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.76, 1.0, cycle));
          float twinkle = 0.55 + 0.45 * sin(uTime * 3.1 + aMeta.y * 2.0);
          vAlpha = edge * twinkle * (0.48 + 0.48 * uEnergy) * uPower;
          gl_PointSize = clamp(aMeta.z * (1.0 + 0.35 * uEnergy) * (320.0 / max(2.0, -mv.z)), 2.4, 24.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          float core = 1.0 - smoothstep(0.05, 0.24, r);
          float glow = exp(-8.0 * r * r);
          vec3 col = mix(uColor, vec3(1.0, 0.98, 0.9), core * 0.72);
          gl_FragColor = vec4(col, clamp((core * 0.85 + glow * 0.5) * vAlpha, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
    }),
  );
  points.frustumCulled = false;
  scene.add(points);
  return uniforms;
}

function crownFor(tree, glowMap, flareMap) {
  const holder = new T.Group();
  holder.position.y = 7.46;
  tree.add(holder);
  const shape = new T.Shape();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 4;
    const r = i % 2 ? 0.11 : 0.45;
    const x = Math.cos(a) * r * 0.81;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.027,
    bevelSize: 0.024,
    bevelSegments: 3,
    steps: 1,
  });
  geometry.translate(0, 0, -0.036);
  const star = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      color: 0xffedbb,
      emissive: 0xffb161,
      emissiveIntensity: 0.96,
      roughness: 0.24,
      metalness: 0.28,
    }),
  );
  const loop = new T.Mesh(
    new T.TorusGeometry(0.49, 0.009, 7, 70),
    new T.MeshBasicMaterial({ color: 0xffc899, transparent: true, opacity: 0.78 }),
  );
  loop.rotation.set(0.7, 0.55, 0.1);
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      opacity: 0.56,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  glow.scale.setScalar(2.75);
  const flare = new T.Sprite(
    new T.SpriteMaterial({
      map: flareMap,
      opacity: 0.62,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  flare.scale.setScalar(2.05);
  // Generous invisible hit sphere around the tree-top star for triggering the Amorsum Easter egg.
  const hitTarget = new T.Mesh(
    new T.SphereGeometry(0.62, 12, 10),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  hitTarget.userData.amorsumStar = true;
  holder.add(star, loop, glow, flare, hitTarget);
  return { holder, star, loop, glow, flare, hitTarget };
}

function particles(count, range, random, size, opacity, map) {
  const positions = [];
  for (let i = 0; i < count; i++) {
    positions.push((random() - 0.5) * range, random() * 8.7 - 0.51, (random() - 0.5) * range * 0.72);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  return new T.Points(
    geometry,
    new T.PointsMaterial({
      size,
      map,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  );
}

// Wrapped parcels sit on the floor in the gap below the last turn of the rail.
function presents(floor, glowMap) {
  const group = new T.Group();
  floor.add(group);
  const cube = new T.BoxGeometry(1, 1, 1);
  const silk = new T.MeshStandardMaterial({ color: 0xffce73, metalness: 0.37, roughness: 0.34 });
  const velvet = new T.MeshStandardMaterial({ color: 0xae0f27, roughness: 0.55 });
  const box = (x, z, w, h, tone, rotation) => {
    const paper = new T.MeshStandardMaterial({ color: tone, roughness: 0.48, metalness: 0.16 });
    const foil = tone === 0xffe1ac ? velvet : silk;
    const gift = new T.Group();
    group.add(gift);
    gift.position.set(x, -0.17, z);
    gift.rotation.y = rotation;
    const part = (a, b, c, y, mat) => {
      const m = new T.Mesh(cube, mat);
      m.scale.set(a, b, c);
      m.position.y = y;
      gift.add(m);
    };
    part(w, h, w, h / 2, paper);
    part(1.06 * w, 0.17 * h, 1.06 * w, h * 0.92, paper);
    part(0.16 * w, 1.025 * h, w * 1.07, 0.51 * h, foil);
    part(1.07 * w, 1.025 * h, 0.16 * w, 0.51 * h, foil);
    for (const sign of [-1, 1]) {
      const loop = new T.Mesh(new T.TorusGeometry(0.148 * w, 0.031 * w, 6, 18), foil);
      loop.scale.set(1, 0.55, 1.4);
      loop.rotation.z = sign * 0.43;
      loop.position.set(sign * 0.135 * w, h + 0.092 * w, 0);
      gift.add(loop);
    }
    const shade = new T.Mesh(
      new T.PlaneGeometry(w * 3.3, w * 3.3),
      new T.MeshBasicMaterial({
        color: 0x061419,
        transparent: true,
        map: glowMap,
        opacity: 0.78,
        depthWrite: false,
      }),
    );
    shade.rotation.x = -Math.PI / 2;
    gift.add(shade);
  };
  box(-3.05, 0.1, 0.61, 0.57, 0xaf102b, 0.31);
  box(-2.63, 0.52, 0.37, 0.31, 0xffe1ac, -0.24);
  box(2.89, 0.24, 0.54, 0.45, 0x13634d, -0.32);
  box(2.49, 0.48, 0.36, 0.29, 0xc31f32, 0.23);
  return group;
}

// Bespoke scenic props for Heart, Stars, and Orbit formations.
function buildHeartScenery(parent, glowMap) {
  const group = new T.Group();
  const ribbons = [];
  for (const [scale, zAmp, width, opacity] of [
    [1.06, 0.18, 0.015, 0.55],
    [0.72, -0.22, 0.011, 0.34],
  ]) {
    const pts = [];
    for (let i = 0; i < 96; i++) {
      const th = (i / 96) * Math.PI * 2;
      const hx = 16 * Math.sin(th) ** 3 * 0.182 * scale;
      const hy =
        (13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) *
        0.18 *
        scale;
      pts.push(new T.Vector3(hx, 4.18 + hy, Math.sin(th * 2) * zAmp));
    }
    ribbons.push(ribbon(pts, width, 0xffb3a7, opacity, group));
  }
  const aura = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      color: 0xffa69e,
      opacity: 0.34,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  aura.material.userData.baseOpacity = 0.34;
  aura.position.set(0, 3.85, -0.2);
  aura.scale.set(5.4, 5.1, 1);
  group.add(aura);
  parent.add(group);
  return { group, ribbons, aura };
}

function buildStarsScenery(parent, glowMap) {
  const group = new T.Group();
  const ribbons = [];
  const tiltX = 0.46;
  const tiltZ = -0.32;
  const project = (lx, ly, lz) => {
    const y1 = ly * Math.cos(tiltX) - lz * Math.sin(tiltX);
    const z1 = ly * Math.sin(tiltX) + lz * Math.cos(tiltX);
    const x2 = lx * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
    const y2 = lx * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
    return new T.Vector3(x2, 3.92 + y2 * 1.12, z1 * 0.88);
  };
  for (let arm = 0; arm < 2; arm++) {
    const pts = [];
    for (let s = 0; s <= 76; s++) {
      const rank = s / 76;
      const r = 0.58 + Math.pow(rank, 0.76) * 3.55;
      const a = arm * Math.PI + rank * Math.PI * 2.55;
      pts.push(project(Math.cos(a) * r, (rank - 0.5) * 0.64, Math.sin(a) * r));
    }
    const curve = new T.CatmullRomCurve3(pts);
    const mat = new T.MeshBasicMaterial({
      color: 0xffd7a4,
      transparent: true,
      opacity: 0.44,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    mat.userData.baseOpacity = 0.44;
    const mesh = new T.Mesh(new T.TubeGeometry(curve, 96, 0.015, 5, false), mat);
    group.add(mesh);
    ribbons.push(mesh);
  }
  const coreGlow = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      color: 0xffe4b8,
      opacity: 0.36,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  coreGlow.material.userData.baseOpacity = 0.36;
  coreGlow.position.set(0, 3.92, 0);
  coreGlow.scale.set(4.8, 3.2, 1);
  group.add(coreGlow);
  parent.add(group);
  return { group, ribbons, coreGlow };
}

function buildOrbitScenery(parent, glowMap, flareMap) {
  const group = new T.Group();
  const ribbons = [];
  const rings = [
    { rx: 1.45, rz: 1.28, tiltX: 0.36, tiltZ: 0.26 },
    { rx: 2.22, rz: 1.98, tiltX: -0.44, tiltZ: -0.32 },
    { rx: 2.98, rz: 2.66, tiltX: 0.54, tiltZ: -0.2 },
    { rx: 3.68, rz: 3.24, tiltX: -0.28, tiltZ: 0.46 },
  ];
  for (const [i, ring] of rings.entries()) {
    const pts = [];
    for (let j = 0; j < 110; j++) {
      const a = (j / 110) * Math.PI * 2;
      pts.push(orbitPosition(ring, a, new T.Vector3()));
    }
    ribbons.push(ribbon(pts, 0.015, 0xffd19e, 0.58 - i * 0.06, group));
  }
  // Luminous central golden core anchoring the armillary orbits.
  const sun = new T.Mesh(
    new T.SphereGeometry(0.24, 24, 18),
    new T.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffb86b,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.25,
    }),
  );
  sun.position.set(0, 3.85, 0);
  const sunGlow = new T.Sprite(
    new T.SpriteMaterial({
      map: glowMap,
      color: 0xffd79b,
      opacity: 0.62,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sunGlow.material.userData.baseOpacity = 0.62;
  sunGlow.position.set(0, 3.85, 0);
  sunGlow.scale.setScalar(2.6);
  const sunFlare = new T.Sprite(
    new T.SpriteMaterial({
      map: flareMap,
      color: 0xffe4b3,
      opacity: 0.52,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sunFlare.material.userData.baseOpacity = 0.52;
  sunFlare.position.set(0, 3.85, 0);
  sunFlare.scale.setScalar(1.9);
  group.add(sun, sunGlow, sunFlare);
  parent.add(group);
  return { group, ribbons, sun, sunGlow, sunFlare };
}

export function buildScenery(scene, rig) {
  const tree = new T.Group();
  const floor = new T.Group();
  const treeFloor = new T.Group();
  const lake = new T.Group();
  const gallery = new T.Group();
  rig.add(tree, gallery);
  scene.add(floor);
  floor.add(treeFloor);

  const glowMap = makeGlowMap();
  const flareMap = makeFlareMap();
  const lights = [
    new T.DirectionalLight(0xffd4ac, 3.7),
    new T.DirectionalLight(0xf58ac1, 2.05),
    new T.DirectionalLight(0xffb57a, 2.85),
  ];
  lights[0].position.set(-3, 7.5, 6);
  lights[1].position.set(4.5, 3, 1);
  lights[2].position.set(0, 4, -6);
  const ambient = new T.HemisphereLight(0xffe4c4, 0x30293e, 1.65);
  scene.add(...lights, ambient);

  // Textured tapered walnut-pine trunk with gentle organic bark taper and flared base.
  const barkMap = buildBarkTexture();
  const trunkGeo = new T.CylinderGeometry(0.058, 0.22, 7.22, 24, 18);
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    const ny = (y + 3.61) / 7.22; // 0 at base -> 1 at top
    const rootFlare = ny < 0.14 ? 1 + (0.14 - ny) * 2.1 : 1;
    const ridge = 1 + 0.045 * Math.sin(Math.atan2(z, x) * 7 + y * 2.2);
    tPos.setXYZ(i, x * rootFlare * ridge, y, z * rootFlare * ridge);
  }
  trunkGeo.computeVertexNormals();
  const mast = new T.Mesh(
    trunkGeo,
    new T.MeshStandardMaterial({
      color: 0xa67452,
      map: barkMap,
      bumpMap: barkMap,
      bumpScale: 0.045,
      roughness: 0.86,
      metalness: 0.06,
      emissive: 0x26140c,
      emissiveIntensity: 0.35,
    }),
  );
  mast.position.y = 3.54;
  tree.add(mast);

  // Layered evergreen pine canopy + warm inner fairy lights.
  const canopy = buildPineCanopy(tree);
  const spiral = treeRibbon(tree);
  const fairy = spiralLights(tree);
  const risers = risingStardust(scene);
  let baseBrightness = 0.76;
  let burstEnergy = 0;

  const parcels = presents(treeFloor, glowMap);
  const stand = new T.Mesh(
    new T.CylinderGeometry(0.99, 1.06, 0.15, 96),
    new T.MeshStandardMaterial({
      color: 0x163830,
      metalness: 0.45,
      roughness: 0.56,
      emissive: 0x0b211a,
      emissiveIntensity: 0.32,
    }),
  );
  stand.position.y = -0.1;
  treeFloor.add(stand);
  const trim = new T.Mesh(
    new T.TorusGeometry(1.01, 0.016, 8, 96),
    new T.MeshStandardMaterial({ color: 0xffcf80, metalness: 0.72, roughness: 0.25, emissive: 0x6b3b12 }),
  );
  trim.rotation.x = -Math.PI / 2;
  trim.position.y = -0.058;
  treeFloor.add(trim);
  const crown = crownFor(tree, glowMap, flareMap);

  const gems = Array.from(
    { length: 3 },
    () => new T.MeshStandardMaterial({ roughness: 0.24, metalness: 0.22, emissiveIntensity: 0.32 }),
  );
  const ball = new T.SphereGeometry(1, 10, 7);
  const diamond = new T.OctahedronGeometry(1);
  const decorations = [];
  const random = rng(28465);
  for (let i = 0; i < 54; i++) {
    const gem = new T.Mesh(i % 4 === 0 ? diamond : ball, gems[i % 3]);
    const size = 0.036 + random() ** 1.5 * 0.052;
    gem.scale.set(size, size * (i % 4 === 0 ? 1.48 : 1), size);
    gem.rotation.set(random(), random(), random());
    decorations.push(gem);
    tree.add(gem);
  }
  function stringBeads(items) {
    const indices = items.map((it) => it.railIndex).sort((a, b) => a - b);
    decorations.forEach((gem, i) => {
      const gap = Math.floor(((i + 0.5) * (indices.length - 1)) / decorations.length);
      const middle = Math.round((indices[gap] + indices[gap + 1]) / 2);
      gem.position.copy(rail[middle]);
    });
  }

  const rings = [];
  for (let i = 0; i < 5; i++) {
    const ring = new T.Mesh(
      new T.TorusGeometry(1.04 + i * 0.64, 0.008, 5, 120),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: [0.64, 0.3, 0.2, 0.12, 0.08][i],
        depthWrite: false,
      }),
    );
    ring.position.y = -0.172;
    ring.rotation.x = -Math.PI / 2;
    rings.push(ring);
    floor.add(ring);
  }
  const floorGlow = new T.Mesh(
    new T.PlaneGeometry(10.8, 10.8),
    new T.MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      opacity: 0.52,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -0.174;
  floor.add(floorGlow);

  const dust = particles(88, 17, rng(15926), 0.105, 0.68, glowMap);
  const dustFine = particles(110, 13.5, rng(20960), 0.038, 0.72, glowMap);
  scene.add(dust, dustFine);

  // Bespoke scenery for Heart, Stars, Orbit, and refined Lake.
  const heartScene = buildHeartScenery(rig, glowMap);
  const starsScene = buildStarsScenery(rig, glowMap);
  const orbitScene = buildOrbitScenery(rig, glowMap, flareMap);

  const lakeRings = [];
  for (let i = 0; i < 7; i++) {
    const baseOp = 0.36 - 0.04 * i;
    const ring = new T.Mesh(
      new T.TorusGeometry(0.68 + 0.46 * i, 0.0085, 6, 96),
      new T.MeshBasicMaterial({
        color: i % 2 ? 0xdde7ff : 0xffd5a8,
        transparent: true,
        opacity: baseOp,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    ring.material.userData.baseOpacity = baseOp;
    ring.rotation.x = -Math.PI / 2;
    ring.scale.y = 0.82;
    lake.add(ring);
    lakeRings.push(ring);
  }
  lake.position.y = 0.04;
  floor.add(lake);

  const reflectorShader = Reflector.ReflectorShader;
  const mirror = new Reflector(new T.CircleGeometry(3.85, 84), {
    color: 0x5c7384,
    textureWidth: 1024,
    textureHeight: 1024,
    multisample: 0,
    shader: {
      ...reflectorShader,
      uniforms: {
        ...T.UniformsUtils.clone(reflectorShader.uniforms),
        uFade: { value: 0 },
      },
      vertexShader:
        'varying vec2 vLakeEdge;\n' +
        reflectorShader.vertexShader.replace('void main() {', 'void main() { vLakeEdge = uv * 2.0 - 1.0;'),
      fragmentShader:
        'uniform float uFade;\nvarying vec2 vLakeEdge;\n' +
        reflectorShader.fragmentShader.replace(
          'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',
          'float edge = 1.0 - smoothstep(0.45, 1.0, length(vLakeEdge)); gl_FragColor = vec4( mix( base.rgb, blendOverlay( base.rgb, color ), 0.38 ), edge * 0.62 * uFade );',
        ),
    },
  });
  mirror.material.transparent = true;
  mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -0.11;
  mirror.scale.y = 0.82;
  floor.add(mirror);

  // Smooth layout crossfade weights (eliminates harsh 1-frame prop snapping).
  let targetLayout = 'tree';
  const weights = { tree: 1, heart: 0, lake: 0, stars: 0, orbit: 0 };

  function applyGroupFade(group, w, minScale = 0.9) {
    const active = w > 0.015;
    group.visible = active;
    if (!active) return;
    const eased = w * w * (3 - 2 * w);
    group.scale.setScalar(minScale + (1 - minScale) * eased);
    group.traverse((obj) => {
      const base = obj.material?.userData?.baseOpacity;
      if (base !== undefined) obj.material.opacity = base * eased;
    });
  }

  // Initialise hidden non-tree props cleanly.
  heartScene.group.visible = false;
  starsScene.group.visible = false;
  orbitScene.group.visible = false;
  lake.visible = false;
  mirror.visible = false;

  return {
    gallery,
    crownHit: crown.hitTarget,
    fitParcels(narrow) {
      parcels.scale.setScalar(narrow ? 0.88 : 1);
    },
    stringBeads,
    setLayout(layout, instant = false) {
      targetLayout = layout;
      if (instant) {
        for (const k of Object.keys(weights)) weights[k] = k === layout ? 1 : 0;
        applyGroupFade(tree, weights.tree, 0.88);
        applyGroupFade(treeFloor, weights.tree, 0.9);
        applyGroupFade(heartScene.group, weights.heart, 0.86);
        applyGroupFade(starsScene.group, weights.stars, 0.88);
        applyGroupFade(orbitScene.group, weights.orbit, 0.88);
        applyGroupFade(lake, weights.lake, 0.92);
        mirror.visible = weights.lake > 0.015;
        mirror.material.uniforms.uFade.value = weights.lake;
      }
    },
    burst(amount = 0.85) {
      burstEnergy = Math.min(1.4, Math.max(burstEnergy, amount));
    },
    setPalette(palette) {
      spiral.tint.value.setHex(palette.light[3]);
      fairy.uColorA.value.setHex(palette.light[0]);
      fairy.uColorB.value.setHex(palette.gems[0]);
      canopy.innerUniforms.uColorA.value.setHex(palette.light[0]);
      canopy.innerUniforms.uColorB.value.setHex(palette.gems[1]);
      // Subtle ambient pine canopy tinting harmonizing with the 4 lighting themes.
      const canopyGlow = new T.Color(0x061b14).lerp(new T.Color(palette.floor), 0.1);
      canopy.boughMat.emissive.copy(canopyGlow);

      risers.uColor.value.setHex(palette.light[0]).lerp(new T.Color(palette.gems[0]), 0.35);
      for (const [i, light] of lights.entries()) light.color.setHex(palette.light[i]);
      for (const [i, gem] of gems.entries()) {
        gem.color.setHex(palette.gems[i]);
        gem.emissive.setHex(palette.gems[i]);
      }
      for (const [i, mesh] of orbitScene.ribbons.entries())
        mesh.material.color.setHex(palette.light[i % 2 === 0 ? 0 : 3]);
      orbitScene.sunGlow.material.color.setHex(palette.light[0]);
      orbitScene.sunFlare.material.color.setHex(palette.light[3]);
      for (const mesh of heartScene.ribbons) mesh.material.color.setHex(palette.light[1]);
      heartScene.aura.material.color.setHex(palette.floor);
      for (const mesh of starsScene.ribbons) mesh.material.color.setHex(palette.light[3]);
      starsScene.coreGlow.material.color.setHex(palette.light[0]);
      for (const [i, ring] of lakeRings.entries())
        ring.material.color.setHex(i % 2 ? palette.light[3] : palette.gems[0]);
      for (const ring of rings) ring.material.color.setHex(palette.light[3]);
      floorGlow.material.color.setHex(palette.floor);
      crown.glow.material.color.setHex(palette.light[3]);
      crown.flare.material.color.setHex(palette.light[0]);
      dust.material.color.setHex(palette.gems[0]);
      dustFine.material.color.setHex(palette.gems[2]);
    },
    setBrightness(value) {
      baseBrightness = value;
      spiral.power.value = 0.48 + 0.56 * value;
      fairy.uPower.value = 0.45 + 0.75 * value;
      canopy.innerUniforms.uPower.value = 0.42 + 0.72 * value;
      canopy.boughMat.emissiveIntensity = 0.12 + value * 0.14;
      risers.uPower.value = 0.4 + 0.78 * value;
      const multiplier = 0.38 + value * 0.86;
      for (const [i, level] of [3.7, 2.05, 2.85].entries()) lights[i].intensity = level * multiplier;
      ambient.intensity = 1.48 * multiplier + 0.28;
      crown.glow.material.opacity = 0.26 + value * 0.44;
      crown.flare.material.opacity = 0.3 + value * 0.46;
      floorGlow.material.opacity = 0.36 + value * 0.3;
      dust.material.opacity = 0.25 + value * 0.55;
    },
    animate(t, dt, motion, musicPlaying = false) {
      burstEnergy = Math.max(0, burstEnergy - dt * 0.72);
      const energy = Math.min(1.5, burstEnergy + (musicPlaying ? 0.52 : 0));
      fairy.uEnergy.value = energy;
      canopy.innerUniforms.uEnergy.value = energy;
      risers.uEnergy.value = energy;

      // Smoothly crossfade scenery props between formations.
      const blendRate = motion > 0.01 ? 1 - Math.exp(-dt * 6.5) : 1;
      for (const key of Object.keys(weights)) {
        const goal = key === targetLayout ? 1 : 0;
        if (Math.abs(weights[key] - goal) > 0.002) {
          weights[key] = T.MathUtils.lerp(weights[key], goal, blendRate);
        } else {
          weights[key] = goal;
        }
      }
      applyGroupFade(tree, weights.tree, 0.88);
      applyGroupFade(treeFloor, weights.tree, 0.9);
      applyGroupFade(heartScene.group, weights.heart, 0.86);
      applyGroupFade(starsScene.group, weights.stars, 0.88);
      applyGroupFade(orbitScene.group, weights.orbit, 0.88);
      applyGroupFade(lake, weights.lake, 0.92);
      mirror.visible = weights.lake > 0.015;
      if (mirror.visible) mirror.material.uniforms.uFade.value = weights.lake * weights.lake * (3 - 2 * weights.lake);

      if (motion <= 0.01) return;
      const pace = 0.65 + 0.55 * motion;
      const starPulse = 0.5 + 0.5 * Math.sin(t * (musicPlaying ? 2.6 : 1.55));

      if (tree.visible) {
        crown.star.rotation.y = Math.sin(t * 0.42) * 0.53;
        crown.star.material.emissiveIntensity = 0.88 + 0.26 * starPulse + 0.18 * energy;
        crown.loop.rotation.z = Math.sin(t * 0.47) * 0.62;
        crown.glow.scale.setScalar(2.62 + 0.34 * starPulse + 0.25 * energy);
        crown.flare.scale.setScalar(1.92 + 0.36 * starPulse + 0.26 * energy);
        crown.flare.material.rotation = t * 0.16;
        spiral.time.value += dt * motion * (1 + 0.35 * energy);
        fairy.uTime.value += dt * pace;
        canopy.innerUniforms.uTime.value += dt * pace * 0.9;
        for (const gem of decorations) gem.rotation.y += dt * 0.18;
      }

      if (heartScene.group.visible) {
        const beat = 1 + 0.024 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.9), 3) * motion;
        heartScene.group.scale.multiplyScalar(beat);
        heartScene.aura.scale.set(5.2 + 0.45 * starPulse, 4.9 + 0.45 * starPulse, 1);
      }

      if (starsScene.group.visible) {
        starsScene.group.rotation.y = Math.sin(t * 0.14) * 0.12;
      }

      if (orbitScene.group.visible) {
        orbitScene.sun.rotation.y += dt * 0.4;
        orbitScene.sunGlow.scale.setScalar(2.45 + 0.35 * starPulse + 0.2 * energy);
        orbitScene.sunFlare.material.rotation = -t * 0.18;
      }

      if (lake.visible) {
        for (const [i, ring] of lakeRings.entries()) {
          const wave = 1 + 0.025 * Math.sin(t * 1.15 - i * 0.62);
          ring.scale.set(wave, 0.82 * wave, 1);
        }
      }

      floorGlow.material.opacity = (0.36 + baseBrightness * 0.3) * (0.92 + 0.12 * starPulse + 0.08 * energy);
      dust.rotation.y = t * 0.018;
      dustFine.rotation.y = -t * 0.013;
      risers.uTime.value += dt * pace;
      risers.uDrift.value += dt * pace * (1 + energy * 1.15);
    },
  };
}
