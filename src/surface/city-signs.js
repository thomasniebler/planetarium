// Advertising in a city world: lit panels on the houses round the plaza and along the boulevards, and an airship over
// every plaza that has nothing to sell but says so. All of it invented, none of it true.
import * as THREE from 'three';
import { hash } from './noise.js';

// [big, small, background, ink, style]
export const ADS = [
  ['FOR RENT', '9 m², canal view, no canal. Only 11 moons deposit.', '#10202c', '#ffd58a'],
  ['LOST: ONE MOON', 'Grey, round, answers to “Gary”. Reward.', '#efe9da', '#20201e'],
  ['SLOW LANTERN', 'EXPRESS DELIVERY. Since 40,000 years. Any day now.', '#2b1206', '#ffb45c'],
  ['GRAVITY SALE', 'Everything must go down.', '#c3171c', '#ffffff'],
  ['VISIT EARTH', 'Mostly water. Bring a towel and a permit A38.', '#0a3c6e', '#d9f1ff'],
  ['DENTIST', 'Now also for species with teeth.', '#e8f4f2', '#0b6b63'],
  ['BLACK HOLE STORAGE', 'Unlimited space. No returns.', '#050506', '#f2f2f2'],
  ['THIS SIGN', 'was cheaper than fixing the wall behind it.', '#d8b21a', '#1b1a16'],
  ['HOVERCAR WASH', 'We do the underside. Somebody has to.', '#07324a', '#7fe3ff'],
  ['THINK OF A NUMBER', 'Wrong. Try our insurance.', '#3a1450', '#f5c8ff'],
  ['QUIET PLEASE', 'The philosophers on floor 212 have nearly got it.', '#e9e4d6', '#3b3427'],
  ['PARKING', '3 minutes free. Fines are sent at light speed.', '#123c8c', '#ffffff'],
];
const FLOWN = ['THIS AIRSHIP INTENTIONALLY LEFT BLANK', 'IF YOU CAN READ THIS, LOOK WHERE YOU ARE GOING', 'YOUR ADVICE HERE', 'DO NOT LOOK UP'];

function draw(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function fit(g, text, x, y, width, size, font) { g.font = `${font} ${size}px system-ui, "Segoe UI", Helvetica, Arial, sans-serif`; const w = g.measureText(text).width; if (w > width) g.font = `${font} ${Math.floor(size * width / w)}px system-ui, "Segoe UI", Helvetica, Arial, sans-serif`; g.fillText(text, x, y); }
const COLS = 2, ROWS = 6, W = 768, H = 384;
const sheet = () => draw(COLS * W, ROWS * H, (g) => ADS.forEach(([big, small, back, ink], i) => {
  const x = i % COLS * W, y = Math.floor(i / COLS) * H; g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.fillStyle = back; g.fillRect(x, y, W, H);
  g.strokeStyle = ink; g.globalAlpha = 0.5; g.lineWidth = 6; g.strokeRect(x + 16, y + 16, W - 32, H - 32); g.globalAlpha = 1; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, big, x + W / 2, y + H * 0.42, W - 90, 120, '800'); fit(g, small, x + W / 2, y + H * 0.74, W - 90, 46, '500'); g.restore();
}));

export function createSigns({ map, hf, city, low, shadows }) {
  const group = new THREE.Group(), tex = sheet(), lit = new THREE.MeshBasicMaterial({ map: tex }), geo = new THREE.BufferGeometry(), panels = new THREE.Mesh(geo, lit), MOST = low ? 40 : 140; panels.frustumCulled = false; group.add(panels);
  const P = new Float32Array(12 * MOST), UV = new Float32Array(8 * MOST), idx = []; for (let k = 0; k < MOST; k++) idx.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); geo.setIndex(idx); geo.setDrawRange(0, 0);
  // the airship: a hull with four fins, a gondola, and a band of writing on either side
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, metalness: 0.25, roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: 0x22262b, metalness: 0.4, roughness: 0.4 });
  const profile = Array.from({ length: 41 }, (_, i) => { const t = i / 40; return new THREE.Vector2(Math.max(0.01, 9 * Math.sin(Math.PI * t ** 0.72) ** 0.72), (t - 0.5) * 78); }), hull = new THREE.LatheGeometry(profile, 48); hull.rotateX(Math.PI / 2);
  const words = FLOWN.map((s) => draw(2048, 160, (g) => { g.fillStyle = '#0a0d12'; g.fillRect(0, 0, 2048, 160); g.fillStyle = '#ffc25a'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, s, 1024, 84, 1960, 118, '700'); }));
  const band = new THREE.PlaneGeometry(46, 3.6), ships = words.map((t) => {
    const s = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: t }), h = new THREE.Mesh(hull, skin), cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 11), dark); cab.position.set(0, -9.6, -6); s.add(h, cab);
    for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9, 9), skin); const a = k * Math.PI / 2 + Math.PI / 4; f.position.set(Math.cos(a) * 7, Math.sin(a) * 7, 31); f.rotation.z = a - Math.PI / 2; s.add(f); }
    for (const e of [-1, 1]) { const p = new THREE.Mesh(band, m); p.position.set(e * 9.35, 0.4, -3); p.rotation.y = e * Math.PI / 2; p.userData.noShadow = true; s.add(p); }
    s.traverse((o) => { if (o.isMesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = shadows; }); s.visible = false; group.add(s); return s;
  });
  let homes = [];
  const self = {
    group, get count() { return geo.drawRange.count / 6; },
    // boroughs near by, nearest first
    update(boroughs, x, z) {
      let n = 0; homes = boroughs.slice(0, ships.length);
      for (const b of city.list) {
        if (n >= MOST) break; if (b.use === 'residential' || b.h < 18 || b.giant && Math.hypot(b.lx, b.lz) > 900) continue; const r = Math.hypot(b.lx, b.lz), id = Math.abs(Math.round(b.lx * 7 + b.lz * 13)), ways = map.boroughs.links(b.A);
        const on = ways.some((l) => l.dir[0] * b.lx + l.dir[1] * b.lz > 0 && Math.abs(l.dir[0] * b.lz - l.dir[1] * b.lx) < 58); if (!(r < 230 || (on && hash(id, 3, b.A.seed) < 0.75))) continue;
        // on the wall that looks towards the plaza, or the boulevard
        let tx = -b.lx, tz = -b.lz; if (r > 150 && on) { const l = ways.reduce((p, q) => (Math.abs(q.dir[0] * b.lz - q.dir[1] * b.lx) / (q.dir[0] * b.lx + q.dir[1] * b.lz > 0 ? 1 : 1e-3) < Math.abs(p.dir[0] * b.lz - p.dir[1] * b.lx) / (p.dir[0] * b.lx + p.dir[1] * b.lz > 0 ? 1 : 1e-3) ? q : p)), t = l.dir[0] * b.lx + l.dir[1] * b.lz - 30; tx = l.dir[0] * t - b.lx; tz = l.dir[1] * t - b.lz; }
        const ew = Math.abs(tx) / b.w > Math.abs(tz) / b.d, room = (ew ? b.d : b.w) * 0.8, w = Math.min(room, 10 + 12 * hash(id, 5, b.A.seed)), h = w / 2, up = 7 + h / 2 + Math.min(b.h * 0.5, 22) * hash(id, 6, b.A.seed); if (b.use === 'civic' && up + h / 2 > b.h * 0.25) continue;
        const parts = b.parts ?? [], own = parts.find(([ox, oz, y0, y1, sx, sz]) => y0 <= up + b.street - h / 2 && y1 >= up + b.street + h / 2 && Math.min(sx, sz) > 5); if (!own) continue;
        const [ox, oz, , , sx, sz] = own; if ((ew ? sz : sx) < w) continue; const e = Math.sign(ew ? tx : tz), px = ew ? ox + e * (sx / 2 + 0.25) : ox, pz = ew ? oz : oz + e * (sz / 2 + 0.25), ax = ew ? 0 : e, az = ew ? -e : 0, i = (id + b.A.seed) % ADS.length;
        const u0 = i % COLS / COLS, v0 = 1 - (Math.floor(i / COLS) + 1) / ROWS;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([s, t], k) => { const lx = px + ax * s * w / 2, lz = pz + az * s * w / 2; P.set([b.x + b.c * lx - b.s * lz, b.y + b.street + up + t * h / 2, b.z + b.s * lx + b.c * lz], 12 * n + 3 * k); UV.set([u0 + (s + 1) / 2 / COLS, v0 + (t + 1) / 2 / ROWS], 8 * n + 2 * k); });
        n++;
      }
      geo.setDrawRange(0, 6 * n); geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true;
    },
    move(t, day) {
      lit.color.setScalar(0.75 + 1.3 * (1 - day)); ships.forEach((s, i) => {
        const b = homes[i]; s.visible = !!b; if (!b) return; s.children.forEach((o) => { if (o.geometry === band) o.material.color.setScalar(0.9 + 1.4 * (1 - day)); });
        // round the plaza, slowly, clear of the landmark
        const a = t * 0.011 * (b.id % 2 ? 1 : -1) + b.seed, r = 330, dir = b.id % 2 ? 1 : -1, [x, z] = map.put(b, r * Math.cos(a), r * Math.sin(a)), [X, Z] = map.put(b, r * Math.cos(a + 0.02 * dir), r * Math.sin(a + 0.02 * dir));
        s.position.set(x, b.level + 175 + 6 * Math.sin(t * 0.05 + b.seed) + hf.frame.sag(x, z), z); s.rotation.y = Math.atan2(x - X, z - Z);
      });
    },
    dispose() { geo.dispose(); lit.dispose(); tex.dispose(); hull.dispose(); band.dispose(); skin.dispose(); dark.dispose(); for (const t of words) t.dispose(); for (const s of ships) s.traverse((o) => { o.geometry?.dispose(); if (o.geometry === band) o.material.dispose(); }); },
  };
  return self;
}
