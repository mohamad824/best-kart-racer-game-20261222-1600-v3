// Procedural canvas textures: every surface in Skyline City GP is painted here,
// no image files. Each painter returns a THREE.CanvasTexture ready to tile.
import * as THREE from '../vendor/three/three.module.min.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Small deterministic RNG so the world looks identical on every load.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Asphalt: dark aggregate speckle, patched tar bands, twin polished wheel
// lines, painted edge lines and a dashed centre line. U runs across the road.
export function asphaltTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(7101);
  g.fillStyle = '#3c4046'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) {
    const v = 46 + r() * 70;
    g.fillStyle = `rgb(${v | 0},${(v + 4) | 0},${(v + 10) | 0})`;
    g.fillRect(r() * 512, r() * 512, 1.6, 1.6);
  }
  for (let i = 0; i < 46; i++) { // pale stone flecks catching the sun
    g.fillStyle = 'rgba(210,214,220,0.5)';
    g.fillRect(r() * 512, r() * 512, 2.4, 1.6);
  }
  for (let i = 0; i < 7; i++) { // tar repair patches
    g.fillStyle = 'rgba(24,26,30,0.35)';
    const y = r() * 512;
    g.fillRect(0, y, 512, 6 + r() * 22);
  }
  // polished dark wheel tracks where thousands of karts have run
  for (const x of [128, 196, 316, 384]) {
    const grad = g.createLinearGradient(x - 34, 0, x + 34, 0);
    grad.addColorStop(0, 'rgba(18,19,22,0)');
    grad.addColorStop(0.5, 'rgba(18,19,22,0.42)');
    grad.addColorStop(1, 'rgba(18,19,22,0)');
    g.fillStyle = grad; g.fillRect(x - 34, 0, 68, 512);
  }
  // faint old skid arcs
  g.strokeStyle = 'rgba(15,15,17,0.30)'; g.lineWidth = 9;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(90 + r() * 330, r() * 512, 130 + r() * 160, r() * 2, r() * 2 + 1.1);
    g.stroke();
  }
  // pale blue-white sheen band down the racing surface centre
  const sheen = g.createLinearGradient(70, 0, 442, 0);
  sheen.addColorStop(0, 'rgba(190,220,245,0)');
  sheen.addColorStop(0.5, 'rgba(205,232,252,0.34)');
  sheen.addColorStop(1, 'rgba(190,220,245,0)');
  g.fillStyle = sheen; g.fillRect(70, 0, 372, 512);
  // edge lines + dashed centre
  g.fillStyle = '#f4f6f8';
  g.fillRect(14, 0, 10, 512); g.fillRect(488, 0, 10, 512);
  g.fillStyle = 'rgba(244,246,248,0.92)';
  g.fillRect(250, 18, 12, 150); g.fillRect(250, 344, 12, 150);
  return tex(c);
}

// Red/white kerb blocks with chipped paint and grime in the joints.
export function kerbTexture() {
  const [c, g] = canvas(128, 256);
  const r = rng(4242);
  for (let i = 0; i < 2; i++) {
    g.fillStyle = i ? '#e8e6e1' : '#c62f2f';
    g.fillRect(0, i * 128, 128, 128);
    for (let j = 0; j < 900; j++) {
      const v = r() * 60;
      g.fillStyle = `rgba(${40 + v | 0},${36 + v | 0},${34 + v | 0},0.35)`;
      g.fillRect(r() * 128, i * 128 + r() * 128, 2, 2);
    }
    g.fillStyle = 'rgba(30,28,26,0.55)';
    g.fillRect(0, i * 128, 128, 4);
  }
  const t = tex(c); return t;
}

// Alpine meadow: layered green noise, mown stripes, tiny wildflowers.
export function grassTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(9911);
  g.fillStyle = '#4d8f3a'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) { // mowing bands
    g.fillStyle = i % 2 ? 'rgba(255,255,220,0.055)' : 'rgba(10,60,10,0.07)';
    g.fillRect(i * 64, 0, 64, 512);
  }
  for (let i = 0; i < 34000; i++) {
    const gr = 96 + r() * 96;
    g.fillStyle = `rgb(${(gr * 0.42) | 0},${gr | 0},${(gr * 0.34) | 0})`;
    g.fillRect(r() * 512, r() * 512, 1.5, 3.2);
  }
  const cols = ['#fff6c9', '#ffd7e8', '#ffffff', '#ffe27a'];
  for (let i = 0; i < 260; i++) {
    g.fillStyle = cols[(r() * cols.length) | 0];
    g.beginPath(); g.arc(r() * 512, r() * 512, 1.7, 0, 7); g.fill();
  }
  return tex(c, 60, 60);
}

// Lakeshore sand / dirt shortcut surface.
export function sandTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(31337);
  g.fillStyle = '#d9bd8a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 12000; i++) {
    const v = 168 + r() * 70;
    g.fillStyle = `rgb(${v | 0},${(v * 0.85) | 0},${(v * 0.58) | 0})`;
    g.fillRect(r() * 256, r() * 256, 1.8, 1.8);
  }
  return tex(c, 8, 8);
}

// Water: deep teal base with sun-glitter streaks; scrolled at runtime.
export function waterTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(2718);
  const grad = g.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#1b7f9e'); grad.addColorStop(0.55, '#146b8c');
  grad.addColorStop(1, '#0d5578');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const y = r() * 512, len = 14 + r() * 70;
    g.fillStyle = `rgba(190,235,255,${0.05 + r() * 0.20})`;
    g.fillRect(r() * 512, y, len, 1.6);
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,246,200,${0.10 + r() * 0.35})`;
    g.fillRect(r() * 512, r() * 512, 3 + r() * 9, 1.4);
  }
  return tex(c, 6, 6);
}

// Chalet facade: warm plaster, window grid with shutters, flower boxes.
export function facadeTexture(base, shutter) {
  const [c, g] = canvas(256, 256);
  const r = rng(base.length * 977 + shutter.length);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(90,70,50,${r() * 0.08})`;
    g.fillRect(r() * 256, r() * 256, 3, 3);
  }
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 22 + col * 60, y = 26 + row * 76;
      g.fillStyle = '#5a4230'; g.fillRect(x - 4, y - 4, 40, 52);
      const glass = g.createLinearGradient(x, y, x + 32, y + 44);
      glass.addColorStop(0, '#bfe3f2'); glass.addColorStop(0.5, '#5d8aa8');
      glass.addColorStop(1, '#2e4d63');
      g.fillStyle = glass; g.fillRect(x, y, 32, 44);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(x + 14, y, 3, 44); g.fillRect(x, y + 20, 32, 3);
      g.fillStyle = shutter;
      g.fillRect(x - 15, y, 10, 44); g.fillRect(x + 37, y, 10, 44);
      g.fillStyle = '#7a4a2b'; g.fillRect(x - 2, y + 46, 36, 7);
      for (let f = 0; f < 9; f++) {
        g.fillStyle = ['#e84a6f', '#ffb3c7', '#ffffff'][(r() * 3) | 0];
        g.beginPath(); g.arc(x + 2 + r() * 30, y + 45 + r() * 5, 2.6, 0, 7); g.fill();
      }
    }
  }
  return tex(c);
}

// Roof shingles.
export function roofTexture(color) {
  const [c, g] = canvas(256, 256);
  const r = rng(color.length * 131);
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 22) {
    for (let x = 0; x < 256; x += 30) {
      g.fillStyle = `rgba(0,0,0,${0.10 + r() * 0.16})`;
      g.fillRect(x + ((y / 22) % 2) * 15 - 15, y + 17, 28, 5);
      g.fillStyle = `rgba(255,255,255,${r() * 0.07})`;
      g.fillRect(x + ((y / 22) % 2) * 15 - 15, y, 28, 3);
    }
  }
  return tex(c, 3, 3);
}

// Mountain rock with snow creeping down the gullies (V = height).
export function mountainTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(60606);
  const grad = g.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0, '#3f5a3c');       // forested foot
  grad.addColorStop(0.34, '#5d6658');
  grad.addColorStop(0.58, '#7c8288');    // bare rock
  grad.addColorStop(0.78, '#aeb8bf');
  grad.addColorStop(0.9, '#ffffff');     // snowcap
  grad.addColorStop(1, '#ffffff');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) { // rock strata streaks
    g.strokeStyle = `rgba(40,44,48,${0.10 + r() * 0.22})`;
    g.lineWidth = 1 + r() * 3;
    const x = r() * 512, y = 120 + r() * 320;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 90, y + 40 + r() * 90); g.stroke();
  }
  for (let i = 0; i < 90; i++) { // snow tongues
    g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.5})`;
    const x = r() * 512;
    g.beginPath();
    g.moveTo(x, 40 + r() * 60);
    g.lineTo(x + 10 + r() * 26, 40);
    g.lineTo(x + 6 + r() * 10, 150 + r() * 130);
    g.closePath(); g.fill();
  }
  return tex(c, 2, 1);
}

// Tire tread: chevron blocks around the circumference.
export function treadTexture() {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#17181a'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#26282c';
  for (let x = 0; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 8); g.lineTo(x + 20, 64); g.lineTo(x, 120);
    g.lineTo(x + 12, 120); g.lineTo(x + 32, 64); g.lineTo(x + 12, 8);
    g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.8)';
  g.fillRect(0, 60, 256, 7);
  const t = tex(c, 3, 1); return t;
}

// Carbon-fibre weave for wings, floors and seat shells.
export function carbonTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#101114'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      g.fillStyle = ((x + y) / 8) % 2 ? '#23262c' : '#17191e';
      g.fillRect(x, y, 7, 7);
    }
  }
  return tex(c, 4, 4);
}

// Number plate: white roundel, bold digit, thin ring in the kart colour.
export function numberPlate(num, ring) {
  const [c, g] = canvas(256, 256);
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#f7f5ef';
  g.beginPath(); g.arc(128, 128, 118, 0, 7); g.fill();
  g.lineWidth = 14; g.strokeStyle = ring;
  g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke();
  g.fillStyle = '#181a20';
  g.font = '900 138px "Trebuchet MS", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), 128, 136);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Sponsor-style banner strip for barriers and the gantry.
export function bannerTexture(words, bg, fg) {
  const [c, g] = canvas(1024, 128);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = fg;
  g.font = '900 italic 72px "Trebuchet MS", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(words, 512, 68);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(0, 0, 1024, 8); g.fillRect(0, 120, 1024, 8);
  const t = tex(c); t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
}

// Soft round sprite for smoke, clouds, glow and confetti shading.
export function puffTexture() {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Checkered flag cloth.
export function checkerTexture() {
  const [c, g] = canvas(256, 160);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
    g.fillStyle = (x + y) % 2 ? '#14161a' : '#f6f6f6';
    g.fillRect(x * 22, y * 20, 22, 20);
  }
  return tex(c);
}

// Item box face: glowing question mark on a jewel gradient.
export function itemBoxTexture() {
  const [c, g] = canvas(256, 256);
  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#37e0ff'); grad.addColorStop(0.5, '#7a5cff');
  grad.addColorStop(1, '#ff4fd8');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 14;
  g.strokeRect(14, 14, 228, 228);
  g.fillStyle = '#ffffff';
  g.font = '900 168px "Trebuchet MS", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 10; g.shadowOffsetY = 6;
  g.fillText('?', 128, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// City tower facade: pale flat-shaded walls, bold teal window grid with
// varied lit panes and a darker ground floor.
export function cityFacadeTexture(base, win, seed) {
  const [c, g] = canvas(256, 512);
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = `rgba(70,90,110,${r() * 0.07})`;
    g.fillRect(r() * 256, r() * 512, 3, 3);
  }
  const cols = 6, rows = 12;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = 16 + col * 39, y = 18 + row * 39;
      const lit = r();
      g.fillStyle = lit < 0.14 ? '#bdf3ff' : lit < 0.3 ? '#0e7d94' : win;
      g.fillRect(x, y, 26, 30);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(x, y, 26, 5);
      g.fillStyle = 'rgba(20,40,60,0.35)';
      g.fillRect(x, y + 26, 26, 4);
    }
  }
  g.fillStyle = 'rgba(30,48,66,0.85)';
  g.fillRect(0, 486, 256, 26);
  return tex(c);
}

// Pale concrete for barriers, pillars and overpass decks.
export function concreteTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(5150);
  g.fillStyle = '#c9d2d8'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 175 + r() * 55;
    g.fillStyle = `rgb(${v | 0},${(v + 6) | 0},${(v + 12) | 0})`;
    g.fillRect(r() * 256, r() * 256, 2, 2);
  }
  g.fillStyle = 'rgba(90,105,118,0.5)';
  g.fillRect(0, 0, 256, 5); g.fillRect(0, 128, 256, 4);
  g.fillRect(0, 0, 5, 256); g.fillRect(128, 0, 4, 256);
  return tex(c, 2, 1);
}

// City ground plane: pale paving slabs with faint street grid.
export function plazaTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(8080);
  g.fillStyle = '#aebfc6'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = 155 + r() * 55;
    g.fillStyle = `rgb(${v | 0},${(v + 8) | 0},${(v + 14) | 0})`;
    g.fillRect(r() * 512, r() * 512, 2.4, 2.4);
  }
  g.strokeStyle = 'rgba(80,100,114,0.55)'; g.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke();
  }
  return tex(c, 46, 46);
}

// Barrier block face: concrete with a bold red top stripe.
export function barrierTexture() {
  const [c, g] = canvas(256, 128);
  const r = rng(6060);
  g.fillStyle = '#d3dbe0'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 4200; i++) {
    const v = 185 + r() * 50;
    g.fillStyle = `rgb(${v | 0},${(v + 5) | 0},${(v + 10) | 0})`;
    g.fillRect(r() * 256, r() * 128, 2, 2);
  }
  g.fillStyle = '#d8232a'; g.fillRect(0, 0, 256, 26);
  g.fillStyle = '#f4f6f8'; g.fillRect(0, 26, 256, 8);
  g.fillStyle = 'rgba(40,55,70,0.45)'; g.fillRect(0, 112, 256, 16);
  return tex(c);
}
