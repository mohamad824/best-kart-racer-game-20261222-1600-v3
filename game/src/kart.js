// Detailed kart + driver builder. Every kart is assembled from ~70 shaped
// parts: bevelled extruded hull, capsule side pods, lathed nose, physical
// clearcoat paint, treaded tires with rims/spokes/brake discs, a suited
// driver with reflective visor gripping the wheel, wing, exhausts, decals.
import * as THREE from '../vendor/three/three.module.min.js';
import { treadTexture, carbonTexture, numberPlate } from './textures.js';

let shared = null;
function sharedMats() {
  if (shared) return shared;
  shared = {
    tread: new THREE.MeshStandardMaterial({ map: treadTexture(), roughness: 0.94 }),
    sidewall: new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.9 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 1, roughness: 0.16 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: 0.9, roughness: 0.38 }),
    carbon: new THREE.MeshStandardMaterial({ map: carbonTexture(), metalness: 0.35, roughness: 0.42 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.72 }),
    disc: new THREE.MeshStandardMaterial({ color: 0xb9c0c9, metalness: 1, roughness: 0.3 }),
    caliper: new THREE.MeshStandardMaterial({ color: 0xd8232a, roughness: 0.4 }),
    visor: new THREE.MeshPhysicalMaterial({
      color: 0x2a1608, metalness: 1, roughness: 0.05,
      clearcoat: 1, emissive: 0x38160a, emissiveIntensity: 0.55,
    }),
    skin: new THREE.MeshStandardMaterial({ color: 0xe8b48c, roughness: 0.65 }),
  };
  return shared;
}

function paintMat(color) {
  return new THREE.MeshPhysicalMaterial({
    color, metalness: 0.25, roughness: 0.22,
    clearcoat: 1, clearcoatRoughness: 0.08,
  });
}
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// One wheel: treaded tire, rounded shoulders, rim barrel, five spokes,
// hub nut and a drilled brake disc with a red caliper.
function buildWheel(radius, width, rimColor) {
  const S = sharedMats();
  const wheel = new THREE.Group();
  const tire = mesh(
    new THREE.CylinderGeometry(radius, radius, width, 24, 1, true), S.tread);
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);
  for (const side of [-1, 1]) {
    const shoulder = mesh(
      new THREE.TorusGeometry(radius - width * 0.24, width * 0.30, 10, 24), S.sidewall,
      side * width * 0.36, 0, 0);
    shoulder.rotation.y = Math.PI / 2;
    wheel.add(shoulder);
    const wall = mesh(
      new THREE.CircleGeometry(radius - width * 0.18, 24), S.sidewall,
      side * width * 0.47, 0, 0);
    wall.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    wheel.add(wall);
  }
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor, metalness: 0.95, roughness: 0.22,
  });
  const barrel = mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width * 0.92, 28, 1, true),
    rimMat);
  barrel.rotation.z = Math.PI / 2;
  wheel.add(barrel);
  for (let i = 0; i < 5; i++) {
    const spoke = mesh(
      new THREE.BoxGeometry(width * 0.30, radius * 0.52, radius * 0.17), rimMat);
    const a = (i / 5) * Math.PI * 2;
    spoke.position.set(0, Math.cos(a) * radius * 0.30, Math.sin(a) * radius * 0.30);
    spoke.rotation.x = -a;
    wheel.add(spoke);
  }
  const hub = mesh(new THREE.CylinderGeometry(radius * 0.17, radius * 0.17, width * 0.7, 16), S.darkMetal);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);
  const nut = mesh(new THREE.CylinderGeometry(radius * 0.09, radius * 0.09, width * 0.86, 6), S.caliper);
  nut.rotation.z = Math.PI / 2;
  wheel.add(nut);
  const disc = mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, 0.035, 28), S.disc);
  disc.rotation.z = Math.PI / 2;
  wheel.add(disc);
  const caliper = mesh(new THREE.BoxGeometry(width * 0.5, radius * 0.34, radius * 0.2), S.caliper,
    0, radius * 0.3, -radius * 0.3);
  wheel.add(caliper);
  return wheel;
}

// Driver: suited torso leaning into the seat, arms bent to the wheel,
// gloved hands, full-face helmet with iridescent visor and a centre stripe.
function buildDriver(suit, accent, helmet) {
  const S = sharedMats();
  const d = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: suit, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6 });
  const torso = mesh(new THREE.CapsuleGeometry(0.27, 0.42, 8, 20), suitMat, 0, 0.78, -0.34);
  torso.rotation.x = -0.32; torso.scale.set(1.12, 1, 0.86);
  d.add(torso);
  const chestStripe = mesh(new THREE.CapsuleGeometry(0.285, 0.30, 6, 20), accentMat, 0, 0.86, -0.30);
  chestStripe.rotation.x = -0.32; chestStripe.scale.set(0.42, 1, 0.9);
  d.add(chestStripe);
  const belt = mesh(new THREE.TorusGeometry(0.27, 0.045, 8, 24), S.seat, 0, 0.55, -0.22);
  belt.rotation.x = Math.PI / 2 - 0.3; belt.scale.set(1.1, 0.9, 1);
  d.add(belt);
  for (const side of [-1, 1]) {
    // thigh + shin folded into the footwell
    const thigh = mesh(new THREE.CapsuleGeometry(0.115, 0.34, 6, 14), suitMat,
      side * 0.17, 0.42, 0.02);
    thigh.rotation.x = Math.PI / 2 - 0.18;
    d.add(thigh);
    const shin = mesh(new THREE.CapsuleGeometry(0.095, 0.30, 6, 14), suitMat,
      side * 0.19, 0.30, 0.34);
    shin.rotation.x = 0.5;
    d.add(shin);
    const boot = mesh(new THREE.BoxGeometry(0.13, 0.10, 0.30), S.seat,
      side * 0.19, 0.20, 0.52);
    boot.rotation.x = -0.25;
    d.add(boot);
    // upper arm down-forward, forearm to the wheel rim, glove on the grip
    const upper = mesh(new THREE.CapsuleGeometry(0.095, 0.26, 6, 14), suitMat,
      side * 0.36, 0.86, -0.22);
    upper.rotation.z = side * 0.55; upper.rotation.x = -0.55;
    d.add(upper);
    const fore = mesh(new THREE.CapsuleGeometry(0.08, 0.24, 6, 14), accentMat,
      side * 0.30, 0.72, 0.06);
    fore.rotation.x = -1.15; fore.rotation.z = side * 0.25;
    d.add(fore);
    const glove = mesh(new THREE.SphereGeometry(0.095, 16, 12), S.seat,
      side * 0.24, 0.78, 0.24);
    glove.scale.set(1, 0.85, 1.25);
    d.add(glove);
  }
  // helmet shell + visor + stripe + chin bar + tear-off posts
  const helm = new THREE.Group();
  helm.position.set(0, 1.32, -0.40);
  const shell = mesh(new THREE.SphereGeometry(0.265, 26, 20), paintMat(helmet));
  shell.scale.set(0.94, 1.04, 1.08);
  helm.add(shell);
  const stripe = mesh(new THREE.SphereGeometry(0.272, 24, 18, -0.30, 0.60, 0, Math.PI), accentMat);
  stripe.scale.set(0.94, 1.04, 1.08); stripe.rotation.y = Math.PI / 2;
  helm.add(stripe);
  const visor = mesh(
    new THREE.SphereGeometry(0.272, 32, 16, -0.85, 1.7, 1.12, 0.72), S.visor);
  visor.scale.set(0.94, 1.04, 1.08); visor.rotation.y = Math.PI / 2;
  helm.add(visor);
  const chin = mesh(new THREE.SphereGeometry(0.24, 24, 14, -0.8, 1.6, 1.85, 0.75),
    paintMat(helmet));
  chin.scale.set(0.94, 1.0, 1.1); chin.rotation.y = Math.PI / 2;
  chin.position.y = -0.03;
  helm.add(chin);
  const spoiler = mesh(new THREE.BoxGeometry(0.34, 0.035, 0.16), S.carbon, 0, 0.10, -0.27);
  spoiler.rotation.x = 0.35;
  helm.add(spoiler);
  d.add(helm);
  d.userData.helmet = helm;
  return d;
}

// Full kart. Forward is +Z. Returns group with animated part references.
export function buildKart(spec) {
  const S = sharedMats();
  const kart = new THREE.Group();
  const paint = paintMat(spec.color);
  const accent = paintMat(spec.accent);
  const white = paintMat(0xf5f2ea);

  // floor pan + bevelled extruded hull (plan-view outline, rounded edges)
  const floor = mesh(new THREE.BoxGeometry(1.30, 0.07, 2.55), S.carbon, 0, 0.16, 0);
  kart.add(floor);
  const outline = new THREE.Shape();
  outline.moveTo(-0.52, -1.28);
  outline.quadraticCurveTo(-0.66, -0.6, -0.60, 0.05);
  outline.quadraticCurveTo(-0.55, 0.75, -0.30, 1.22);
  outline.quadraticCurveTo(0, 1.42, 0.30, 1.22);
  outline.quadraticCurveTo(0.55, 0.75, 0.60, 0.05);
  outline.quadraticCurveTo(0.66, -0.6, 0.52, -1.28);
  outline.quadraticCurveTo(0, -1.40, -0.52, -1.28);
  const hullGeo = new THREE.ExtrudeGeometry(outline, {
    depth: 0.30, bevelEnabled: true, bevelThickness: 0.13,
    bevelSize: 0.11, bevelSegments: 4, curveSegments: 24,
  });
  const hull = mesh(hullGeo, paint, 0, 0.46, 0);
  hull.rotation.x = Math.PI / 2;
  kart.add(hull);

  // lathed nose cone sweeping down to the front wing
  const nosePts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    nosePts.push(new THREE.Vector2(0.30 * Math.sin(Math.PI * (0.12 + t * 0.72)), t * 0.95));
  }
  const nose = mesh(new THREE.LatheGeometry(nosePts, 28), paint, 0, 0.52, 0.55);
  nose.rotation.x = Math.PI / 2 - 0.16;
  nose.scale.set(1.25, 1, 0.78);
  kart.add(nose);
  const noseStripe = mesh(new THREE.CapsuleGeometry(0.10, 0.85, 6, 14), white, 0, 0.66, 0.92);
  noseStripe.rotation.x = Math.PI / 2 - 0.16;
  noseStripe.scale.set(1, 1, 0.45);
  kart.add(noseStripe);

  // front wing with endplates and a second flap
  const wingF = mesh(new THREE.BoxGeometry(1.72, 0.05, 0.42), S.carbon, 0, 0.17, 1.38);
  wingF.rotation.x = 0.10;
  kart.add(wingF);
  const flapF = mesh(new THREE.BoxGeometry(1.60, 0.04, 0.26), accent, 0, 0.27, 1.28);
  flapF.rotation.x = -0.38;
  kart.add(flapF);
  for (const side of [-1, 1]) {
    const plate = mesh(new THREE.BoxGeometry(0.045, 0.30, 0.48), accent, side * 0.86, 0.28, 1.36);
    kart.add(plate);
    // sculpted side pods with intake mouths
    const pod = mesh(new THREE.CapsuleGeometry(0.30, 0.95, 8, 16), paint, side * 0.58, 0.44, -0.28);
    pod.rotation.x = Math.PI / 2;
    pod.scale.set(0.82, 1, 0.92);
    kart.add(pod);
    const intake = mesh(new THREE.CircleGeometry(0.17, 24), S.seat, side * 0.60, 0.46, 0.34);
    intake.scale.set(1, 0.72, 1);
    kart.add(intake);
    const intakeLip = mesh(new THREE.TorusGeometry(0.175, 0.028, 10, 28), accent,
      side * 0.60, 0.46, 0.345);
    intakeLip.scale.set(1, 0.72, 1);
    kart.add(intakeLip);
    // number roundel on the pod flank
    const plate2 = new THREE.Mesh(
      new THREE.CircleGeometry(0.30, 32),
      new THREE.MeshStandardMaterial({
        map: numberPlate(spec.num, spec.ringCss), transparent: true, roughness: 0.35,
      }));
    plate2.position.set(side * 0.845, 0.47, -0.30);
    plate2.rotation.y = side * Math.PI / 2;
    kart.add(plate2);
    // mirror on a stalk
    const stalk = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.30, 8), S.darkMetal,
      side * 0.52, 0.86, 0.30);
    stalk.rotation.z = side * 0.7;
    kart.add(stalk);
    const mirror = mesh(new THREE.SphereGeometry(0.085, 16, 12), accent, side * 0.64, 0.97, 0.30);
    mirror.scale.set(1.25, 0.8, 0.45);
    kart.add(mirror);
    // headlight pod with glowing lens
    const lampShell = mesh(new THREE.SphereGeometry(0.11, 18, 14), S.carbon, side * 0.38, 0.58, 1.18);
    lampShell.scale.set(1, 0.8, 1.3);
    kart.add(lampShell);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.082, 20),
      new THREE.MeshStandardMaterial({
        color: 0xfff6d8, emissive: 0xffedb5, emissiveIntensity: 2.4, roughness: 0.2,
      }));
    lens.position.set(side * 0.38, 0.58, 1.325);
    kart.add(lens);
  }

  // cockpit surround, seat shell with headrest wings, harness slots
  const surround = mesh(new THREE.TorusGeometry(0.44, 0.13, 12, 32), paint, 0, 0.66, -0.30);
  surround.rotation.x = Math.PI / 2 - 0.22;
  surround.scale.set(1.05, 1.45, 0.8);
  kart.add(surround);
  const seatBack = mesh(new THREE.CapsuleGeometry(0.36, 0.55, 8, 20), S.seat, 0, 0.72, -0.72);
  seatBack.rotation.x = -0.30; seatBack.scale.set(1.05, 1, 0.55);
  kart.add(seatBack);
  for (const side of [-1, 1]) {
    const headWing = mesh(new THREE.CapsuleGeometry(0.11, 0.26, 6, 14), S.seat,
      side * 0.34, 1.06, -0.70);
    headWing.rotation.x = -0.3;
    kart.add(headWing);
  }
  // roll hoop behind the driver
  const hoop = mesh(new THREE.TorusGeometry(0.40, 0.045, 10, 28, Math.PI), S.chrome, 0, 0.78, -0.88);
  kart.add(hoop);
  const airbox = mesh(new THREE.CapsuleGeometry(0.16, 0.34, 8, 18), accent, 0, 1.06, -0.92);
  airbox.rotation.x = 0.5; airbox.scale.set(0.8, 1, 1);
  kart.add(airbox);

  // steering column + wheel with spokes and centre pad
  const column = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 10), S.darkMetal, 0, 0.66, 0.38);
  column.rotation.x = 1.05;
  kart.add(column);
  const wheelGrp = new THREE.Group();
  wheelGrp.position.set(0, 0.80, 0.22);
  wheelGrp.rotation.x = -0.5;
  const rim = mesh(new THREE.TorusGeometry(0.255, 0.038, 10, 26), S.seat);
  wheelGrp.add(rim);
  for (const a of [0.5, 2.6, 4.2]) {
    const spoke = mesh(new THREE.BoxGeometry(0.045, 0.24, 0.03), S.carbon,
      Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0);
    spoke.rotation.z = -a;
    wheelGrp.add(spoke);
  }
  const pad = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 20), accent);
  pad.rotation.x = Math.PI / 2;
  wheelGrp.add(pad);
  kart.add(wheelGrp);

  // engine block, twin chrome exhausts with burnt tips, rear wing
  const engine = mesh(new THREE.BoxGeometry(0.72, 0.42, 0.55), S.darkMetal, 0, 0.52, -1.12);
  kart.add(engine);
  for (const side of [-1, 1]) {
    const pipe = mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.55, 14), S.chrome,
      side * 0.22, 0.60, -1.52);
    pipe.rotation.x = Math.PI / 2 - 0.12;
    kart.add(pipe);
    const tip = mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.12, 14),
      new THREE.MeshStandardMaterial({ color: 0x6a4a8a, metalness: 1, roughness: 0.3 }),
      side * 0.22, 0.635, -1.80);
    tip.rotation.x = Math.PI / 2 - 0.12;
    kart.add(tip);
    const strut = mesh(new THREE.BoxGeometry(0.06, 0.62, 0.16), S.carbon, side * 0.30, 0.86, -1.38);
    strut.rotation.x = 0.18;
    kart.add(strut);
  }
  const wingR = mesh(new THREE.BoxGeometry(1.55, 0.05, 0.44), paint, 0, 1.22, -1.46);
  wingR.rotation.x = -0.30;
  kart.add(wingR);
  const flapR = mesh(new THREE.BoxGeometry(1.55, 0.04, 0.30), accent, 0, 1.33, -1.56);
  flapR.rotation.x = -0.55;
  kart.add(flapR);
  for (const side of [-1, 1]) {
    const end = mesh(new THREE.BoxGeometry(0.04, 0.42, 0.62), S.carbon, side * 0.79, 1.20, -1.48);
    kart.add(end);
  }
  // tail light strip
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.07, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 1.8,
    }));
  tail.position.set(0, 0.62, -1.42);
  kart.add(tail);

  // wheels + suspension arms
  const wheels = [];
  const spots = [
    [-0.82, 0.34, 0.92, 0.34, 0.30], [0.82, 0.34, 0.92, 0.34, 0.30],
    [-0.86, 0.40, -0.98, 0.40, 0.40], [0.86, 0.40, -0.98, 0.40, 0.40],
  ];
  for (const [x, y, z, r, w] of spots) {
    const wh = buildWheel(r, w, spec.rim);
    wh.position.set(x, y, z);
    kart.add(wh);
    wheels.push(wh);
    const arm = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), S.darkMetal,
      x * 0.68, y + 0.10, z);
    arm.rotation.z = Math.PI / 2 - Math.sign(x) * 0.35;
    kart.add(arm);
    const arm2 = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), S.darkMetal,
      x * 0.68, y - 0.06, z + 0.12);
    arm2.rotation.z = Math.PI / 2 + Math.sign(x) * 0.2;
    kart.add(arm2);
  }

  const driver = buildDriver(spec.suit, spec.accent, spec.helmet);
  kart.add(driver);

  // shield bubble (hidden until the item is used)
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 28, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0x66d9ff, transparent: true, opacity: 0.22, roughness: 0.05,
      metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false,
    }));
  bubble.position.set(0, 0.75, 0);
  bubble.scale.set(1, 0.82, 1.25);
  bubble.visible = false;
  kart.add(bubble);

  // boost flames (hidden until boosting)
  const flames = [];
  for (const side of [-1, 1]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.85, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffa63d, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    flame.position.set(side * 0.22, 0.64, -2.25);
    flame.rotation.x = -Math.PI / 2 - 0.12;
    flame.visible = false;
    kart.add(flame);
    flames.push(flame);
  }

  kart.userData = { wheels, wheelGrp, driver, bubble, flames, helmet: driver.userData.helmet };
  return kart;
}
