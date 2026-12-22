// Skyline City Grand Prix — game logic.
// Eight karts race three laps of a low-poly polygon city circuit. The
// player starts last; Baron von Blitz holds pole and the Golden Skyline Cup.
// Arcade spline physics: progress along the track + lateral offset, with
// drifting, items, rubber-banded rivals and a dirt shortcut.
import * as THREE from '../vendor/three/three.module.min.js';
import { makeTrack, buildWorld, ROAD_HALF } from './world.js';
import { buildKart } from './kart.js';
import { puffTexture, rng } from './textures.js';
import { GameAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const TEST = params.get('test') === '1';
const LAPS = 3;

// ---------- renderer / scene / light ----------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xa8d4f8, 320, 900);
const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 2400);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const track = makeTrack();
const world = buildWorld(scene, track);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x8a9aa8, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.7);
sun.position.copy(world.sunDir).multiplyScalar(320);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
sun.shadow.camera.near = 120; sun.shadow.camera.far = 560;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const bounce = new THREE.DirectionalLight(0xa8d4f0, 0.45);
bounce.position.set(-140, 90, -180);
scene.add(bounce);

// ---------- racers ----------
const SPECS = [
  { name: 'YOU', num: 7, color: 0xd81f2e, accent: 0xf5f2ea, suit: 0x1c2026, helmet: 0xf5f2ea, rim: 0x23262c, ringCss: '#c81f2e', skill: 1 },
  { name: 'BARON VON BLITZ', num: 1, color: 0x2a1245, accent: 0xff4fd8, suit: 0x241038, helmet: 0x180a2e, rim: 0x8a5cff, ringCss: '#3a1454', skill: 1.035, boss: true },
  { name: 'PIA PINE', num: 3, color: 0x1e9e5a, accent: 0xffffff, suit: 0x14703f, helmet: 0x1e9e5a, rim: 0xdfe6ee, ringCss: '#14703f', skill: 0.985 },
  { name: 'MARCO LAGO', num: 5, color: 0x1466d8, accent: 0x7ae0ff, suit: 0x0f4a9e, helmet: 0x1466d8, rim: 0xdfe6ee, ringCss: '#0f4a9e', skill: 0.975 },
  { name: 'SOFIA SUMMIT', num: 9, color: 0xff7a1a, accent: 0x3a1454, suit: 0xd85f0d, helmet: 0xff8c2e, rim: 0x2b2f36, ringCss: '#d85f0d', skill: 0.965 },
  { name: 'OTTO OKTANE', num: 4, color: 0xf2c14e, accent: 0x14161a, suit: 0x2b2f36, helmet: 0xf2c14e, rim: 0x14161a, ringCss: '#b8860b', skill: 0.955 },
  { name: 'LENA LIFT', num: 6, color: 0xff4f8c, accent: 0xffffff, suit: 0xc22e66, helmet: 0xff6aa5, rim: 0xffffff, ringCss: '#c22e66', skill: 0.945 },
  { name: 'FRITZ FROST', num: 8, color: 0xe8f2f8, accent: 0x1466d8, suit: 0x5d8aa8, helmet: 0xffffff, rim: 0x1466d8, ringCss: '#5d8aa8', skill: 0.935 },
];
const rand = rng(777);
const racers = SPECS.map((spec, i) => {
  const kart = buildKart(spec);
  if (i > 1) kart.traverse((o) => { o.castShadow = false; }); // hero+boss cast
  scene.add(kart);
  return {
    spec, kart, isPlayer: i === 0, grid: i,
    sRaw: 0, d: 0, speed: 0, dVel: 0, yawOff: 0, spinYaw: 0,
    drift: { active: false, dir: 0, charge: 0 },
    boost: 0, spin: 0, shield: 0, star: 0, item: null,
    lanePhase: rand() * 20, laneAmp: 2.2 + rand() * 1.6,
    finished: false, finishTime: 0, lapStart: 0, bestLap: Infinity,
    lastLap: 1, wheelSpin: 0, bumpCd: 0,
  };
});
const player = racers[0];
const boss = racers[1];

// grid: boss on pole, player last; two columns behind the line
function placeGrid() {
  const order = [boss, ...racers.slice(2), player];
  order.forEach((r, i) => {
    r.sRaw = -9 - Math.floor(i / 2) * 7.5;
    r.d = (i % 2 ? 2.7 : -2.7);
    r.speed = 0; r.dVel = 0; r.yawOff = 0; r.spinYaw = 0;
    r.boost = 0; r.spin = 0; r.shield = 0; r.star = 0; r.item = null;
    r.drift = { active: false, dir: 0, charge: 0 };
    r.finished = false; r.finishTime = 0; r.bestLap = Infinity; r.lastLap = 1;
  });
}

function racerPos(r) {
  const sm = track.sampleAt(r.sRaw);
  const pos = sm.pos.clone().addScaledVector(sm.nor, r.d);
  pos.y = sm.pos.y + 0.02;
  return { pos, tan: sm.tan, nor: sm.nor };
}
function syncKart(r, dt) {
  const { pos, tan } = racerPos(r);
  r.kart.position.copy(pos);
  const baseYaw = Math.atan2(tan.x, tan.z);
  r.kart.rotation.set(0, baseYaw + r.yawOff + r.spinYaw, 0);
  // body roll into corners and pitch under boost
  r.kart.rotation.z = THREE.MathUtils.clamp(-r.dVel * 0.012, -0.14, 0.14)
    + (r.drift.active ? -r.drift.dir * 0.07 : 0);
  r.kart.rotation.x = r.boost > 0 ? -0.035 : 0;
  r.wheelSpin += (r.speed / 0.36) * dt;
  for (const w of r.kart.userData.wheels) w.rotation.x = r.wheelSpin;
  r.kart.userData.wheelGrp.rotation.z = -r.dVel * 0.05;
  r.kart.userData.helmet.rotation.y = THREE.MathUtils.clamp(r.dVel * 0.03, -0.5, 0.5);
  r.kart.userData.bubble.visible = r.shield > 0;
  if (r.shield > 0) {
    const p = 1 + Math.sin(performance.now() * 0.008) * 0.03;
    r.kart.userData.bubble.scale.set(p, 0.82 * p, 1.25 * p);
  }
  const flaming = r.boost > 0 || r.star > 0;
  for (const f of r.kart.userData.flames) {
    f.visible = flaming;
    if (flaming) {
      const s = 0.85 + Math.random() * 0.55;
      f.scale.set(s, s * (1.2 + Math.random() * 0.7), s);
      f.material.color.setHex(r.star > 0 ? 0xffe94d : (r.boost > 1.2 ? 0x7ae0ff : 0xffa63d));
    }
  }
}

// ---------- particles: smoke, sparkles, skid marks, confetti ----------
const puffTex = puffTexture();
const smokePool = [];
for (let i = 0; i < 150; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: puffTex, transparent: true, opacity: 0, depthWrite: false,
  }));
  sp.visible = false;
  scene.add(sp);
  smokePool.push({ sp, life: 0, maxLife: 1, vel: new THREE.Vector3(), grow: 1, baseOpacity: 0.5 });
}
let smokeIdx = 0;
function puff(pos, vel, color, size, life, opacity = 0.5, grow = 2.2) {
  const p = smokePool[smokeIdx++ % smokePool.length];
  p.sp.visible = true;
  p.sp.position.copy(pos);
  p.sp.material.color.setHex(color);
  p.sp.scale.setScalar(size);
  p.vel.copy(vel);
  p.life = life; p.maxLife = life;
  p.baseOpacity = opacity; p.grow = grow;
}
function updateSmoke(dt) {
  for (const p of smokePool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sp.visible = false; p.sp.material.opacity = 0; continue; }
    const t = p.life / p.maxLife;
    p.sp.position.addScaledVector(p.vel, dt);
    p.vel.y += dt * 1.1;
    p.vel.multiplyScalar(1 - dt * 1.6);
    const s = p.sp.scale.x + p.grow * dt;
    p.sp.scale.setScalar(s);
    p.sp.material.opacity = p.baseOpacity * Math.min(1, t * 2.2);
  }
}

const skidPool = [];
const skidMat = new THREE.MeshBasicMaterial({
  color: 0x101114, transparent: true, opacity: 0.5, depthWrite: false,
});
for (let i = 0; i < 220; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.5), skidMat.clone());
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  scene.add(m);
  skidPool.push({ m, life: 0 });
}
let skidIdx = 0;
function skidMark(pos, yaw) {
  const s = skidPool[skidIdx++ % skidPool.length];
  s.m.visible = true;
  s.m.position.set(pos.x, pos.y + 0.055, pos.z);
  s.m.rotation.z = -yaw;
  s.m.material.opacity = 0.5;
  s.life = 7;
}
function updateSkids(dt) {
  for (const s of skidPool) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.m.visible = false; continue; }
    s.m.material.opacity = Math.min(0.5, s.life * 0.12);
  }
}

const CONFETTI_N = 340;
const confetti = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.22, 0.34),
  new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONFETTI_N);
confetti.visible = false;
confetti.frustumCulled = false;
scene.add(confetti);
const confettiState = [];
{
  const cols = [0xc81f2e, 0xffd94d, 0x2456a8, 0x2e9e5b, 0xff4fd8, 0xff7a1a, 0xffffff];
  const c = new THREE.Color();
  for (let i = 0; i < CONFETTI_N; i++) {
    confettiState.push({
      pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      rot: new THREE.Euler(rand() * 3, rand() * 3, rand() * 3),
      spin: new THREE.Vector3(rand() * 6 - 3, rand() * 6 - 3, rand() * 6 - 3),
      life: 0,
    });
    confetti.setColorAt(i, c.setHex(cols[i % cols.length]));
  }
}
function burstConfetti(center) {
  confetti.visible = true;
  for (const p of confettiState) {
    p.pos.copy(center).add(new THREE.Vector3(
      (rand() - 0.5) * 14, rand() * 7, (rand() - 0.5) * 14));
    p.vel.set((rand() - 0.5) * 5, 2.5 + rand() * 4.5, (rand() - 0.5) * 5);
    p.life = 5 + rand() * 3.5;
  }
}
const confDummy = new THREE.Object3D();
function updateConfetti(dt) {
  if (!confetti.visible) return;
  let alive = false;
  confettiState.forEach((p, i) => {
    if (p.life > 0) {
      alive = true;
      p.life -= dt;
      p.vel.y -= dt * 3.4;
      p.vel.x += Math.sin(performance.now() * 0.004 + i) * dt * 2.4;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt; p.rot.z += p.spin.z * dt;
    }
    confDummy.position.copy(p.pos);
    confDummy.rotation.copy(p.rot);
    confDummy.scale.setScalar(p.life > 0 ? 1 : 0.001);
    confDummy.updateMatrix();
    confetti.setMatrixAt(i, confDummy.matrix);
  });
  confetti.instanceMatrix.needsUpdate = true;
  if (!alive) confetti.visible = false;
}

// ---------- items ----------
const ITEMS = {
  turbo: { icon: '🔥', name: 'TURBO' },
  rocket: { icon: '🚀', name: 'ROCKET' },
  shield: { icon: '🛡️', name: 'SHIELD' },
  oil: { icon: '🛢️', name: 'OIL SLICK' },
  star: { icon: '⭐', name: 'SUPER STAR' },
};
const rockets = [];
const oils = [];
const rocketProto = (() => {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.75, 6, 14),
    new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.35, metalness: 0.3 }));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.45, 14),
    new THREE.MeshStandardMaterial({ color: 0xc81f2e, roughness: 0.4 }));
  nose.rotation.x = Math.PI / 2; nose.position.z = 0.72;
  g.add(nose);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xc81f2e, roughness: 0.5 }));
    const a = i * Math.PI / 2 + Math.PI / 4;
    fin.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, -0.5);
    fin.rotation.z = a;
    g.add(fin);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: puffTex, color: 0xffa63d, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(1.5);
  glow.position.z = -0.85;
  g.add(glow);
  return g;
})();
const oilMat = new THREE.MeshPhysicalMaterial({
  color: 0x14101e, roughness: 0.08, metalness: 0.4, clearcoat: 1,
  transparent: true, opacity: 0.92,
});

const audio = new GameAudio();
const exercised = { drift: false, turbo: false, rocket: false, shield: false, oil: false, star: false, shortcut: false };

function grantItem(r) {
  if (r.item) return;
  const rank = ranking().indexOf(r);
  const roll = Math.random();
  let item;
  if (rank <= 1) item = roll < 0.4 ? 'oil' : roll < 0.7 ? 'shield' : 'turbo';
  else if (rank >= 6) item = roll < 0.3 ? 'star' : roll < 0.62 ? 'rocket' : 'turbo';
  else item = ['turbo', 'rocket', 'shield', 'oil', 'star'][(Math.random() * 5) | 0];
  r.item = item;
  if (r.isPlayer) { audio.pickup(); updateItemHud(); }
}

function useItem(r) {
  if (!r.item || r.spin > 0) return;
  const item = r.item;
  r.item = null;
  if (r.isPlayer) { exercised[item] = true; updateItemHud(); }
  if (item === 'turbo') {
    r.boost = Math.max(r.boost, 2.4);
    if (r.isPlayer) audio.boost();
  } else if (item === 'shield') {
    r.shield = 12;
    if (r.isPlayer) audio.shield();
  } else if (item === 'star') {
    r.star = 6.5;
    r.boost = Math.max(r.boost, 6.5);
    if (r.isPlayer) audio.star();
  } else if (item === 'rocket') {
    const mesh = rocketProto.clone();
    scene.add(mesh);
    rockets.push({ mesh, owner: r, sRaw: r.sRaw + 3, d: r.d, speed: r.speed + 34, life: 6 });
    if (r.isPlayer) audio.rocket();
  } else if (item === 'oil') {
    const sm = track.sampleAt(r.sRaw - 3.5);
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24), oilMat);
    mesh.rotation.x = -Math.PI / 2;
    const p = sm.pos.clone().addScaledVector(sm.nor, r.d);
    mesh.position.set(p.x, sm.pos.y + 0.07, p.z);
    mesh.scale.set(1, 1.5, 1);
    scene.add(mesh);
    oils.push({ mesh, owner: r, sMod: ((r.sRaw - 3.5) % track.length + track.length) % track.length, d: r.d, age: 0 });
    if (r.isPlayer) audio.oil();
  }
}

function hitRacer(victim, byPlayer) {
  if (victim.star > 0) return false;
  if (victim.shield > 0) {
    victim.shield = 0;
    const { pos } = racerPos(victim);
    for (let i = 0; i < 10; i++) {
      puff(pos.clone().add(new THREE.Vector3(0, 0.8, 0)),
        new THREE.Vector3((rand() - 0.5) * 6, rand() * 4, (rand() - 0.5) * 6),
        0x7ae0ff, 0.7, 0.6, 0.8);
    }
    return true;
  }
  victim.spin = 1.35;
  victim.speed *= 0.32;
  victim.drift.active = false;
  victim.drift.charge = 0;
  if (victim.isPlayer) { audio.hit(); shake = 0.55; showMsg('', 'SPUN OUT!'); }
  else if (byPlayer) showMsg('', victim.spec.name + ' SPUN!');
  return true;
}

// ---------- game state ----------
let state = 'menu'; // menu | countdown | racing | finished
let paused = false;
let raceTime = 0;
let countdownT = 0;
let lastCount = 9;
let shake = 0;
let finishShown = false;
let msgTimer = 0;
let elapsed = 0;

const $ = (id) => document.getElementById(id);
const hudEls = {
  pos: $('pos'), lap: $('lap'), timer: $('timer'), best: $('bestLap'),
  speed: $('speed'), itemIcon: $('itemIcon'), itemName: $('itemName'),
  driftFill: $('driftFill'), big: $('bigMsg'), sub: $('subMsg'),
  menu: $('menu'), finish: $('finish'), pause: $('pauseTag'),
};
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function ranking() {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.sRaw - a.sRaw;
  });
}
function fmtTime(t) {
  if (!isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
function showMsg(big, sub = '', hold = 1.5) {
  hudEls.big.textContent = big;
  hudEls.sub.textContent = sub;
  msgTimer = hold;
}
function updateItemHud() {
  if (player.item) {
    hudEls.itemIcon.textContent = ITEMS[player.item].icon;
    hudEls.itemName.textContent = ITEMS[player.item].name;
  } else {
    hudEls.itemIcon.textContent = '·';
    hudEls.itemName.textContent = 'NO ITEM';
  }
}

// ---------- input ----------
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false, drift: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ' && state === 'racing') useItem(player);
  if ((e.key === 'p' || e.key === 'P') && (state === 'racing' || state === 'countdown')) {
    paused = !paused;
    hudEls.pause.style.display = paused ? 'block' : 'none';
  }
  if ((e.key === 'r' || e.key === 'R') && state !== 'menu') startRace();
  if (e.key === 'Enter' && state === 'menu') startRace();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
if ('ontouchstart' in window) document.body.classList.add('touch');
function bindTouch(id, prop, action) {
  const el = $(id);
  const on = (e) => { e.preventDefault(); if (prop) touch[prop] = true; if (action) action(); };
  const off = (e) => { e.preventDefault(); if (prop) touch[prop] = false; };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
}
bindTouch('tLeft', 'left'); bindTouch('tRight', 'right');
bindTouch('tGas', 'gas'); bindTouch('tBrake', 'brake');
bindTouch('tDrift', 'drift');
bindTouch('tItem', null, () => { if (state === 'racing') useItem(player); });

function playerInput() {
  if (SHOT === 'drift') return { steer: 1, gas: true, brake: false, drift: true };
  if (TEST && testAutopilot) return testInput();
  const steer = ((keys['a'] || keys['arrowleft'] || touch.left) ? -1 : 0)
    + ((keys['d'] || keys['arrowright'] || touch.right) ? 1 : 0);
  return {
    steer,
    gas: !!(keys['w'] || keys['arrowup'] || touch.gas),
    brake: !!(keys['s'] || keys['arrowdown'] || touch.brake),
    drift: !!(keys['shift'] || touch.drift),
  };
}

// ---------- race flow ----------
function startRace() {
  document.body.classList.remove('menu');
  audio.start();
  placeGrid();
  for (const b of world.boxes) { b.active = true; b.mesh.visible = true; b.timer = 0; }
  for (const rk of rockets) scene.remove(rk.mesh);
  rockets.length = 0;
  for (const o of oils) scene.remove(o.mesh);
  oils.length = 0;
  raceTime = 0; paused = false; finishShown = false;
  hudEls.pause.style.display = 'none';
  hudEls.menu.style.display = 'none';
  hudEls.finish.style.display = 'none';
  updateItemHud();
  state = 'countdown';
  countdownT = 3.6;
  lastCount = 9;
  for (const r of racers) syncKart(r, 0);
}
$('startBtn').addEventListener('click', startRace);
$('againBtn').addEventListener('click', startRace);

function finishRace() {
  state = 'finished';
  const order = ranking();
  const place = order.indexOf(player) + 1;
  const { pos } = racerPos(player);
  burstConfetti(pos.clone().add(new THREE.Vector3(0, 3, 0)));
  setTimeout(() => burstConfetti(pos.clone().add(new THREE.Vector3(6, 5, 4))), 700);
  audio.fanfare();
  const won = place === 1;
  $('finishTitle').textContent = won ? 'VICTORY!' : ORD[place - 1].toUpperCase() + ' PLACE';
  document.querySelector('#finish .cup').textContent = won ? '🏆' : place <= 3 ? '🥈' : '🏁';
  const grade = place === 1 ? (raceTime < 165 ? 'S' : 'A')
    : place <= 3 ? 'A' : place <= 5 ? 'B' : 'C';
  $('finishGrade').textContent = 'GRADE ' + grade
    + (won ? ' — SKYLINE CUP IS YOURS!' : ' — BARON KEEPS THE CUP…');
  $('podium').innerHTML = order.slice(0, 5).map((r, i) =>
    `<div class="${r.isPlayer ? 'me' : ''}">${i + 1}. ${r.spec.name}`
    + `${r.spec.boss ? ' 👑' : ''} — ${r.finished ? fmtTime(r.finishTime) : 'racing…'}</div>`).join('');
  $('finishStats').innerHTML =
    `Your time ${fmtTime(raceTime)} · Best lap ${fmtTime(player.bestLap)}<br>`
    + (won ? 'The whole city cheers for the new champion of Skyline City!'
      : 'Drift the hairpin, grab the star, and take the dirt shortcut next time.');
  setTimeout(() => { hudEls.finish.style.display = 'block'; finishShown = true; }, SHOT ? 0 : 900);
}

// ---------- per-racer update ----------
const PLAYER_MAX = 31.0;
function updateRacer(r, dt) {
  const curv = track.curvatureAt(r.sRaw + r.speed * 0.55);
  let steer = 0, gas = false, brake = false, driftKey = false;
  if (r.isPlayer) {
    const inp = playerInput();
    steer = inp.steer; gas = inp.gas; brake = inp.brake; driftKey = inp.drift;
  } else {
    // AI: chase a wandering lane, brake for curvature, rubber-band gently
    const laneTarget = Math.sin(r.sRaw * 0.012 + r.lanePhase) * r.laneAmp;
    steer = THREE.MathUtils.clamp((laneTarget - r.d) * 0.28, -1, 1);
    gas = true;
    brake = curv > 0.34 && r.speed > 22;
    driftKey = curv > 0.24 && r.speed > 18;
    if (r.item && Math.random() < dt * 0.22) useItem(r);
  }

  const offRoad = Math.abs(r.d) > ROAD_HALF + 0.6;
  const inShortcut = r.d > ROAD_HALF
    && ((r.sRaw % track.length) + track.length) % track.length > world.shortcut.s0
    && ((r.sRaw % track.length) + track.length) % track.length < world.shortcut.s1;
  if (inShortcut && r.isPlayer) exercised.shortcut = true;

  let maxSpeed;
  if (r.isPlayer) maxSpeed = PLAYER_MAX * (TEST && testAutopilot ? 1.13 : 1);
  else {
    maxSpeed = 29.2 * r.spec.skill;
    const gap = player.sRaw - r.sRaw; // rubber band keeps the pack honest
    maxSpeed *= 1 + THREE.MathUtils.clamp(gap * 0.00045, -0.045, 0.075);
    if (TEST && testAutopilot) maxSpeed *= 0.94;
  }
  maxSpeed *= 1 - Math.min(0.42, Math.max(0, curv - 0.18) * (r.isPlayer ? 0.34 : 0.52));
  if (r.boost > 0) maxSpeed = Math.max(maxSpeed, 41);
  if (offRoad && !inShortcut) maxSpeed = Math.min(maxSpeed, 15);
  if (inShortcut) { maxSpeed = Math.max(maxSpeed, 38); r.boost = Math.max(r.boost, 0.4); }

  if (r.spin > 0) {
    r.spin -= dt;
    r.spinYaw += dt * 11;
    r.speed = Math.max(3.5, r.speed - dt * 26);
    if (r.spin <= 0) r.spinYaw = 0;
  } else {
    if (gas) r.speed += (r.boost > 0 ? 21 : 13.5) * dt * (1 - r.speed / (maxSpeed * 1.35));
    else r.speed -= dt * 7;
    if (brake) r.speed -= dt * 30;
    if (r.speed > maxSpeed) r.speed = Math.max(maxSpeed, r.speed - dt * (offRoad ? 26 : 11));
    r.speed = Math.max(0, r.speed);
  }

  // drifting: hold drift + steer at speed to charge a two-stage boost
  const wantDrift = driftKey && steer !== 0 && r.speed > 15 && r.spin <= 0;
  if (wantDrift && !r.drift.active) {
    r.drift.active = true;
    r.drift.dir = steer;
    r.drift.charge = 0;
    if (r.isPlayer) exercised.drift = true;
  }
  if (r.drift.active) {
    if (!driftKey || r.speed < 11 || r.spin > 0) {
      const stage = r.drift.charge >= 1.5 ? 2 : r.drift.charge >= 0.7 ? 1 : 0;
      if (stage > 0) {
        r.boost = Math.max(r.boost, stage === 2 ? 1.9 : 1.0);
        if (r.isPlayer) audio.boost();
      }
      r.drift.active = false;
      r.drift.charge = 0;
    } else {
      r.drift.charge = Math.min(2.2, r.drift.charge + dt);
      r.dVel += r.drift.dir * dt * 9;
      r.speed -= dt * 1.6;
      // smoke + skid marks from the rear tires
      const { pos, tan, nor } = racerPos(r);
      const yaw = Math.atan2(tan.x, tan.z);
      for (const side of [-1, 1]) {
        const wheelPos = pos.clone()
          .addScaledVector(nor, side * 0.86)
          .addScaledVector(tan, -1.0);
        wheelPos.y += 0.25;
        for (let puffN = 0; puffN < 2; puffN++) {
          puff(wheelPos.clone().add(new THREE.Vector3(
              (rand() - 0.5) * 0.7, rand() * 0.5, (rand() - 0.5) * 0.7)),
            new THREE.Vector3((rand() - 0.5) * 2.6, 1.6 + rand() * 1.6, (rand() - 0.5) * 2.6)
              .addScaledVector(tan, -r.speed * 0.10),
            r.drift.charge >= 1.5 ? 0xffe3f6 : r.drift.charge >= 0.7 ? 0xd8f2ff : 0xffffff,
            1.05, 1.25, 0.78, 3.6);
        }
        if (Math.random() < 0.75) skidMark(wheelPos, yaw + r.yawOff);
      }
    }
  }

  // steering -> lateral motion, scaled by speed so slow karts feel planted
  const steerPower = THREE.MathUtils.clamp(r.speed / 16, 0, 1.25);
  r.dVel += steer * dt * 34 * steerPower * (r.drift.active ? 0.55 : 1);
  r.dVel *= Math.exp(-dt * (r.drift.active ? 2.2 : 4.6));
  r.d += r.dVel * dt;
  const dLimit = ROAD_HALF + 4.6;
  if (r.d > dLimit) { r.d = dLimit; r.dVel = Math.min(r.dVel, 0); }
  if (r.d < -dLimit) { r.d = -dLimit; r.dVel = Math.max(r.dVel, 0); }
  r.yawOff = THREE.MathUtils.lerp(r.yawOff,
    (r.drift.active ? r.drift.dir * 0.52 : steer * 0.16)
    + THREE.MathUtils.clamp(r.dVel * 0.02, -0.2, 0.2), dt * 7);

  r.sRaw += r.speed * dt * (r.drift.active ? 0.985 : 1);
  r.boost = Math.max(0, r.boost - dt);
  r.shield = Math.max(0, r.shield - dt);
  r.star = Math.max(0, r.star - dt);
  r.bumpCd = Math.max(0, r.bumpCd - dt);

  // star sparkles + grass spray off-road
  if (r.star > 0 && Math.random() < 0.8) {
    const { pos } = racerPos(r);
    puff(pos.clone().add(new THREE.Vector3((rand() - 0.5) * 2, 0.6 + rand(), (rand() - 0.5) * 2)),
      new THREE.Vector3(0, 1.5, 0), 0xffe94d, 0.5, 0.55, 0.9, 0.6);
  }
  if (offRoad && !inShortcut && r.speed > 8 && Math.random() < 0.6) {
    const { pos, tan } = racerPos(r);
    puff(pos.clone().addScaledVector(tan, -1.2).add(new THREE.Vector3(0, 0.3, 0)),
      new THREE.Vector3((rand() - 0.5) * 3, 2 + rand() * 2, (rand() - 0.5) * 3),
      0x7a9a4a, 0.6, 0.7, 0.55);
  }

  // lap bookkeeping
  const lap = Math.floor(r.sRaw / track.length) + 1;
  if (lap > r.lastLap) {
    if (r.sRaw > 0 && raceTime > 5) {
      const lapTime = raceTime - r.lapStart;
      if (lapTime > 20) r.bestLap = Math.min(r.bestLap, lapTime);
    }
    r.lapStart = raceTime;
    r.lastLap = lap;
    if (r.isPlayer && state === 'racing') {
      if (lap === LAPS) showMsg('FINAL LAP!', 'The cup is close — push!', 1.8);
      else if (lap > 1 && lap < LAPS) showMsg('LAP ' + lap, '', 1.3);
    }
  }
  if (!r.finished && r.sRaw >= LAPS * track.length) {
    r.finished = true;
    r.finishTime = raceTime;
    if (r.isPlayer && state === 'racing') finishRace();
  }
  syncKart(r, dt);
}

function updateCollisions() {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const ds = a.sRaw - b.sRaw;
      const dd = a.d - b.d;
      if (Math.abs(ds) < 3.1 && Math.abs(dd) < 1.9) {
        const push = (1.9 - Math.abs(dd)) * 0.5 * Math.sign(dd || 1);
        a.d += push; b.d -= push;
        a.dVel += push * 2.2; b.dVel -= push * 2.2;
        if (a.star > 0 && b.spin <= 0) hitRacer(b, a.isPlayer);
        else if (b.star > 0 && a.spin <= 0) hitRacer(a, b.isPlayer);
        else if ((a.isPlayer || b.isPlayer) && player.bumpCd <= 0) {
          player.bumpCd = 0.5;
          shake = Math.max(shake, 0.22);
          audio.hit();
        }
        // rear-ender slows the follower a touch
        if (ds < 0) a.speed = Math.min(a.speed, b.speed + 1.5);
        else b.speed = Math.min(b.speed, a.speed + 1.5);
      }
    }
  }
}

function updateItems(dt) {
  for (const box of world.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) { box.active = true; box.mesh.visible = true; }
      continue;
    }
    for (const r of racers) {
      const sMod = ((r.sRaw % track.length) + track.length) % track.length;
      let ds = Math.abs(sMod - box.s);
      ds = Math.min(ds, track.length - ds);
      if (ds < 2.6 && Math.abs(r.d - box.d) < 2.1 && !r.item) {
        grantItem(r);
        box.active = false;
        box.mesh.visible = false;
        box.timer = 7;
        const { pos } = racerPos(r);
        for (let i = 0; i < 8; i++) {
          puff(pos.clone().add(new THREE.Vector3(0, 1.2, 0)),
            new THREE.Vector3((rand() - 0.5) * 5, 2 + rand() * 3, (rand() - 0.5) * 5),
            0x9be8ff, 0.55, 0.6, 0.85, 1.2);
        }
        break;
      }
    }
  }
  // rockets hunt the kart ahead
  for (let i = rockets.length - 1; i >= 0; i--) {
    const rk = rockets[i];
    rk.life -= dt;
    rk.speed += dt * 26;
    rk.sRaw += rk.speed * dt;
    let target = null, bestGap = 70;
    for (const r of racers) {
      if (r === rk.owner) continue;
      const gap = r.sRaw - rk.sRaw;
      if (gap > -2 && gap < bestGap) { bestGap = gap; target = r; }
    }
    if (target) rk.d = THREE.MathUtils.lerp(rk.d, target.d, dt * 3.2);
    const sm = track.sampleAt(rk.sRaw);
    const p = sm.pos.clone().addScaledVector(sm.nor, rk.d);
    rk.mesh.position.set(p.x, sm.pos.y + 0.85, p.z);
    rk.mesh.rotation.y = Math.atan2(sm.tan.x, sm.tan.z);
    puff(rk.mesh.position.clone().addScaledVector(sm.tan, -1),
      new THREE.Vector3(0, 0.6, 0), 0xffc98a, 0.5, 0.5, 0.7, 1.6);
    let dead = rk.life <= 0;
    if (target && Math.abs(target.sRaw - rk.sRaw) < 2.6 && Math.abs(target.d - rk.d) < 2.0) {
      hitRacer(target, rk.owner.isPlayer);
      dead = true;
    }
    if (dead) { scene.remove(rk.mesh); rockets.splice(i, 1); }
  }
  // oil slicks wait for a victim
  for (const oil of oils) {
    oil.age += dt;
    if (oil.age < 1.2 || oil.age > 26) continue;
    for (const r of racers) {
      if (r === oil.owner || r.spin > 0) continue;
      const sMod = ((r.sRaw % track.length) + track.length) % track.length;
      let ds = Math.abs(sMod - oil.sMod);
      ds = Math.min(ds, track.length - ds);
      if (ds < 2.2 && Math.abs(r.d - oil.d) < 1.9) {
        hitRacer(r, oil.owner.isPlayer);
        oil.age = 99;
        oil.mesh.visible = false;
        break;
      }
    }
  }
}

// ---------- HUD + minimap ----------
const mapCtx = $('map').getContext('2d');
const mapBounds = (() => {
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const s of track.samples) {
    minX = Math.min(minX, s.pos.x); maxX = Math.max(maxX, s.pos.x);
    minZ = Math.min(minZ, s.pos.z); maxZ = Math.max(maxZ, s.pos.z);
  }
  return { minX, maxX, minZ, maxZ };
})();
function mapXY(x, z) {
  const w = 316, pad = 26;
  const sx = (w - pad * 2) / (mapBounds.maxX - mapBounds.minX);
  const sz = (w - pad * 2) / (mapBounds.maxZ - mapBounds.minZ);
  const sc = Math.min(sx, sz);
  return [pad + (x - mapBounds.minX) * sc, pad + (z - mapBounds.minZ) * sc];
}
function drawMap() {
  mapCtx.clearRect(0, 0, 316, 316);
  mapCtx.beginPath();
  for (let i = 0; i < track.samples.length; i += 16) {
    const [x, y] = mapXY(track.samples[i].pos.x, track.samples[i].pos.z);
    if (i === 0) mapCtx.moveTo(x, y); else mapCtx.lineTo(x, y);
  }
  mapCtx.closePath();
  // outline-style minimap: pale track ribbon with a dark centre line
  mapCtx.strokeStyle = 'rgba(10,30,60,0.55)';
  mapCtx.lineWidth = 17;
  mapCtx.lineJoin = 'round';
  mapCtx.stroke();
  mapCtx.strokeStyle = 'rgba(235,245,255,0.95)';
  mapCtx.lineWidth = 12;
  mapCtx.stroke();
  mapCtx.strokeStyle = 'rgba(90,120,150,0.9)';
  mapCtx.lineWidth = 3;
  mapCtx.setLineDash([7, 9]);
  mapCtx.stroke();
  mapCtx.setLineDash([]);
  for (const r of racers) {
    const { pos } = racerPos(r);
    const [x, y] = mapXY(pos.x, pos.z);
    mapCtx.beginPath();
    mapCtx.arc(x, y, r.isPlayer ? 11 : 7.5, 0, 7);
    mapCtx.fillStyle = '#' + r.spec.color.toString(16).padStart(6, '0');
    mapCtx.fill();
    mapCtx.lineWidth = r.isPlayer ? 4 : 2.5;
    mapCtx.strokeStyle = '#fff';
    mapCtx.stroke();
  }
}
// Round speedometer dial, bottom-right: tick ring, red zone, live needle.
const speedoCtx = $('speedo').getContext('2d');
function drawSpeedo() {
  const g = speedoCtx;
  const cx = 248, cy = 248, rad = 218;
  const kmh = player.speed * 3.6;
  const frac = THREE.MathUtils.clamp(kmh / 170, 0, 1);
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  g.clearRect(0, 0, 496, 496);
  g.beginPath();
  g.arc(cx, cy, rad, 0, 7);
  g.fillStyle = 'rgba(8,24,52,0.52)';
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.stroke();
  for (let i = 0; i <= 34; i++) {
    const a = a0 + (a1 - a0) * (i / 34);
    const major = i % 2 === 0;
    const r1 = rad - (major ? 34 : 22);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.lineTo(cx + Math.cos(a) * (rad - 10), cy + Math.sin(a) * (rad - 10));
    g.lineWidth = major ? 7 : 4;
    g.strokeStyle = i >= 28 ? '#ff4030' : '#ffffff';
    g.stroke();
  }
  // boost arc glow
  if (player.boost > 0) {
    g.beginPath();
    g.arc(cx, cy, rad - 48, a0, a0 + (a1 - a0) * frac);
    g.lineWidth = 15;
    g.strokeStyle = 'rgba(80,200,255,0.9)';
    g.stroke();
  }
  const na = a0 + (a1 - a0) * frac;
  g.beginPath();
  g.moveTo(cx - Math.cos(na) * 34, cy - Math.sin(na) * 34);
  g.lineTo(cx + Math.cos(na) * (rad - 44), cy + Math.sin(na) * (rad - 44));
  g.lineWidth = 10;
  g.strokeStyle = '#ffd94d';
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, 24, 0, 7);
  g.fillStyle = '#0b2a52';
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#fff';
  g.stroke();
}
function updateHud() {
  const order = ranking();
  const place = order.indexOf(player) + 1;
  hudEls.pos.innerHTML = place + '<small>' + ORD[place - 1].slice(1) + '</small>';
  const lap = THREE.MathUtils.clamp(Math.floor(player.sRaw / track.length) + 1, 1, LAPS);
  hudEls.lap.innerHTML = '<small>LAP</small>' + lap + '/' + LAPS;
  hudEls.timer.textContent = fmtTime(raceTime);
  hudEls.best.textContent = isFinite(player.bestLap) ? 'BEST ' + fmtTime(player.bestLap) : '';
  hudEls.speed.innerHTML = Math.round(player.speed * 3.6) + '<small> km/h</small>';
  drawSpeedo();
  const charge = player.drift.active ? player.drift.charge / 1.5 : 0;
  hudEls.driftFill.style.width = Math.min(100, charge * 100) + '%';
}

// ---------- camera ----------
const camPos = new THREE.Vector3(0, 4, 140);
const camLook = new THREE.Vector3();
let camInit = false;
function placeCamera(dt) {
  const { pos, tan, nor } = racerPos(player);
  let targetPos, targetLook, fov = 56;
  if (state === 'menu') {
    // hero shot: low chase cam behind the drifting kart, overpass + crane
    // + towers ahead, smoke billowing off the rear tires
    const sway = Math.sin(elapsed * 0.4) * 0.55;
    targetPos = pos.clone().addScaledVector(tan, -6.1)
      .addScaledVector(nor, 2.3 + sway).add(new THREE.Vector3(0, 2.35, 0));
    targetLook = pos.clone().addScaledVector(tan, 7.5)
      .addScaledVector(nor, -0.7).add(new THREE.Vector3(0, 1.35, 0));
    fov = 55;
  } else if (state === 'finished') {
    const orbit = elapsed * 0.32;
    targetPos = pos.clone().add(new THREE.Vector3(
      Math.sin(orbit) * 8.5, 3.1, Math.cos(orbit) * 8.5));
    targetLook = pos.clone().add(new THREE.Vector3(0, 1.0, 0));
    fov = 52;
  } else if (SHOT === 'grid') {
    const sm = track.sampleAt(-36);
    targetPos = sm.pos.clone().addScaledVector(sm.nor, 13.5)
      .add(new THREE.Vector3(0, 7.5, 0));
    const look = track.sampleAt(2);
    targetLook = look.pos.clone().add(new THREE.Vector3(0, 2.2, 0));
    fov = 54;
  } else {
    const back = 10.5 + player.speed * 0.055;
    const side = player.drift.active ? -player.drift.dir * 2.0 : 0;
    targetPos = pos.clone().addScaledVector(tan, -back)
      .addScaledVector(nor, side)
      .add(new THREE.Vector3(0, 4.1 + player.speed * 0.02, 0));
    targetLook = pos.clone().addScaledVector(tan, 11)
      .add(new THREE.Vector3(0, 1.1, 0));
    fov = 56 + (player.boost > 0 ? 11 : 0) + player.speed * 0.10;
  }
  if (!camInit || SHOT) {
    camPos.copy(targetPos); camLook.copy(targetLook); camInit = true;
  } else {
    const k = state === 'menu' ? 1 - Math.exp(-dt * 2.2) : 1 - Math.exp(-dt * 5.2);
    camPos.lerp(targetPos, k);
    camLook.lerp(targetLook, 1 - Math.exp(-dt * 7));
  }
  camera.position.copy(camPos);
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake * 0.7;
    camera.position.y += (Math.random() - 0.5) * shake * 0.55;
    shake = Math.max(0, shake - dt * 1.7);
  }
  camera.lookAt(camLook);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, fov, dt * 4.5);
    camera.updateProjectionMatrix();
  }
  // shadow camera follows the action
  sun.position.copy(pos).addScaledVector(world.sunDir, 320);
  sun.target.position.copy(pos);
}

// ---------- main update ----------
function update(dt) {
  elapsed += dt;
  if (msgTimer > 0) {
    msgTimer -= dt;
    if (msgTimer <= 0) { hudEls.big.textContent = ''; hudEls.sub.textContent = ''; }
  }
  if (state === 'countdown') {
    countdownT -= dt;
    const n = Math.ceil(countdownT - 0.6);
    world.startLights.forEach((lamp, i) => {
      const lit = countdownT <= 3.6 && i < Math.floor(3.6 - countdownT) + 0 && countdownT > 0.6;
      lamp.material.emissive.setHex(lit ? 0xff2020 : 0x000000);
      lamp.material.color.setHex(lit ? 0xff5040 : 0x330d0d);
    });
    if (n !== lastCount && n >= 1 && n <= 3) {
      lastCount = n;
      showMsg(String(n), n === 3 ? 'BARON VON BLITZ HOLDS POLE…' : '', 0.95);
      audio.beep(false);
    }
    if (countdownT <= 0.6 && state === 'countdown') {
      state = 'racing';
      raceTime = 0;
      for (const r of racers) r.lapStart = 0;
      world.startLights.forEach((lamp) => {
        lamp.material.emissive.setHex(0x20ff60);
        lamp.material.color.setHex(0x60ff90);
      });
      showMsg('GO!', 'TAKE THE SKYLINE CUP!', 1.2);
      audio.beep(true);
    }
    for (const r of racers) syncKart(r, dt);
  } else if (state === 'racing' || state === 'finished') {
    if (state === 'racing') raceTime += dt;
    for (const r of racers) {
      if (state === 'finished' && r.isPlayer) {
        r.speed = Math.max(0, r.speed - dt * 9);
        r.sRaw += r.speed * dt;
        syncKart(r, dt);
      } else {
        updateRacer(r, dt);
      }
    }
    updateCollisions();
    updateItems(dt);
  } else { // menu: hero kart frozen mid-drift, smoke billowing, rivals ahead
    for (const r of racers) syncKart(r, dt);
    const { pos, tan, nor } = racerPos(player);
    for (const side of [-1, 1]) {
      const wheelPos = pos.clone().addScaledVector(nor, side * 0.86)
        .addScaledVector(tan, -1.05);
      wheelPos.y += 0.3;
      puff(wheelPos,
        new THREE.Vector3((rand() - 0.5) * 2.4, 1.7 + rand() * 1.4, (rand() - 0.5) * 2.4)
          .addScaledVector(tan, -3.2),
        0xffffff, 1.05, 1.3, 0.8, 2.6);
    }
  }
  updateSmoke(dt);
  updateSkids(dt);
  updateConfetti(dt);
  world.animate(elapsed, dt);
  if (!TEST) {
    placeCamera(dt);
    if (state !== 'menu') { updateHud(); drawMap(); }
    audio.engine(player.speed / 44, player.drift.active, state === 'racing');
  }
}

// Hero pose for menu/cover: drifting the elevated east corner under the
// overpass, crane behind, rivals strung out ahead with their own smoke.
function heroPose() {
  const s0 = track.length * 0.108;
  player.sRaw = s0; player.d = 1.6; player.speed = 27;
  player.drift = { active: true, dir: 1, charge: 1.8 };
  player.yawOff = 0.5;
  boss.sRaw = s0 + 21; boss.d = -2.2; boss.speed = 28; boss.yawOff = 0.34;
  racers.slice(2).forEach((r, i) => {
    r.sRaw = s0 + 33 + i * 13;
    r.d = (i % 2 ? 2.9 : -2.9);
    r.speed = 27;
    r.yawOff = 0.3;
  });
  for (const r of racers) syncKart(r, 0);
  // pre-billow the drift smoke so a still frame reads mid-slide
  for (const r of [player, boss, racers[2]]) {
    const { pos, tan, nor } = racerPos(r);
    for (let i = 0; i < 24; i++) {
      const back = i * 0.62;
      const p = pos.clone().addScaledVector(tan, -1 - back)
        .addScaledVector(nor, (rand() - 0.5) * 2.0 - back * 0.09);
      p.y += 0.35 + rand() * 1.1;
      puff(p, new THREE.Vector3(0, 0.8, 0), 0xffffff,
        0.8 + back * 0.07, 1.8, 0.72, 0.5);
    }
  }
}

// ---------- screenshot staging (?shot=cover|grid|drift|finish) ----------
function stageShot() {
  placeGrid();
  if (SHOT === 'cover') {
    state = 'menu';
    heroPose();
    player.item = null;
  } else if (SHOT === 'grid') {
    state = 'countdown';
    countdownT = 3.45;
    hudEls.menu.style.display = 'none';
    document.body.classList.remove('menu');
    showMsg('3', 'BARON VON BLITZ HOLDS POLE…', 99);
    world.startLights.forEach((lamp, i) => {
      lamp.material.emissive.setHex(i < 2 ? 0xff2020 : 0x000000);
      lamp.material.color.setHex(i < 2 ? 0xff5040 : 0x330d0d);
    });
    raceTime = 0;
    updateHud(); drawMap();
  } else if (SHOT === 'drift') {
    state = 'racing';
    hudEls.menu.style.display = 'none';
    document.body.classList.remove('menu');
    raceTime = 96.4;
    const s0 = track.length * 0.175;
    player.sRaw = track.length + s0; // lap 2
    player.d = 2.2; player.speed = 29; player.dVel = 6;
    player.drift = { active: true, dir: 1, charge: 1.7 };
    player.yawOff = 0.5;
    player.shield = 9;
    player.item = 'rocket';
    player.bestLap = 58.2;
    player.lastLap = 2;
    boss.sRaw = player.sRaw + 13; boss.d = -1.5; boss.speed = 30;
    racers[2].sRaw = player.sRaw - 9; racers[2].d = -3.2; racers[2].speed = 28;
    racers[3].sRaw = player.sRaw + 26; racers[3].d = 3.4; racers[3].speed = 29;
    racers.slice(4).forEach((r, i) => {
      r.sRaw = player.sRaw - 22 - i * 14; r.d = (i % 2 ? 3 : -3); r.speed = 27;
    });
    // pre-spawn drift smoke so the still frame reads mid-slide
    const { pos, tan, nor } = racerPos(player);
    for (let i = 0; i < 34; i++) {
      const back = i * 0.5;
      const p = pos.clone().addScaledVector(tan, -1 - back)
        .addScaledVector(nor, (rand() - 0.5) * 1.8 - back * 0.10);
      p.y += 0.3 + rand() * 0.9;
      puff(p, new THREE.Vector3(0, 0.7, 0),
        i % 3 ? 0xffffff : 0xffd7f2, 1.7 + back * 0.17, 1.9, 0.85, 0.7);
    }
    updateItemHud(); updateHud(); drawMap();
    showMsg('', 'DRIFT BOOST READY!', 99);
  } else if (SHOT === 'finish') {
    state = 'finished';
    hudEls.menu.style.display = 'none';
    document.body.classList.remove('menu');
    raceTime = 171.8;
    player.sRaw = LAPS * track.length + 16;
    player.d = 0.6; player.speed = 6;
    player.finished = true; player.finishTime = 171.8; player.bestLap = 55.4;
    boss.sRaw = LAPS * track.length - 38; boss.d = -2.4; boss.speed = 24;
    racers.slice(2).forEach((r, i) => {
      r.sRaw = LAPS * track.length - 70 - i * 36;
      r.d = i % 2 ? 2.8 : -2.8; r.speed = 23;
    });
    const { pos } = racerPos(player);
    burstConfetti(pos.clone().add(new THREE.Vector3(0, 3.5, 0)));
    for (let i = 0; i < 60; i++) updateConfetti(1 / 30);
    finishRace();
    hudEls.finish.style.display = 'block';
    updateHud(); drawMap();
  }
  for (const r of racers) syncKart(r, 0);
  camInit = false;
  placeCamera(1 / 60);
}

// ---------- automated playtest (?test=1) ----------
let testAutopilot = false;
let testItemQueue = [];
let testTimer = 0;
function testInput() {
  const curv = track.curvatureAt(player.sRaw + player.speed * 0.7);
  const sMod = ((player.sRaw % track.length) + track.length) % track.length;
  // dive for the dirt shortcut apron when it comes around
  const nearCut = sMod > world.shortcut.s0 - 55 && sMod < world.shortcut.s1 - 8;
  const lane = nearCut ? 9.6 : Math.sin(player.sRaw * 0.01) * 1.6;
  let steer = THREE.MathUtils.clamp((lane - player.d) * 0.4, -1, 1);
  if (curv > 0.24 && Math.abs(steer) < 0.45) steer = (steer < 0 ? -1 : 1) * 0.7;
  return {
    steer,
    gas: true,
    brake: curv > 0.55 && player.speed > 25,
    drift: curv > 0.24 && player.speed > 18 && !nearCut,
  };
}
function runTest() {
  testAutopilot = true;
  placeGrid();
  hudEls.menu.style.display = 'none';
  state = 'racing';
  raceTime = 0;
  testItemQueue = ['turbo', 'rocket', 'shield', 'oil', 'star'];
  let simT = 0;
  let nextItemAt = 10;
  const dt = 1 / 30;
  while (simT < 420 && !player.finished) {
    raceTime += dt;
    simT += dt;
    if (simT >= nextItemAt && testItemQueue.length) {
      player.item = testItemQueue.shift();
      useItem(player);
      nextItemAt = simT + 11;
    }
    for (const r of racers) updateRacer(r, dt);
    updateCollisions();
    updateItems(dt);
    updateSmoke(dt);
    updateSkids(dt);
    world.animate(simT, dt);
  }
  const order = ranking();
  const result = {
    finished: player.finished,
    place: order.indexOf(player) + 1,
    raceTime: Math.round(raceTime * 10) / 10,
    bestLap: isFinite(player.bestLap) ? Math.round(player.bestLap * 10) / 10 : null,
    trackLength: Math.round(track.length),
    exercised,
    order: order.map((r) => r.spec.name),
  };
  window.__testResult = result;
  $('testResult').textContent = JSON.stringify(result);
  document.title = 'TEST ' + JSON.stringify(result);
}

// ---------- boot ----------
placeGrid();
document.body.classList.add('menu');
if (SHOT) stageShot();
else {
  heroPose();
}
window.__game = { state: () => state, racers, track, player, renderer, scene, camera };
if (TEST) runTest();

let lastT = performance.now();
let frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!paused) update(dt);
  renderer.render(scene, camera);
  window.__frames = ++frames;
  if (frames === 2) window.__ready = true;
}
if (SHOT) {
  // staged still: step the sim a few ticks, render once, hold the frame
  for (let i = 0; i < 5; i++) update(1 / 60);
  renderer.render(scene, camera);
  window.__frames = 1;
  window.__ready = true;
} else {
  requestAnimationFrame(loop);
}
