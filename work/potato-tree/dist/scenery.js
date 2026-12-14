import { rail } from './slots.js';
import * as T from './vendor/three.module.js';
import { Reflector } from './vendor/Reflector.js';
import { makeGlowMap, rng } from './models.js';

function ribbon(vertices, width, color, opacity, parent) {
  const curve = new T.CatmullRomCurve3(vertices);
  const material = new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new T.Mesh(new T.TubeGeometry(curve, Math.max(30, vertices.length), width, 5), material);
  parent.add(mesh);
  return mesh;
}

// One continuous ribbon. Fade the far side of each turn so it reads as a spiral.
function treeRibbon(tree) {
  const positions = [],
    uvs = [],
    indices = [];
  const steps = rail.length - 1;
  // A round gold spine keeps the band visible even when viewed edge-on.
  const path = new T.Curve();
  path.getPointAt = path.getPoint = (t, out = new T.Vector3()) => {
    const u = Math.max(0, Math.min(1, t)) * steps;
    const i = Math.min(steps - 1, Math.floor(u));
    return out.copy(rail[i]).lerp(rail[i + 1], u - i);
  };
  path.getTangentAt = path.getTangent;
  const brass = new T.MeshStandardMaterial({
    color: 0xffce88,
    metalness: 0.47,
    roughness: 0.34,
    emissive: 0x82481c,
  });
  tree.add(new T.Mesh(new T.TubeGeometry(path, steps, 0.016, 8, false), brass));
  for (const end of [rail[0], rail[steps]]) {
    const collar = new T.Mesh(new T.CylinderGeometry(0.118, 0.118, 0.125, 28), brass);
    collar.position.y = end.y;
    tree.add(collar);
    for (const offset of [-0.059, 0.059]) {
      const lip = new T.Mesh(new T.TorusGeometry(0.12, 0.012, 6, 30), brass);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = end.y + offset;
      tree.add(lip);
    }
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const { x, y, z } = rail[i];
    positions.push(x, y - 0.08, z, x, y + 0.08, z);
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
        float w=.285+.104*z+.046*gleam;
        float x=abs(vUv.y);
        float aa=max(.025,fwidth(vUv.y)*.55);
        float core=1.-smoothstep(w-aa,w+aa,x);
        float halo=exp(-5.5*x*x);
        float fade=.36+.64*smoothstep(0.,.028,t)*(1.-smoothstep(.96,1.,t));
        float light=(.19+.38*z+.20*gleam)*power*fade;
        gl_FragColor=vec4(mix(tint,vec3(1.),.26+.33*gleam),light*(core*.83+halo*.185));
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
  const count = 78;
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

function crownFor(tree, glowMap) {
  const holder = new T.Group();
  holder.position.y = 7.44;
  tree.add(holder);
  const shape = new T.Shape();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 4;
    const r = i % 2 ? 0.11 : 0.44;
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
    new T.TorusGeometry(0.486, 0.009, 7, 70),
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
      map: makeFlareMap(),
      opacity: 0.62,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  flare.scale.setScalar(2.05);
  holder.add(star, loop, glow, flare);
  return { star, loop, glow, flare };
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

export function buildScenery(scene, rig) {
  const tree = new T.Group();
  const floor = new T.Group();
  const orbit = new T.Group();
  const lake = new T.Group();
  const gallery = new T.Group();
  rig.add(tree, orbit, gallery);
  scene.add(floor);
  const glowMap = makeGlowMap();
  const lights = [
    new T.DirectionalLight(0xffd4ac, 3.65),
    new T.DirectionalLight(0xf58ac1, 2.15),
    new T.DirectionalLight(0xffb57a, 2.8),
  ];
  lights[0].position.set(-3, 7.5, 6);
  lights[1].position.set(4.5, 3, 1);
  lights[2].position.set(0, 4, -6);
  const ambient = new T.HemisphereLight(0xffe0bc, 0x4d2d50, 1.55);
  scene.add(...lights, ambient);

  const ribbons = [];
  const spiral = treeRibbon(tree);
  const fairy = spiralLights(tree);
  const risers = risingStardust(scene);
  let baseBrightness = 0.76;
  let burstEnergy = 0;
  const mast = new T.Mesh(
    new T.CylinderGeometry(0.052, 0.09, 7.2, 24),
    new T.MeshStandardMaterial({ color: 0xc28c58, metalness: 0.52, roughness: 0.4, emissive: 0x351b12 }),
  );
  mast.position.y = 3.55;
  tree.add(mast);
  const parcels = presents(floor, glowMap);
  const stand = new T.Mesh(
    new T.CylinderGeometry(0.99, 1.03, 0.13, 96),
    new T.MeshStandardMaterial({
      color: 0x235045,
      metalness: 0.6,
      roughness: 0.77,
      emissive: 0x112a20,
      emissiveIntensity: 0.34,
    }),
  );
  stand.position.y = -0.1;
  floor.add(stand);
  const trim = new T.Mesh(
    new T.TorusGeometry(1.004, 0.015, 6, 96),
    new T.MeshBasicMaterial({ color: 0xffc974 }),
  );
  trim.rotation.x = -Math.PI / 2;
  trim.position.y = -0.068;
  floor.add(trim);
  const crown = crownFor(tree, glowMap);

  const gems = Array.from(
    { length: 3 },
    () => new T.MeshStandardMaterial({ roughness: 0.25, metalness: 0.18, emissiveIntensity: 0.29 }),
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
  // Thread the smaller decorations onto free stretches of the same rail.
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
        opacity: [0.72, 0.34, 0.23, 0.14, 0.09][i],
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
      opacity: 0.56,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -0.174;
  floor.add(floorGlow);

  const dust = particles(88, 17, rng(15926), 0.105, 0.7, glowMap);
  const dustFine = particles(110, 13.5, rng(20960), 0.038, 0.74, glowMap);
  scene.add(dust, dustFine);
  for (let i = 0; i < 4; i++) {
    const vertices = [];
    for (let j = 0; j <= 130; j++) {
      const a = (j / 130) * Math.PI * 2;
      const radius = 0.77 + i * 0.65;
      vertices.push(
        new T.Vector3(
          Math.cos(a) * radius,
          Math.sin(a) * (0.42 + i * 0.62),
          Math.sin(a + i * 0.34) * (0.52 + i * 0.49),
        ),
      );
    }
    const strand = ribbon(vertices, 0.011, 0xffb591, 0.53, orbit);
    ribbons.push(strand);
  }
  orbit.position.y = 3.8;

  for (let i = 0; i < 8; i++) {
    const ring = new T.Mesh(
      new T.TorusGeometry(0.76 + 0.41 * i, 0.01, 6, 90),
      new T.MeshBasicMaterial({
        color: i % 2 ? 0xd2b1ff : 0xffbea9,
        transparent: true,
        opacity: 0.46 - 0.04 * i,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.scale.y = 0.76;
    lake.add(ring);
  }
  lake.position.y = 0.12;
  floor.add(lake);
  const reflectorShader = Reflector.ReflectorShader;
  const mirror = new Reflector(new T.CircleGeometry(3.45, 72), {
    color: 0x98728a,
    textureWidth: 768,
    textureHeight: 768,
    multisample: 0,
    shader: {
      ...reflectorShader,
      vertexShader:
        'varying vec2 vLakeEdge;\n' +
        reflectorShader.vertexShader.replace('void main() {', 'void main() { vLakeEdge = uv * 2.0 - 1.0;'),
      fragmentShader:
        'varying vec2 vLakeEdge;\n' +
        reflectorShader.fragmentShader.replace(
          'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',
          'gl_FragColor = vec4( mix( base.rgb, blendOverlay( base.rgb, color ), 0.55 ), (1.0 - smoothstep(0.62, 1.0, length(vLakeEdge))) * 0.56 );',
        ),
    },
  });
  mirror.material.transparent = true;
  mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -0.1;
  mirror.scale.y = 0.78;
  floor.add(mirror);

  return {
    gallery,
    fitParcels(narrow) {
      parcels.scale.setScalar(narrow ? 0.91 : 1);
    },
    stringBeads,
    setLayout(layout) {
      tree.visible = layout === 'tree';
      orbit.visible = layout === 'orbit';
      lake.visible = layout === 'lake';
      mirror.visible = layout === 'lake';
      trim.visible = parcels.visible = stand.visible = layout === 'tree';
    },
    burst(amount = 0.85) {
      burstEnergy = Math.min(1.4, Math.max(burstEnergy, amount));
    },
    setPalette(palette) {
      spiral.tint.value.setHex(palette.light[3]);
      fairy.uColorA.value.setHex(palette.light[0]);
      fairy.uColorB.value.setHex(palette.gems[0]);
      risers.uColor.value.setHex(palette.light[0]).lerp(new T.Color(palette.gems[0]), 0.35);
      for (const [i, light] of lights.entries()) light.color.setHex(palette.light[i]);
      for (const [i, gem] of gems.entries()) {
        gem.color.setHex(palette.gems[i]);
        gem.emissive.setHex(palette.gems[i]);
      }
      for (const [i, mesh] of ribbons.entries())
        mesh.material.color.setHex(palette.light[i % 2 === 0 ? 2 : 3]);
      for (const ring of rings) ring.material.color.setHex(palette.light[3]);
      floorGlow.material.color.setHex(palette.floor);
      crown.glow.material.color.setHex(palette.light[3]);
      crown.flare.material.color.setHex(palette.light[0]);
      dust.material.color.setHex(palette.gems[0]);
      dustFine.material.color.setHex(palette.gems[2]);
    },
    setBrightness(value) {
      baseBrightness = value;
      spiral.power.value = 0.5 + 0.58 * value;
      fairy.uPower.value = 0.45 + 0.75 * value;
      risers.uPower.value = 0.4 + 0.78 * value;
      const multiplier = 0.35 + value * 0.86;
      for (const [i, level] of [3.65, 2.15, 2.8].entries()) lights[i].intensity = level * multiplier;
      ambient.intensity = 1.4 * multiplier + 0.25;
      crown.glow.material.opacity = 0.26 + value * 0.44;
      crown.flare.material.opacity = 0.3 + value * 0.46;
      floorGlow.material.opacity = 0.38 + value * 0.32;
      dust.material.opacity = 0.25 + value * 0.57;
    },
    animate(t, dt, motion, musicPlaying = false) {
      burstEnergy = Math.max(0, burstEnergy - dt * 0.72);
      const energy = Math.min(1.5, burstEnergy + (musicPlaying ? 0.52 : 0));
      fairy.uEnergy.value = energy;
      risers.uEnergy.value = energy;
      if (motion <= 0.01) return;
      const pace = 0.65 + 0.55 * motion;
      const starPulse = 0.5 + 0.5 * Math.sin(t * (musicPlaying ? 2.6 : 1.55));
      crown.star.rotation.y = Math.sin(t * 0.42) * 0.53;
      crown.star.material.emissiveIntensity = 0.88 + 0.26 * starPulse + 0.18 * energy;
      crown.loop.rotation.z = Math.sin(t * 0.47) * 0.62;
      crown.glow.scale.setScalar(2.62 + 0.34 * starPulse + 0.25 * energy);
      crown.flare.scale.setScalar(1.92 + 0.36 * starPulse + 0.26 * energy);
      crown.flare.material.rotation = t * 0.16;
      floorGlow.material.opacity = (0.38 + baseBrightness * 0.32) * (0.92 + 0.12 * starPulse + 0.08 * energy);
      dust.rotation.y = t * 0.018;
      dustFine.rotation.y = -t * 0.013;
      risers.uTime.value += dt * pace;
      risers.uDrift.value += dt * pace * (1 + energy * 1.15);
      if (!tree.visible) return;
      spiral.time.value += dt * motion * (1 + 0.35 * energy);
      fairy.uTime.value += dt * pace;
      for (const gem of decorations) {
        gem.rotation.y += dt * 0.18;
      }
    },
  };
}
