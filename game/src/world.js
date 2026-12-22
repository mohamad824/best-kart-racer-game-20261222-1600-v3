// Skyline City circuit: a low-poly polygon GP through a bright midday city.
// Elevated east section on concrete pillars, two overpass decks crossing
// above the track, yellow lattice cranes, teal-window towers, concrete
// barriers and puffy low-poly clouds. Everything is true 3D geometry.
import * as THREE from '../vendor/three/three.module.min.js';
import {
  asphaltTexture, kerbTexture, sandTexture, cityFacadeTexture,
  concreteTexture, plazaTexture, barrierTexture, bannerTexture,
  checkerTexture, itemBoxTexture, rng,
} from './textures.js';

export const ROAD_HALF = 6.5;

// Control points (x, z, elevation). Start/finish on the south straight,
// climbing to the elevated east viaduct, west hairpin above the plaza.
const POINTS = [
  [0, 122, 0], [72, 114, 0.5], [126, 82, 4.0], [150, 26, 9.0],
  [130, -40, 13.0], [82, -80, 11.0], [26, -100, 7.0], [-38, -102, 5.0],
  [-96, -80, 6.0], [-136, -32, 8.0], [-144, 30, 6.0], [-114, 84, 2.5],
  [-58, 114, 0.8],
];

export function makeTrack() {
  const pts = POINTS.map(([x, z, y]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
  const length = curve.getLength();
  const N = 1600;
  const samples = [];
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    tan.y = 0; tan.normalize();
    const nor = new THREE.Vector3(tan.z, 0, -tan.x); // left of travel
    samples.push({ s: u * length, pos, tan, nor });
  }
  function sampleAt(s) {
    const wrapped = ((s % length) + length) % length;
    const f = (wrapped / length) * N;
    const i = Math.floor(f) % N;
    const j = (i + 1) % N;
    const t = f - Math.floor(f);
    const a = samples[i], b = samples[j];
    return {
      pos: a.pos.clone().lerp(b.pos, t),
      tan: a.tan.clone().lerp(b.tan, t).normalize(),
      nor: a.nor.clone().lerp(b.nor, t).normalize(),
    };
  }
  function curvatureAt(s) {
    const a = sampleAt(s - 6).tan, b = sampleAt(s + 14).tan;
    return a.angleTo(b);
  }
  return { curve, length, samples, sampleAt, curvatureAt };
}

function ribbon(track, d0, d1, yOff, mat, vScale = 0.12) {
  const SEG = 640;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const s = (i / SEG) * track.length;
    const { pos: p, nor } = track.sampleAt(s);
    for (const d of [d0, d1]) pos.push(p.x + nor.x * d, p.y + yOff, p.z + nor.z * d);
    uv.push(0, s * vScale, 1, s * vScale);
    if (i < SEG) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

function box(w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function buildWorld(scene, track) {
  const world = new THREE.Group();
  const r = rng(20261223);
  const anim = { clouds: null, cloudBase: [], flags: [], boxes: [], deckCars: [], heli: null, craneHooks: [] };
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // ---- saturated blue sky dome + sun
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP;
      void main(){
        float h = normalize(vP).y;
        vec3 horizon = vec3(0.72, 0.88, 1.0);
        vec3 mid = vec3(0.10, 0.48, 0.98);
        vec3 zenith = vec3(0.02, 0.30, 0.92);
        vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.22, h));
        col = mix(col, zenith, smoothstep(0.20, 0.70, h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  world.add(new THREE.Mesh(new THREE.SphereGeometry(950, 28, 16), skyMat));
  const sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize();

  // ---- city ground plaza
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(620, 56),
    new THREE.MeshStandardMaterial({ map: plazaTexture(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.55;
  ground.receiveShadow = true;
  world.add(ground);
  // green park block inside the loop
  const park = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color: 0x58b368, roughness: 1, flatShading: true }));
  park.rotation.x = -Math.PI / 2;
  park.scale.set(86, 56, 1);
  park.position.set(-6, -0.38, -4);
  park.receiveShadow = true;
  world.add(park);

  // ---- road, kerbs, start line, elevated deck skirt
  world.add(ribbon(track, -ROAD_HALF, ROAD_HALF, 0.02,
    new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.62, side: THREE.DoubleSide })));
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(), roughness: 0.75, side: THREE.DoubleSide });
  world.add(ribbon(track, ROAD_HALF, ROAD_HALF + 1.15, 0.045, kerbMat, 0.30));
  world.add(ribbon(track, -ROAD_HALF - 1.15, -ROAD_HALF, 0.045, kerbMat, 0.30));
  const concreteMat = new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.95 });
  // pale concrete apron under the whole circuit (the viaduct deck)
  world.add(ribbon(track, -ROAD_HALF - 2.1, ROAD_HALF + 2.1, -0.55,
    new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.95, side: THREE.DoubleSide }), 0.05));
  const startSm = track.sampleAt(0);
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF * 2, 3.2),
    new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.7 }));
  startLine.rotation.x = -Math.PI / 2;
  startLine.rotation.z = Math.atan2(startSm.tan.x, startSm.tan.z) + Math.PI / 2;
  startLine.position.copy(startSm.pos); startLine.position.y += 0.06;
  startLine.receiveShadow = true;
  world.add(startLine);

  // gravel shortcut apron inside the west hairpin (construction yard)
  const cutS = track.length * 0.635;
  const cutSm = track.sampleAt(cutS);
  const cut = new THREE.Mesh(
    new THREE.CircleGeometry(15, 32),
    new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 }));
  cut.rotation.x = -Math.PI / 2;
  cut.scale.set(1.5, 0.8, 1);
  cut.position.copy(cutSm.pos).addScaledVector(cutSm.nor, 13);
  cut.position.y = cutSm.pos.y - 0.2;
  cut.receiveShadow = true;
  world.add(cut);
  const shortcut = { s0: cutS - 26, s1: cutS + 26 };

  // ---- support pillars under elevated sections (instanced)
  const pillarSpots = [];
  for (let s = 0; s < track.length; s += 17) {
    const sm = track.sampleAt(s);
    if (sm.pos.y > 2.6) pillarSpots.push(sm);
  }
  const pillars = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.5, 1.9, 1, 10), concreteMat, pillarSpots.length);
  pillarSpots.forEach((sm, i) => {
    dummy.position.set(sm.pos.x, (sm.pos.y - 0.8) / 2 - 0.4, sm.pos.z);
    dummy.scale.set(1, sm.pos.y + 0.4, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    pillars.setMatrixAt(i, dummy.matrix);
  });
  pillars.castShadow = true; pillars.receiveShadow = true;
  world.add(pillars);

  // ---- concrete barrier walls both sides (instanced blocks)
  const barrierSpots = [];
  for (let s = 4; s < track.length; s += 6.1) {
    const sm = track.sampleAt(s);
    for (const side of [-1, 1]) {
      const p = sm.pos.clone().addScaledVector(sm.nor, side * 8.6);
      barrierSpots.push({
        x: p.x, y: sm.pos.y + 0.55, z: p.z,
        yaw: Math.atan2(sm.tan.x, sm.tan.z),
      });
    }
  }
  const barriers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.85, 1.15, 6.15),
    new THREE.MeshStandardMaterial({ map: barrierTexture(), roughness: 0.9 }),
    barrierSpots.length);
  barrierSpots.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.updateMatrix();
    barriers.setMatrixAt(i, dummy.matrix);
  });
  barriers.castShadow = true; barriers.receiveShadow = true;
  world.add(barriers);

  // ---- city towers: instanced boxes, four teal-window facade variants
  const facadeDefs = [
    ['#e3ecf2', '#17a8bf'], ['#d5e2ea', '#0f93b8'],
    ['#f0e9dc', '#1ab0a8'], ['#dbe7e2', '#1288a8'],
  ];
  const towerSpots = [];
  let guard = 0;
  while (towerSpots.length < 150 && guard++ < 6000) {
    const a = r() * Math.PI * 2;
    const dist = 42 + Math.pow(r(), 0.75) * 300;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist * 0.94;
    let nearRoad = false;
    for (let i = 0; i < track.samples.length; i += 12) {
      const p = track.samples[i].pos;
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz < 900) { nearRoad = true; break; }
    }
    if (nearRoad) continue;
    if (Math.abs(x) < 62 && z > 92 && z < 158) continue; // grandstand clearing
    const h = 16 + Math.pow(r(), 1.6) * 58;
    towerSpots.push({
      x, z, h, w: 15 + r() * 15, d: 15 + r() * 15,
      yaw: Math.round(r() * 3) * Math.PI / 2 + (r() - 0.5) * 0.12,
      kind: (r() * 4) | 0,
    });
  }
  facadeDefs.forEach(([base, win], kind) => {
    const spots = towerSpots.filter((t) => t.kind === kind);
    if (!spots.length) return;
    const mat = new THREE.MeshStandardMaterial({
      map: cityFacadeTexture(base, win, 1000 + kind * 733), roughness: 0.92,
    });
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, spots.length);
    spots.forEach((t, i) => {
      dummy.position.set(t.x, t.h / 2 - 0.5, t.z);
      dummy.scale.set(t.w, t.h, t.d);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.55, 0.06, 0.92 + r() * 0.08);
      inst.setColorAt(i, tint);
    });
    inst.castShadow = true; inst.receiveShadow = true;
    world.add(inst);
  });
  // rooftop boxes + water towers + antennas (instanced)
  const roofInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x9fb2bc, roughness: 0.95 }),
    towerSpots.length);
  towerSpots.forEach((t, i) => {
    dummy.position.set(t.x + (r() - 0.5) * t.w * 0.4, t.h + 0.9, t.z + (r() - 0.5) * t.d * 0.4);
    dummy.scale.set(t.w * 0.36, 2.6, t.d * 0.36);
    dummy.rotation.set(0, t.yaw, 0);
    dummy.updateMatrix();
    roofInst.setMatrixAt(i, dummy.matrix);
  });
  roofInst.castShadow = true;
  world.add(roofInst);
  const antennaInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.16, 9, 5),
    new THREE.MeshStandardMaterial({ color: 0x5a6a76, roughness: 0.7 }),
    towerSpots.length);
  towerSpots.forEach((t, i) => {
    dummy.position.set(t.x, t.h + 5.5, t.z);
    dummy.scale.set(1, t.h > 44 ? 1 : 0.001, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    antennaInst.setMatrixAt(i, dummy.matrix);
  });
  world.add(antennaInst);

  // ---- yellow lattice cranes + unfinished concrete frames
  const craneYellow = new THREE.MeshStandardMaterial({ color: 0xffc400, roughness: 0.55, metalness: 0.25 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x39434e, roughness: 0.6, metalness: 0.5 });
  function crane(x, z, yaw, height = 48, jib = 38) {
    const g = new THREE.Group();
    const seg = 6;
    for (let i = 0; i < height / seg; i++) {
      const y = i * seg + seg / 2;
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        g.add(box(0.34, seg, 0.34, craneYellow, lx * 1.05, y, lz * 1.05));
      }
      for (let f = 0; f < 4; f++) {
        const brace = box(0.2, seg * 1.18, 0.2, craneYellow,
          Math.sin(f * Math.PI / 2) * 1.05, y, Math.cos(f * Math.PI / 2) * 1.05);
        brace.rotation.z = (f % 2 ? 1 : -1) * 0.34;
        brace.rotation.x = (f % 2 ? 0 : 0.34) * (f === 0 ? 1 : -1);
        g.add(brace);
      }
      g.add(box(2.5, 0.3, 2.5, craneYellow, 0, i * seg + seg, 0));
    }
    const top = new THREE.Group();
    top.position.y = height;
    top.add(box(3.2, 2.6, 3.2, darkSteel, 0, 1.3, 0)); // cab deck
    const cabGlass = box(1.7, 1.5, 0.2,
      new THREE.MeshStandardMaterial({ color: 0x9fe8ff, roughness: 0.15, metalness: 0.4 }),
      0, 1.5, 1.7);
    top.add(cabGlass);
    // jib lattice reaching forward, counter-jib behind with concrete weights
    for (let i = 0; i < jib / 5; i++) {
      const jx = 3 + i * 5;
      top.add(box(5, 0.3, 0.3, craneYellow, jx, 2.6, -0.85));
      top.add(box(5, 0.3, 0.3, craneYellow, jx, 2.6, 0.85));
      top.add(box(5, 0.3, 0.3, craneYellow, jx, 4.3, 0));
      const diag = box(0.18, 2.1, 0.18, craneYellow, jx, 3.45, -0.45);
      diag.rotation.z = 0.6;
      top.add(diag);
      const diag2 = diag.clone(); diag2.position.z = 0.45; diag2.rotation.z = -0.6;
      top.add(diag2);
    }
    top.add(box(13, 0.35, 0.35, craneYellow, -8, 3.4, -0.8));
    top.add(box(13, 0.35, 0.35, craneYellow, -8, 3.4, 0.8));
    top.add(box(3.4, 4.6, 2.6, concreteMat, -14.5, 1.2, 0));
    const apex = box(0.4, 8.5, 0.4, craneYellow, 0, 6.5, 0);
    top.add(apex);
    const tie = box(jib * 0.92, 0.09, 0.09, darkSteel, jib * 0.46, 7.4, 0);
    tie.rotation.z = -0.115;
    top.add(tie);
    // trolley cable + hook + hanging steel beams
    const hook = new THREE.Group();
    const cableLen = height * 0.52;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, cableLen, 5), darkSteel);
    cable.position.y = -cableLen / 2;
    hook.add(cable);
    hook.add(box(1.1, 1.1, 1.1, darkSteel, 0, -cableLen, 0));
    for (let i = 0; i < 3; i++) {
      hook.add(box(9, 0.55, 0.55,
        new THREE.MeshStandardMaterial({ color: 0x8a97a3, metalness: 0.7, roughness: 0.4 }),
        0, -cableLen - 1.1 - i * 0.62, (i - 1) * 0.75));
    }
    hook.position.set(jib * 0.72, 2.6, 0);
    top.add(hook);
    g.add(top);
    g.position.set(x, -0.5, z);
    g.rotation.y = yaw;
    world.add(g);
    anim.craneHooks.push({ top, hook, phase: r() * 9 });
    return g;
  }
  function concreteFrame(x, z, yaw, floors = 6) {
    const g = new THREE.Group();
    for (let f = 0; f <= floors; f++) {
      g.add(box(24, 0.9, 18, concreteMat, 0, f * 5.2, 0));
      if (f < floors) {
        for (const [cx, cz] of [[-11, -8], [0, -8], [11, -8], [-11, 8], [0, 8], [11, 8], [-11, 0], [11, 0]]) {
          g.add(box(1.1, 5.2, 1.1, concreteMat, cx, f * 5.2 + 2.6, cz));
        }
      }
    }
    g.position.set(x, -0.5, z);
    g.rotation.y = yaw;
    world.add(g);
  }
  // hero crane inside the elevated east corner (cover backdrop)
  const craneSm = track.sampleAt(track.length * 0.215);
  const cranePos = craneSm.pos.clone().addScaledVector(craneSm.nor, 34);
  crane(cranePos.x, cranePos.z, 2.4, 52, 42);
  concreteFrame(cranePos.x - 26, cranePos.z + 14, 0.4, 6);
  const crane2Sm = track.sampleAt(track.length * 0.03);
  const crane2Pos = crane2Sm.pos.clone().addScaledVector(crane2Sm.nor, -34);
  crane(crane2Pos.x, crane2Pos.z, -0.7, 44, 36);
  concreteFrame(crane2Pos.x + 24, crane2Pos.z + 6, -0.2, 5);
  const crane3Sm = track.sampleAt(track.length * 0.62);
  const crane3Pos = crane3Sm.pos.clone().addScaledVector(crane3Sm.nor, 30);
  crane(crane3Pos.x, crane3Pos.z, 1.1, 46, 38);

  // ---- overpass decks crossing above the circuit, with traffic
  const carCols = [0xd8232a, 0x2456a8, 0xf2c14e, 0xf2f0ea, 0x2e9e5b, 0xff7a1a];
  function overpass(frac, deckYawOff = 0) {
    const sm = track.sampleAt(track.length * frac);
    const deckY = sm.pos.y + 10.5;
    const g = new THREE.Group();
    const deck = box(104, 1.3, 13, concreteMat, 0, 0, 0);
    g.add(deck);
    const deckRoad = box(104, 0.18, 11.4,
      new THREE.MeshStandardMaterial({ color: 0x3c4652, roughness: 0.7 }), 0, 0.75, 0);
    g.add(deckRoad);
    for (const side of [-1, 1]) {
      g.add(box(104, 1.15, 0.55, concreteMat, 0, 1.15, side * 6.2));
      g.add(box(104, 0.34, 0.6,
        new THREE.MeshStandardMaterial({ color: 0xd8232a, roughness: 0.7 }),
        0, 1.85, side * 6.2));
    }
    for (const px of [-38, -17, 17, 38]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, deckY + 0.5, 10), concreteMat);
      pillar.position.set(px, -(deckY / 2) - 0.2, 0);
      pillar.castShadow = true; pillar.receiveShadow = true;
      g.add(pillar);
    }
    // low-poly traffic gliding across the deck
    for (let i = 0; i < 5; i++) {
      const car = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: carCols[(r() * carCols.length) | 0], roughness: 0.4, metalness: 0.3,
      });
      car.add(box(4.4, 0.85, 1.95, bodyMat, 0, 0.62, 0));
      car.add(box(2.3, 0.75, 1.75,
        new THREE.MeshStandardMaterial({ color: 0x22303c, roughness: 0.2, metalness: 0.4 }),
        -0.15, 1.32, 0));
      for (const [wx, wz] of [[-1.5, -0.95], [1.5, -0.95], [-1.5, 0.95], [1.5, 0.95]]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12),
          new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9 }));
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.42, wz);
        car.add(wheel);
      }
      const lane = i % 2 ? 2.9 : -2.9;
      car.position.set(-48 + i * 21 + r() * 6, 0.85, lane);
      if (lane < 0) car.rotation.y = Math.PI;
      g.add(car);
      anim.deckCars.push({ car, dir: lane < 0 ? -1 : 1, speed: 13 + r() * 7 });
    }
    g.position.set(sm.pos.x, deckY, sm.pos.z);
    g.rotation.y = Math.atan2(sm.nor.x, sm.nor.z) + Math.PI / 2 + deckYawOff;
    world.add(g);
  }
  overpass(0.195, 0.22);   // above the elevated east corner (cover)
  overpass(0.80, -0.15);   // above the west straight

  // ---- grandstand with instanced crowd (outside the start straight)
  const gs = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d99a6, metalness: 0.8, roughness: 0.4 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1470c8, roughness: 0.8 });
  for (let tier = 0; tier < 6; tier++) {
    gs.add(box(64, 1.1, 2.6, seatMat, 0, 1.6 + tier * 1.55, -tier * 2.5));
  }
  gs.add(box(66, 0.5, 19, steel, 0, 0.4, -6));
  const gsRoof = box(68, 0.4, 20,
    new THREE.MeshStandardMaterial({ color: 0xf4f7f9, roughness: 0.6 }), 0, 13.6, -6.5);
  gsRoof.rotation.x = 0.13;
  gs.add(gsRoof);
  for (const px of [-31, -16, 0, 16, 31]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 13.4, 8), steel);
    post.position.set(px, 6.7, 2.2); post.castShadow = true;
    gs.add(post);
  }
  const crowdCount = 6 * 80;
  const crowd = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.30, 0.55, 3, 7),
    new THREE.MeshStandardMaterial({ roughness: 0.9 }), crowdCount);
  const heads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.24, 8, 6),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), crowdCount);
  let ci = 0;
  for (let tier = 0; tier < 6; tier++) {
    for (let i = 0; i < 80; i++) {
      const x = -29.5 + i * 0.75 + (r() - 0.5) * 0.2;
      const y = 2.6 + tier * 1.55, z = -tier * 2.5;
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(0.9 + r() * 0.25);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      crowd.setMatrixAt(ci, dummy.matrix);
      tint.setHSL(r(), 0.75, 0.45 + r() * 0.25);
      crowd.setColorAt(ci, tint);
      dummy.position.y = y + 0.78;
      dummy.updateMatrix();
      heads.setMatrixAt(ci, dummy.matrix);
      tint.setHSL(0.07 + r() * 0.04, 0.55, 0.45 + r() * 0.3);
      heads.setColorAt(ci, tint);
      ci++;
    }
  }
  gs.add(crowd, heads);
  const gsBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(62, 3.4),
    new THREE.MeshStandardMaterial({
      map: bannerTexture('SKYLINE CITY GRAND PRIX ★ GOLDEN SKYLINE CUP', '#0b3d91', '#ffd94d'),
      roughness: 0.7,
    }));
  gsBanner.position.set(0, 11.2, 2.45);
  gs.add(gsBanner);
  const gsSm = track.sampleAt(track.length - 18);
  gs.position.copy(gsSm.pos).addScaledVector(gsSm.nor, -22);
  gs.position.y = gsSm.pos.y - 0.4;
  gs.rotation.y = Math.atan2(gsSm.tan.x, gsSm.tan.z) - Math.PI / 2;
  world.add(gs);

  // ---- start gantry: truss towers, banner, start lights, flags
  const gantry = new THREE.Group();
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x2b3440, metalness: 0.7, roughness: 0.45 });
  for (const side of [-1, 1]) {
    gantry.add(box(0.7, 9.5, 0.7, trussMat, side * 8.6, 4.75, 0));
    gantry.add(box(0.5, 9.5, 0.5, trussMat, side * 8.6, 4.75, 1.6));
    for (let i = 0; i < 6; i++) {
      const brace = box(0.16, 2.0, 0.16, trussMat, side * 8.6, 1 + i * 1.55, 0.8);
      brace.rotation.x = (i % 2 ? 1 : -1) * 0.7;
      gantry.add(brace);
    }
  }
  gantry.add(box(18.4, 0.7, 0.7, trussMat, 0, 9.3, 0));
  gantry.add(box(18.4, 0.7, 0.7, trussMat, 0, 9.3, 1.6));
  const gBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(17.6, 2.5),
    new THREE.MeshStandardMaterial({
      map: bannerTexture('SKYLINE CITY GP', '#d8232a', '#ffffff'),
      side: THREE.DoubleSide, roughness: 0.65,
    }));
  gBanner.position.set(0, 8.0, 0.8);
  gBanner.rotation.y = Math.PI; // face the approaching grid
  gantry.add(gBanner);
  gantry.add(box(3.6, 1.0, 0.5, trussMat, 0, 6.35, 0.8));
  const startLights = [];
  for (let i = 0; i < 5; i++) {
    const lamp = new THREE.Mesh(
      new THREE.CircleGeometry(0.30, 18),
      new THREE.MeshStandardMaterial({ color: 0x330d0d, emissive: 0x000000 }));
    lamp.position.set(-1.35 + i * 0.675, 6.35, 0.53);
    lamp.rotation.y = Math.PI;
    gantry.add(lamp);
    startLights.push(lamp);
  }
  const flagCols = [0xd8232a, 0xffd94d, 0x1470c8, 0x2e9e5b, 0xff7a1a, 0xffffff];
  for (let i = 0; i < 9; i++) {
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.0, 6, 1),
      new THREE.MeshStandardMaterial({
        color: flagCols[i % flagCols.length], side: THREE.DoubleSide, roughness: 0.85,
      }));
    flag.position.set(-8 + i * 2, 10.25, 0.8);
    gantry.add(flag);
    anim.flags.push({ mesh: flag, phase: i * 0.8 });
  }
  gantry.position.copy(startSm.pos);
  gantry.rotation.y = Math.atan2(startSm.tan.x, startSm.tan.z) - Math.PI / 2;
  world.add(gantry);

  // ---- billboards, street lamps, city trees, traffic cones
  const boardTexts = [
    ['SKYLINE CUP ★', '#0b3d91', '#ffd94d'], ['POLYGON COLA', '#d8232a', '#ffffff'],
    ['TURBO TIRES', '#14161a', '#ffd94d'], ['CITY BANK', '#f2f0ea', '#0b3d91'],
    ['VON BLITZ RACING', '#3a1454', '#ff9de2'], ['METRO HOTEL', '#0d7a6e', '#ffffff'],
  ];
  for (let i = 0; i < 20; i++) {
    const s = (i / 20) * track.length + 20;
    const sm = track.sampleAt(s);
    const side = i % 2 ? 1 : -1;
    const [txt, bg, fg] = boardTexts[i % boardTexts.length];
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 2.1),
      new THREE.MeshStandardMaterial({ map: bannerTexture(txt, bg, fg), roughness: 0.7, side: THREE.DoubleSide }));
    const p = sm.pos.clone().addScaledVector(sm.nor, side * 12.5);
    board.position.set(p.x, sm.pos.y + 2.6, p.z);
    board.rotation.y = Math.atan2(sm.tan.x, sm.tan.z) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    board.castShadow = true;
    world.add(board);
    const leg = box(0.35, 2.2, 0.35, steel, p.x, sm.pos.y + 0.6, p.z);
    world.add(leg);
  }
  const lampSpots = [];
  for (let s = 14; s < track.length; s += 34) {
    const sm = track.sampleAt(s);
    const side = (s / 34) % 2 < 1 ? 1 : -1;
    const p = sm.pos.clone().addScaledVector(sm.nor, side * 10.2);
    lampSpots.push({ x: p.x, y: sm.pos.y, z: p.z, yaw: Math.atan2(-side * sm.nor.x, -side * sm.nor.z) });
  }
  const lampPoles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.2, 7.5, 7), steel, lampSpots.length);
  const lampArms = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.22, 0.22, 3.4), steel, lampSpots.length);
  lampSpots.forEach((l, i) => {
    dummy.position.set(l.x, l.y + 3.75, l.z);
    dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(
      l.x + Math.sin(l.yaw) * 1.6, l.y + 7.4, l.z + Math.cos(l.yaw) * 1.6);
    dummy.rotation.set(0, l.yaw, 0);
    dummy.updateMatrix();
    lampArms.setMatrixAt(i, dummy.matrix);
  });
  lampPoles.castShadow = true;
  world.add(lampPoles, lampArms);

  const treeSpots = [];
  guard = 0;
  while (treeSpots.length < 130 && guard++ < 3000) {
    const a = r() * Math.PI * 2;
    const dist = 24 + Math.pow(r(), 0.8) * 190;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist * 0.94;
    let nearRoad = false;
    for (let i = 0; i < track.samples.length; i += 12) {
      const p = track.samples[i].pos;
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz < 240) { nearRoad = true; break; }
    }
    if (!nearRoad) treeSpots.push([x, z, 0.8 + r() * 0.7]);
  }
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.24, 2.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 1, flatShading: true }),
    treeSpots.length);
  const canopies = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.9, 0),
    new THREE.MeshStandardMaterial({ color: 0x3da35d, roughness: 0.95, flatShading: true }),
    treeSpots.length);
  treeSpots.forEach(([x, z, sc], i) => {
    dummy.position.set(x, 0.6 * sc, z);
    dummy.scale.setScalar(sc); dummy.rotation.set(0, r() * 3, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 3.1 * sc;
    dummy.scale.set(sc, sc * 1.15, sc);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.36 + r() * 0.04, 0.55, 0.34 + r() * 0.12);
    canopies.setColorAt(i, tint);
  });
  canopies.castShadow = true;
  world.add(trunks, canopies);

  const coneSpots = [];
  for (let i = 0; i < 26; i++) {
    const s = cutS - 34 + i * 2.8;
    const sm = track.sampleAt(s);
    const p = sm.pos.clone().addScaledVector(sm.nor, ROAD_HALF + 2.2);
    coneSpots.push([p.x, sm.pos.y, p.z]);
  }
  const cones = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.42, 1.05, 10),
    new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.8 }),
    coneSpots.length);
  coneSpots.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 0.52, z);
    dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    cones.setMatrixAt(i, dummy.matrix);
  });
  cones.castShadow = true;
  world.add(cones);

  // ---- puffy low-poly clouds (instanced icosahedron puffs)
  const puffCount = 150;
  const clouds = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 1, flatShading: true,
      emissive: 0x8fb8dd, emissiveIntensity: 0.28,
    }), puffCount);
  for (let i = 0; i < puffCount; i++) {
    const cluster = (i / 6) | 0;
    const ca = cluster * 2.39996; // golden-angle spread
    const cdist = 150 + (cluster % 9) * 46;
    const cx = Math.cos(ca) * cdist, cz = Math.sin(ca) * cdist;
    const cy = 96 + (cluster % 5) * 15;
    anim.cloudBase.push({
      x: cx + (r() - 0.5) * 34, y: cy + (r() - 0.5) * 7, z: cz + (r() - 0.5) * 16,
      sx: 13 + r() * 15, sy: 5.5 + r() * 4.5, sz: 9 + r() * 8,
      rot: r() * Math.PI,
    });
  }
  anim.clouds = clouds;
  world.add(clouds);

  // ---- TV helicopter circling the circuit
  const heli = new THREE.Group();
  const heliBody = box(5.6, 2.2, 2.4,
    new THREE.MeshStandardMaterial({ color: 0xd8232a, roughness: 0.4, metalness: 0.25 }), 0, 0, 0);
  heli.add(heliBody);
  heli.add(box(1.8, 1.6, 2.0,
    new THREE.MeshStandardMaterial({ color: 0x9fe8ff, roughness: 0.15, metalness: 0.4 }), 2.6, 0.15, 0));
  heli.add(box(5.2, 0.7, 0.7,
    new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.5 }), -5.2, 0.55, 0));
  heli.add(box(0.5, 2.0, 0.24,
    new THREE.MeshStandardMaterial({ color: 0xd8232a, roughness: 0.5 }), -7.7, 1.1, 0));
  const rotor = box(13.5, 0.14, 0.85,
    new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.6 }), 0, 1.75, 0);
  heli.add(rotor);
  const rotor2 = box(0.85, 0.14, 13.5, rotor.material, 0, 1.75, 0);
  heli.add(rotor2);
  for (const side of [-1, 1]) {
    heli.add(box(4.6, 0.22, 0.22, steel, 0, -1.75, side * 1.25));
  }
  world.add(heli);
  anim.heli = { obj: heli, rotor, rotor2 };

  // ---- item boxes
  const boxTex = itemBoxTexture();
  const boxMat = new THREE.MeshPhysicalMaterial({
    map: boxTex, emissive: 0x6644cc, emissiveIntensity: 0.55,
    emissiveMap: boxTex, roughness: 0.25, clearcoat: 0.8,
  });
  for (const frac of [0.07, 0.21, 0.36, 0.51, 0.66, 0.81, 0.93]) {
    for (const d of [-3.4, 0, 3.4]) {
      const s = track.length * frac;
      const sm = track.sampleAt(s);
      const cube = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), boxMat);
      const p = sm.pos.clone().addScaledVector(sm.nor, d);
      cube.position.set(p.x, sm.pos.y + 1.35, p.z);
      cube.castShadow = true;
      world.add(cube);
      anim.boxes.push({ mesh: cube, s, d, active: true, timer: 0, baseY: sm.pos.y + 1.35 });
    }
  }

  scene.add(world);

  function animate(t, dt) {
    // clouds drift east and wrap
    if (anim.clouds) {
      anim.cloudBase.forEach((c, i) => {
        const x = ((c.x + t * 2.2 + 620) % 1240) - 620;
        dummy.position.set(x, c.y, c.z);
        dummy.scale.set(c.sx, c.sy, c.sz);
        dummy.rotation.set(0, c.rot, 0);
        dummy.updateMatrix();
        anim.clouds.setMatrixAt(i, dummy.matrix);
      });
      anim.clouds.instanceMatrix.needsUpdate = true;
    }
    for (const c of anim.deckCars) {
      c.car.position.x += c.dir * c.speed * dt;
      if (c.car.position.x > 54) c.car.position.x = -54;
      if (c.car.position.x < -54) c.car.position.x = 54;
    }
    for (const cr of anim.craneHooks) {
      cr.top.rotation.y = Math.sin(t * 0.07 + cr.phase) * 0.55;
      cr.hook.rotation.z = Math.sin(t * 0.5 + cr.phase) * 0.045;
      cr.hook.rotation.x = Math.cos(t * 0.42 + cr.phase) * 0.04;
    }
    if (anim.heli) {
      const a = t * 0.055;
      anim.heli.obj.position.set(Math.cos(a) * 128, 58 + Math.sin(t * 0.4) * 3.5,
        Math.sin(a) * 104);
      anim.heli.obj.rotation.y = -a - Math.PI / 2;
      anim.heli.obj.rotation.z = 0.14;
      anim.heli.rotor.rotation.y = t * 22;
      anim.heli.rotor2.rotation.y = t * 22;
    }
    for (const f of anim.flags) {
      const posAttr = f.mesh.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        posAttr.setZ(i, Math.sin(t * 6 + f.phase + x * 2.4) * 0.16 * (x + 0.85));
      }
      posAttr.needsUpdate = true;
    }
    for (const b of anim.boxes) {
      if (!b.active) continue;
      b.mesh.rotation.y = t * 2.2;
      b.mesh.rotation.x = Math.sin(t * 1.7) * 0.35;
      b.mesh.position.y = b.baseY + Math.sin(t * 2.6 + b.s) * 0.22;
    }
  }

  return { animate, startLights, boxes: anim.boxes, shortcut, sunDir };
}
