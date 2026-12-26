// What came home from the expeditions, on show next to the landing spot above Würzburg: a stone for every find, with a plate
// that says what it is and where it is from. The place is real, the exhibition and what it shows are invented. A few draw calls in all.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../surface/noise.js';
import { SAMPLES } from './expedition.js';
import { crystals } from './finds-view.js';

export const SHOWN = 12;
const HIGH = 1.05, WIDE = 0.62, COLS = 6, GAP = 1.75, REACH = 2.1;
const COLOURS = new Map(Object.values(SAMPLES).flat().map(([name, , colour]) => [name, colour])), KIND = { species: 0x8fd18a, folk: 0xffc45a, ruin: 0x4fe8ff };
export const colourOf = (f) => (f.what === 'sample' ? COLOURS.get(f.name) ?? 0xb8c4d8 : KIND[f.what] ?? 0xb8c4d8);
export const exhibits = (shelf) => [...shelf].sort((a, b) => b.points - a.points).slice(0, SHOWN);
// the stones round (0, 0), the first row in front: [{ x, z }], the visitor stands at +z
export const layout = (n) => Array.from({ length: n }, (_, i) => { const row = Math.floor(i / COLS), wide = Math.min(COLS, n - row * COLS); return { x: (i % COLS - (wide - 1) / 2) * GAP, z: -row * 2.1 }; });
const JOKES = { sample: ['Please do not lick it. Again.', 'The insurance calls it a rock.', 'Customs has questions.'], species: ['It did not sign a release form.', 'Field notes, slightly chewed.'], folk: ['They asked for a copy.', 'An interview. The lantern did most of the talking.'], ruin: ['A rubbing of the signs. Nobody has dared to read it aloud.'] };
export function plateOf(f, pick = (a) => a[0]) {
  return `${f.name}, ${f.what === 'sample' ? 'from' : 'met on'} ${f.place}`.replace('Ruin, met on', 'Signs from a ruin on') + `: ${f.points} points${f.n > 1 ? `, brought home ${f.n} times` : ''} (invented). ${pick(JOKES[f.what] ?? JOKES.sample)}`;
}

const tint = (g, colour) => {
  const o = g.index ? g.toNonIndexed() : g; if (o !== g) g.dispose(); for (const k of Object.keys(o.attributes)) if (!['position', 'normal'].includes(k)) o.deleteAttribute(k);
  const c = new THREE.Color(colour), a = new Float32Array(3 * o.attributes.position.count); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); return o;
};
function thing(f, r) {
  const c = colourOf(f);
  if (f.what === 'species') return [tint(new THREE.BoxGeometry(0.34, 0.07, 0.26).rotateX(0.35).translate(0, 0.12, 0), c), tint(new THREE.BoxGeometry(0.3, 0.075, 0.22).rotateX(0.35).translate(0.012, 0.125, 0), 0xf4efe0)];      // a notebook
  if (f.what === 'folk') return [tint(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 8).translate(0, 0.03, 0), 0x4a3b2c), tint(new THREE.SphereGeometry(0.1, 10, 8).translate(0, 0.17, 0), c), tint(new THREE.ConeGeometry(0.13, 0.1, 8).translate(0, 0.31, 0), 0x4a3b2c)];
  if (f.what === 'ruin') return [tint(new THREE.CylinderGeometry(0.06, 0.12, 0.5, 4).translate(0, 0.25, 0), 0x77787a), tint(new THREE.ConeGeometry(0.085, 0.1, 4).translate(0, 0.55, 0), c)];
  return [tint(crystals(r).scale(0.5, 0.5, 0.5).translate(0, -0.02, 0), c)];
}
// all plates on one sheet, 2 × 7 of them; the last row is the sign over it all
function sheet(list) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
  const line = (s, u, v, w, font) => { let px = font; do { x.font = `600 ${px}px system-ui, sans-serif`; px -= 2; } while (px > 14 && x.measureText(s).width > w); x.fillText(s, u, v); };
  x.fillStyle = '#17130c'; x.fillRect(0, 0, 1024, 1024);
  list.forEach((f, i) => { const u = 256 + (i % 2) * 512, v = 73 + Math.floor(i / 2) * 146; x.strokeStyle = '#c9a24a'; x.lineWidth = 5; x.strokeRect(u - 248, v - 65, 496, 130); x.fillStyle = '#ffe9b0'; line(f.name, u, v - 24, 470, 44); x.fillStyle = '#e8dcc0'; line(`${f.place} · ${f.points} points`, u, v + 30, 470, 34); });
  x.strokeStyle = '#c9a24a'; x.lineWidth = 6; x.strokeRect(6, 882, 1012, 136); x.fillStyle = '#ffe9b0'; line(list.length ? 'Brought home by you' : 'Reserved for your finds', 512, 926, 960, 62); x.fillStyle = '#e8dcc0'; line(list.length ? 'Museum of things from elsewhere (invented)' : 'Ideas → Expedition into the unknown (invented)', 512, 984, 960, 36);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const plate = (w, h, u0, v0, u1, v1) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? 1 - v0 : 1 - v1); return g; };

// kept: the account (expedition.js) with its shelf. host: scene, low, H(x, z), spot(x, z, room), pos, say
export function createTrophies({ kept, host }) {
  const group = new THREE.Group(), own = []; let shown = [], stands = [], v = new THREE.Vector3(); host.scene.add(group);
  const mesh = (list, material) => { const g = mergeGeometries(list); list.forEach((q) => q.dispose()); const o = new THREE.Mesh(g, material); o.castShadow = o.receiveShadow = !host.low; group.add(o); own.push(g, material); return o; };
  const at = (s) => group.localToWorld(v.set(s.x, 0, s.z)), near = () => { let best = null, d = REACH; for (const s of stands) { const p = at(s), q = Math.hypot(p.x - host.pos.x, p.z - host.pos.z); if (q < d) { d = q; best = s; } } return best; };
  // the first free ground round the visitor, from just beside the view outwards: { x, z, a } or null
  function room(eye, yaw, n) {
    const l = layout(Math.max(1, n)); let best = null;
    for (const far of [9, 13, 18, 24]) for (const off of [0.55, -0.55, 0.9, -0.9, 0.25, -0.25, 1.4, -1.4, 2, -2]) {
      const a = yaw + off, x = eye.x - Math.sin(a) * far, z = eye.z - Math.cos(a) * far, c = Math.cos(a), s = Math.sin(a), all = [...l, { x: 0, z: -4.4 }], hs = [];
      const ok = all.filter((p) => { const X = x + c * p.x + s * p.z, Z = z - s * p.x + c * p.z; hs.push(host.H(X, Z)); return host.spot(X, Z, 0.5); }).length, steep = Math.max(...hs) - Math.min(...hs), score = ok / all.length - 0.12 * Math.max(0, steep - 0.6) - 0.004 * far;
      if (!best || score > best.score) best = { x, z, a, score }; if (ok === all.length && steep < 1.2) return best;
    }
    return best?.score > 0.6 ? best : null;
  }
  const api = {
    get on() { return stands.length > 0 || group.children.length > 0; }, get list() { return shown; },
    // eye: where one gets out, yaw: which way one looks
    enter(eye, yaw) {
      api.clear(); const list = exhibits(kept.shelf), p = room(eye, yaw, list.length); if (!p) return false;
      const y0 = host.H(p.x, p.z), c = Math.cos(p.a), s = Math.sin(p.a), h = (q) => host.H(p.x + c * q.x + s * q.z, p.z - s * q.x + c * q.z) - y0, stone = [], things = [], plates = [], r = rng(1907); group.position.set(p.x, y0, p.z); group.quaternion.setFromEuler(new THREE.Euler(0, p.a, 0));
      const places = layout(list.length);
      list.forEach((f, i) => {
        const q = places[i], y = h(q); stone.push(tint(new THREE.BoxGeometry(WIDE, HIGH + 1, WIDE).translate(q.x, y + HIGH / 2 - 0.5, q.z), 0xb9b2a4), tint(new THREE.BoxGeometry(WIDE + 0.1, 0.07, WIDE + 0.1).translate(q.x, y + HIGH, q.z), 0xd8d2c4));
        for (const g of thing(f, r)) things.push(g.translate(q.x, y + HIGH + 0.03, q.z)); const k = Math.floor(i / 2) * 146 / 1024, u = (i % 2) / 2; plates.push(plate(0.56, 0.16, u, k, u + 0.5, k + 146 / 1024).rotateX(-0.12).translate(q.x, y + 0.82, q.z + WIDE / 2 + 0.03));
        stands.push({ f, x: q.x, y, z: q.z });
      });
      const back = { x: 0, z: list.length > COLS ? -4.4 : -2.2 }, y = h(back); for (const x of [-1.35, 1.35]) stone.push(tint(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 8).translate(x, y + 1.2, back.z), 0x5a4a34));
      stone.push(tint(new THREE.BoxGeometry(3.1, 0.5, 0.05).translate(0, y + 2.55, back.z - 0.035), 0x3a2e1e)); plates.push(plate(3, 0.42, 0, 876 / 1024, 1, 1).translate(0, y + 2.55, back.z));
      const map = sheet(list); own.push(map); mesh(stone, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 })); if (things.length) mesh(things, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.05, flatShading: true }));
      mesh(plates, new THREE.MeshStandardMaterial({ map, roughness: 0.6, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 })).castShadow = false; group.updateMatrixWorld(true); shown = list; return true;
    },
    clear() { for (const o of own) o.dispose(); own.length = 0; group.clear(); shown = []; stands = []; },
    // the ground has another frame
    carry(M, Q) { if (!group.children.length) return; group.position.applyMatrix4(M); group.quaternion.premultiply(Q); group.updateMatrixWorld(true); },
    hint: () => (stands.length && near() ? 'E: read the plate' : null),
    use() { const s = stands.length ? near() : null; if (!s) return false; host.say(plateOf(s.f, (a) => a[Math.floor(Math.random() * a.length)]), 7); return true; },
    solids: (x, z, reach) => stands.map((s) => { const p = at(s); return { x: p.x, z: p.z, r: 0.42, top: p.y + s.y + HIGH }; }).filter((o) => Math.hypot(o.x - x, o.z - z) < reach + 1),
    marks: () => stands.map((s, k) => { const p = at(s); return { what: 'exhibit', id: `exhibit-${k}`, name: s.f.name, p: { x: p.x, y: p.y, z: p.z } }; }),
  };
  return api;
}
