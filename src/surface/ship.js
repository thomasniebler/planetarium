// The things people brought along: the lander, the cutting laser and the cargo cases. Built like hardware – painted
// and bare metal, heat-shield tiles, struts with pistons – with textures painted on canvases (colour, relief, gloss).
import { createGlove } from './glove.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './noise.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const texture = (c, low, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 1 : 8; t.wrapS = THREE.RepeatWrapping; return t; };

// Normal map from a painted height canvas (red = height); k = strength; wraps around in u.
function normalMap(c, k) {
  const W = c.width, H = c.height, src = c.getContext('2d').getImageData(0, 0, W, H).data, [o, x] = canvas(W, H), out = x.createImageData(W, H), d = out.data;
  for (let j = 0, i = 0; j < H; j++) {
    const up = Math.max(0, j - 1) * W, dn = Math.min(H - 1, j + 1) * W, row = j * W;
    for (let a = 0; a < W; a++, i += 4) {
      const dx = (src[4 * (row + (a + 1) % W)] - src[4 * (row + (a + W - 1) % W)]) * k, dy = (src[4 * (up + a)] - src[4 * (dn + a)]) * k;
      const l = 127.5 / Math.hypot(dx, dy, 1);
      d[i] = 127.5 - dx * l; d[i + 1] = 127.5 - dy * l; d[i + 2] = 127.5 + l; d[i + 3] = 255;
    }
  }
  x.putImageData(out, 0, 0);
  return texture(o, false, false);
}

// ---- the lander ----------------------------------------------------------------------------------------------------
const Y0 = 1.35, Y1 = 10.8, RAD = 1.42, SHOULDER = 6.7;
const hullR = (y) => { if (y <= SHOULDER) return RAD - 0.03 * Math.max(0, 1.7 - y); const t = (y - SHOULDER) / (Y1 - SHOULDER); return RAD * Math.pow(Math.max(0, 1 - Math.pow(t, 1.9)), 0.72); };

// White paint over metal on the lee side, a shield of dark hexagonal tiles on the other. u = 0.5 is the front (+z).
function hullMaps(low) {
  const W = low ? 1024 : 2048, H = W, s = W / 2048, R = rng(77);
  const [cc, x] = canvas(W, H), [hc, h] = canvas(W, H), [gc, g] = canvas(W, H);
  const py = (m) => (1 - (m - Y0) / (Y1 - Y0)) * H, mu = W / (2 * Math.PI * RAD), mv = H / (Y1 - Y0);   // pixels per metre
  x.fillStyle = '#d6d7d5'; x.fillRect(0, 0, W, H); h.fillStyle = 'rgb(150,0,0)'; h.fillRect(0, 0, W, H); g.fillStyle = 'rgb(0,118,20)'; g.fillRect(0, 0, W, H);
  // panels: each plate a little different in tone and height
  const rows = [1.35, 2.15, 3.3, 4.45, 5.6, 6.7, 7.7, 8.7, 9.7, 10.8], cols = 12;
  rows.slice(0, -1).forEach((y, j) => {
    for (let i = 0; i < cols; i++) {
      const a = (i + (j % 2) * 0.5) * W / cols, v = R();
      x.fillStyle = v < 0.5 ? `rgba(70,74,80,${0.12 * R()})` : `rgba(255,252,244,${0.25 * R()})`; h.fillStyle = `rgb(${146 + 8 * R()},0,0)`; g.fillStyle = `rgb(0,${100 + 45 * R()},${10 + 30 * R()})`;
      for (const o of [0, -W]) for (const c of [x, h, g]) c.fillRect(a + o, py(rows[j + 1]), W / cols, py(y) - py(rows[j + 1]));
    }
  });
  const seam = (x0, y0, x1, y1) => {
    for (const [c, col, w] of [[x, 'rgba(44,46,50,0.75)', 2.2], [h, 'rgb(70,0,0)', 3], [g, 'rgb(0,190,0)', 3]]) { c.strokeStyle = col; c.lineWidth = w * s; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  };
  rows.forEach((y, j) => {
    seam(0, py(y), W, py(y));
    if (rows[j + 1]) for (let i = 0; i < cols; i++) { const a = (i + (j % 2) * 0.5) * W / cols; seam(a, py(y), a, py(rows[j + 1])); }
    // flush fasteners along the seams
    for (let a = 5 * s; a < W; a += 15 * s) for (const o of [-9 * s, 9 * s]) {
      x.fillStyle = 'rgba(60,62,66,0.45)'; h.fillStyle = 'rgb(118,0,0)';
      for (const c of [x, h]) { c.beginPath(); c.arc(a, py(y) + o, 2 * s, 0, 7); c.fill(); }
    }
  });
  // access panels and vents
  for (let i = 0; i < 16; i++) {
    const a = (0.3 + 0.4 * R()) * W, y = py(1.8 + 5 * R()), w = (0.25 + 0.4 * R()) * mu, t = (0.18 + 0.3 * R()) * mv;
    x.fillStyle = `rgba(${R() < 0.5 ? '90,94,100' : '236,236,232'},0.35)`; x.fillRect(a, y, w, t);
    seam(a, y, a + w, y); seam(a + w, y, a + w, y + t); seam(a + w, y + t, a, y + t); seam(a, y + t, a, y);
  }
  // the heat shield: from the middle of the back, narrower towards the top, right around the nose
  const half = (y) => (y > 9.7 ? 0.5 : 0.235 + 0.03 * Math.max(0, y - SHOULDER) ** 1.6), th = 0.17, tw = th * 0.866;
  for (let j = 0, y = Y0; y < Y1; j++, y += th * 0.75) {
    const n = Math.round(2 * Math.PI * RAD / tw), hf = half(y);
    for (let i = 0; i < n; i++) {
      const u = (i + (j % 2) * 0.5) / n, off = Math.min(u, 1 - u);
      if (off > hf) continue;
      const cx = u * W, cy = py(y), v = R(), k = v < 0.006 ? 84 + 30 * R() : 24 + 16 * R();
      for (const [c, col, r] of [[x, '#0c0c0d', 1.02], [h, 'rgb(60,0,0)', 1.02], [g, 'rgb(0,240,0)', 1.02], [x, `rgb(${k},${k},${k * 1.04})`, 0.93], [h, `rgb(${170 + 14 * R()},0,0)`, 0.92], [g, `rgb(0,${150 + 60 * R()},0)`, 0.93]]) {
        c.fillStyle = col;
        for (const wrap of cx < 40 * s ? [0, W] : [0]) {
          c.beginPath();
          for (let q = 0; q < 6; q++) { const a = q * Math.PI / 3 + Math.PI / 6; c.lineTo(wrap + cx + Math.cos(a) * th / 2 * r * mu, cy + Math.sin(a) * th / 2 * r * mv); }
          c.fill();
        }
      }
    }
  }
  // markings
  x.fillStyle = '#20242a'; x.textAlign = 'center'; x.save(); x.translate(0.385 * W, py(4.95)); x.rotate(Math.PI / 2); x.scale(mv / mu, 1);
  x.font = `600 ${74 * s}px Helvetica, Arial, sans-serif`; x.fillText('PLANETARIUM', 0, 26 * s); x.restore();
  x.textAlign = 'left'; x.font = `600 ${26 * s}px Helvetica, Arial, sans-serif`; x.fillText('PX-7', 0.552 * W, py(5.85)); x.font = `${13 * s}px Helvetica, Arial, sans-serif`;
  x.fillText('RESCUE', 0.552 * W, py(4.1)); x.fillText('CAUTION  THRUSTER', 0.43 * W, py(7.3)); x.fillText('NO STEP', 0.57 * W, py(2.5));
  x.fillStyle = '#a8301f'; x.fillRect(0.552 * W, py(5.7), 92 * s, 5 * s);
  // wear: soot from the engines and streaks from the way down
  for (let i = 0; i < 260; i++) {
    const a = R() * W, L = (0.3 + 2.8 * R() * R()) * mv, y = R() < 0.6 ? H : py(Y0 + 8 * R()), gr = x.createLinearGradient(0, y, 0, y - L), al = (y === H ? 0.3 : 0.09) * R();
    gr.addColorStop(0, `rgba(52,44,36,${al})`); gr.addColorStop(1, 'rgba(52,44,36,0)'); x.fillStyle = gr; x.fillRect(a, y - L, (3 + 26 * R()) * s, L);
  }
  const so = x.createLinearGradient(0, H, 0, py(3)); so.addColorStop(0, 'rgba(38,34,31,0.72)'); so.addColorStop(0.4, 'rgba(60,54,48,0.25)'); so.addColorStop(1, 'rgba(60,54,48,0)'); x.fillStyle = so; x.fillRect(0, py(3), W, H);
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${R() < 0.6 ? '40,36,30' : '255,255,255'},${0.09 * R()})`; x.fillRect(R() * W, R() * H, (1 + 5 * R()) * s, (1 + 9 * R()) * s); }
  return { map: texture(cc, low, true), ...(!low && { normalMap: normalMap(hc, 0.035), gloss: texture(gc, false, false) }) };
}

// a patch lying on the hull: corners as [angle from the front, height], bilinear in between
function onHull(c, off, n = 8) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const s = i / n, t = j / n, at = (k) => (c[0][k] * (1 - s) + c[1][k] * s) * (1 - t) + (c[3][k] * (1 - s) + c[2][k] * s) * t, a = at(0), y = at(1), r = hullR(y) + off;
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(s, t);
    if (i < n && j < n) { const q = j * (n + 1) + i; idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function rod(p, q, r0, r1 = r0, seg = 12) {
  const g = new THREE.CylinderGeometry(r1, r0, p.distanceTo(q), seg), d = q.clone().sub(p).normalize();
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
}
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

export function createShip(low) {
  const g = new THREE.Group(), seg = low ? 24 : 64, m = hullMaps(low);
  const Std = low ? ({ roughness, metalness, roughnessMap, metalnessMap, normalMap: _, ...o }) => new THREE.MeshPhongMaterial({ ...o, shininess: 60 * (1 - roughness), specular: 0x444444 })
    : (o) => new THREE.MeshStandardMaterial(o);
  const hull = Std({ color: 0xffffff, map: m.map, normalMap: m.normalMap, roughnessMap: m.gloss, metalnessMap: m.gloss, roughness: low ? 0.6 : 1, metalness: low ? 0 : 1 });
  const mats = {
    dark: Std({ color: 0x24262a, roughness: 0.62, metalness: low ? 0.1 : 0.6 }), steel: Std({ color: 0x9a9da1, roughness: 0.34, metalness: low ? 0.3 : 0.95 }),
    white: Std({ color: 0xb9bab8, roughness: 0.55, metalness: 0.05 }), glass: Std({ color: 0x05080b, roughness: 0.04, metalness: low ? 0.2 : 0.65 }),
    gold: Std({ color: 0xb08d55, roughness: 0.3, metalness: low ? 0.2 : 0.9, flatShading: true }), bell: Std({ color: 0x4e4640, roughness: 0.45, metalness: low ? 0.2 : 0.85, side: THREE.DoubleSide }),
  };
  const parts = { dark: [], steel: [], white: [], glass: [], gold: [], bell: [] };

  const prof = [], N = low ? 26 : 60;
  for (let i = 0; i <= N; i++) { const t = i / N, y = Y0 + (Y1 - Y0) * (t < 0.4 ? t / 0.4 * 0.566 : 0.566 + 0.434 * Math.sin((t - 0.4) / 0.6 * Math.PI / 2)); prof.push([Math.max(0.001, hullR(y)), y]); }
  const body = lathe(prof, seg), uv = body.attributes.uv, bp = body.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (bp.getY(i) - Y0) / (Y1 - Y0));
  const bodyMesh = new THREE.Mesh(body, hull); bodyMesh.rotation.y = Math.PI; g.add(bodyMesh);

  // windows: two forward panes and one on either side, each in a dark frame
  for (const [a0, a1, y0, y1, k] of [[-0.34, -0.03, 7.75, 8.3, 0.88], [0.03, 0.34, 7.75, 8.3, 0.88], [-0.78, -0.44, 7.75, 8.22, 0.85], [0.44, 0.78, 7.75, 8.22, 0.85]]) {
    const pane = (o) => [[a0 - o, y0 - o], [a1 + o, y0 - o], [(a1 + o) * k, y1 + o], [(a0 - o) * k, y1 + o]];
    parts.dark.push(onHull(pane(0.045), 0.012)); parts.glass.push(onHull(pane(0), 0.022));
  }
  // hatch with a frame, a small window and hand rails
  parts.dark.push(onHull([[-0.36, 3.42], [0.36, 3.42], [0.36, 5.12], [-0.36, 5.12]], 0.012));
  parts.white.push(onHull([[-0.32, 3.48], [0.32, 3.48], [0.32, 5.06], [-0.32, 5.06]], 0.045));
  parts.dark.push(onHull([[-0.13, 4.5], [0.13, 4.5], [0.13, 4.84], [-0.13, 4.84]], 0.052)); parts.glass.push(onHull([[-0.1, 4.54], [0.1, 4.54], [0.1, 4.8], [-0.1, 4.8]], 0.06));
  const at = (a, y, r) => V(Math.sin(a) * r, y, Math.cos(a) * r);
  for (const a of [-0.42, 0.42]) { parts.steel.push(rod(at(a, 3.7, 1.52), at(a, 4.9, 1.52), 0.016)); for (const y of [3.7, 4.9]) parts.steel.push(rod(at(a, y, 1.4), at(a, y, 1.525), 0.016)); }
  parts.steel.push(rod(at(0.2, 4.2, 1.5), at(0.1, 4.2, 1.52), 0.02));
  // ladder
  for (const a of [-1, 1]) parts.steel.push(rod(V(a * 0.2, 0.32, 1.66), V(a * 0.2, 3.42, 1.6), 0.02));
  for (let y = 0.45; y < 3.4; y += 0.29) parts.steel.push(rod(V(-0.2, y, 1.655), V(0.2, y, 1.655), 0.014, 0.014, 8));
  for (const a of [-1, 1]) for (const y of [1.7, 3.2]) parts.steel.push(rod(V(a * 0.2, y, 1.62), V(a * 0.2, y, 1.36), 0.014, 0.014, 8));

  // engine bay: crumpled gold foil under the floor, three bells with cooling channels, plumbing
  parts.dark.push(lathe([[0.001, 1.3], [1.3, 1.3], [1.4, 1.34], [1.44, 1.5], [1.43, 1.62]], seg));
  const foil = new THREE.CylinderGeometry(1.24, 0.98, 0.34, low ? 18 : 44, low ? 1 : 5).translate(0, 1.16, 0), fp = foil.attributes.position, FR = rng(5), jitter = new Map();
  for (let i = 0; i < fp.count; i++) { const key = [0, 1, 2].map((k) => fp.getComponent(i, k).toFixed(3)).join(); if (!jitter.has(key)) jitter.set(key, [0, 1, 2].map(() => (FR() - 0.5) * 0.07)); const j = jitter.get(key); fp.setXYZ(i, fp.getX(i) + j[0], fp.getY(i) + j[1], fp.getZ(i) + j[2]); }
  foil.computeVertexNormals(); parts.gold.push(foil);
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5, ex = Math.sin(a) * 0.58, ez = Math.cos(a) * 0.58, bell = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12; bell.push([0.11 + 0.31 * Math.pow(t, 0.62), 1.02 - 0.62 * t]); }
    parts.bell.push(lathe(bell, low ? 14 : 36).translate(ex, 0, ez));
    for (const k of [3, 6, 9, 12]) parts.steel.push(new THREE.TorusGeometry(bell[k][0] + 0.004, k === 12 ? 0.014 : 0.009, 6, low ? 14 : 36).rotateX(Math.PI / 2).translate(ex, bell[k][1], ez));
    parts.dark.push(new THREE.CylinderGeometry(0.12, 0.15, 0.22, 14).translate(ex, 1.08, ez));
    parts.steel.push(rod(V(ex * 1.4, 1.1, ez * 1.4), V(ex * 0.9, 0.86, ez * 0.9), 0.022), rod(V(ex * 0.3, 1.12, ez * 0.3), V(ex * 0.82, 0.8, ez * 0.82), 0.026));
    flames.push(new THREE.CircleGeometry(0.36, 20).rotateX(Math.PI / 2).translate(ex, 0.5, ez));
  }
  const flame = new THREE.Mesh(mergeGeometries(flames), new THREE.MeshBasicMaterial({ color: 0x120804 })); g.add(flame);

  // four legs: a telescoping main strut, two braces and a wide pad
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, top = at(a, 3.55, 1.46), foot = at(a, 0.17, 2.85), mid = top.clone().lerp(foot, 0.56);
    parts.white.push(rod(top, mid, 0.105, 0.105, 18)); parts.steel.push(rod(mid, foot, 0.062, 0.062, 16));
    parts.dark.push(rod(mid.clone().lerp(top, 0.07), mid.clone().lerp(foot, 0.03), 0.125, 0.125, 18), rod(top.clone().lerp(foot, -0.02), top.clone().lerp(foot, 0.05), 0.13, 0.13, 18));
    const knee = top.clone().lerp(foot, 0.84);
    for (const s of [-1, 1]) { const b = at(a + s * 0.42, 1.62, 1.4); parts.dark.push(rod(b, knee, 0.042, 0.036), new THREE.SphereGeometry(0.075, 12, 8).translate(b.x, b.y, b.z)); }
    parts.dark.push(new THREE.SphereGeometry(0.1, 14, 10).translate(knee.x, knee.y, knee.z));
    parts.steel.push(new THREE.SphereGeometry(0.095, 14, 10).translate(foot.x, foot.y, foot.z));
    parts.steel.push(lathe([[0.001, 0.13], [0.16, 0.125], [0.36, 0.07], [0.44, 0.09], [0.45, 0.06], [0.36, 0.0], [0.001, -0.02]], low ? 14 : 32).translate(foot.x, 0.05, foot.z));
    parts.dark.push(onHull([[a - 0.16, 3.35], [a + 0.16, 3.35], [a + 0.12, 3.85], [a - 0.12, 3.85]], 0.03));
    // hose along the strut
    const n = at(a + 0.075, 0, 1).setY(0).multiplyScalar(0.02); parts.dark.push(rod(top.clone().add(V(Math.cos(a) * 0.13, 0, -Math.sin(a) * 0.13)), mid.clone().add(V(Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12)).add(n), 0.018, 0.018, 8));
  }
  // attitude thrusters in pods of four, antennas, navigation lights
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, y = 7.15, r = hullR(y), c = at(a, y, r + 0.05);
    parts.dark.push(new THREE.BoxGeometry(0.24, 0.3, 0.16).rotateY(a).translate(c.x, c.y, c.z));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const e = V(Math.cos(a) * dx * 0.12, dy * 0.15, -Math.sin(a) * dx * 0.12).add(c).add(at(a, 0, 0.03)), d = V(Math.cos(a) * dx, dy, -Math.sin(a) * dx).add(at(a, 0, 0.35)).normalize();
      parts.steel.push(rod(e, e.clone().addScaledVector(d, 0.12), 0.022, 0.055, 12));
    }
  }
  parts.steel.push(rod(V(0, 10.75, 0), V(0, 11.05, 0), 0.012, 0.004, 8), rod(at(1.1, 8.9, hullR(8.9)), at(1.1, 9.7, hullR(8.9) + 0.22), 0.009, 0.004, 6));
  const dish = lathe([[0.001, 0], [0.12, 0.02], [0.22, 0.075], [0.27, 0.13]], 24).rotateX(1.1).rotateY(-1.1), dc = at(-1.1, 6.6, RAD + 0.25);
  parts.bell.push(dish.translate(dc.x, dc.y, dc.z)); parts.steel.push(rod(at(-1.1, 6.45, RAD), dc, 0.02));

  for (const [k, list] of Object.entries(parts)) {
    const geo = mergeGeometries(list.map((q) => (q.index ? q.toNonIndexed() : q)));
    list.forEach((q) => q.dispose());
    g.add(new THREE.Mesh(geo, mats[k]));
  }
  g.userData.hull = hull;
  g.userData.flight = { turn: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2), middle: [0, 5.6, 0] };      // nose ahead, windows up; turns about its middle
  g.userData.flame = flame;
  return g;
}

// ---- cutting laser (rendered in a separate overlay pass) -----------------------------------------------------------
// box with rounded edges, extruded along z
function slab(w, h, d, r = 0.004) {
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
  s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  return new THREE.ExtrudeGeometry(s, { depth: d - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -d / 2 + 0.002);
}
export function createPistol(low) {
  const g = new THREE.Group(), Std = (o) => new THREE.MeshStandardMaterial(o);
  const N = 256, [hc, h] = canvas(N, N), R = rng(9);
  h.fillStyle = 'rgb(128,0,0)'; h.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) { h.fillStyle = `rgb(${90 + 80 * R()},0,0)`; h.beginPath(); h.arc(R() * N, R() * N, 1 + R() * 1.6, 0, 7); h.fill(); }
  const grain = low ? null : normalMap(hc, 0.02); if (grain) { grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(14, 14); }
  const polymer = Std({ color: 0x1d1f21, roughness: 0.78, metalness: 0, normalMap: grain }), metal = Std({ color: 0x55585c, roughness: 0.42, metalness: 0.85 });
  const shell = Std({ color: 0x8f918f, roughness: 0.6, metalness: 0.15, normalMap: grain }), bright = Std({ color: 0xa8acb0, roughness: 0.25, metalness: 0.95 });
  const mark = Std({ color: 0xb06a1e, roughness: 0.7 }), tipMat = new THREE.MeshBasicMaterial({ color: 0x0c2a24 });
  const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; };
  add(slab(0.05, 0.05, 0.2, 0.01), shell, 0, 0.004, 0.02); add(slab(0.042, 0.024, 0.24, 0.006), polymer, 0, -0.028, 0);
  add(slab(0.022, 0.008, 0.17, 0.002), metal, 0, 0.034, 0.015);
  for (let i = 0; i < 10; i++) add(slab(0.028, 0.006, 0.008, 0.001), metal, 0, 0.041, -0.06 + i * 0.016);
  add(slab(0.03, 0.028, 0.055, 0.006), polymer, 0, 0.06, 0.035); add(new THREE.CircleGeometry(0.01, 20), Std({ color: 0x06090c, roughness: 0.05, metalness: 0.7 }), 0, 0.061, 0.0635);
  // emitter: cooling fins around the tube, lens at the end
  add(new THREE.CylinderGeometry(0.017, 0.017, 0.15, 28), metal, 0, 0.004, -0.15, Math.PI / 2);
  for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(0.0235, 0.0235, 0.0035, 28), metal, 0, 0.004, -0.092 - i * 0.0085, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.0225, 0.0205, 0.03, 28, 1), bright, 0, 0.004, -0.228, Math.PI / 2);
  const tip = add(new THREE.CircleGeometry(0.014, 24), tipMat, 0, 0.004, -0.2435); tip.rotation.y = Math.PI;
  add(slab(0.0515, 0.006, 0.05, 0.001), mark, 0, 0.012, 0.075);
  // grip, trigger, guard, battery
  const s = new THREE.Shape(); s.moveTo(-0.022, 0); s.lineTo(0.026, 0); s.bezierCurveTo(0.024, -0.03, 0.036, -0.06, 0.044, -0.105); s.lineTo(-0.006, -0.11); s.bezierCurveTo(-0.012, -0.075, -0.016, -0.05, -0.022, 0);
  const grip = new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -0.012).rotateY(-Math.PI / 2);
  add(grip, polymer, 0, -0.036, 0.06); add(slab(0.036, 0.016, 0.058, 0.004), metal, 0, -0.15, 0.081, 0.1);
  add(new THREE.TorusGeometry(0.024, 0.0032, 8, 20, Math.PI), polymer, 0, -0.04, 0.012).rotation.set(0, Math.PI / 2, Math.PI);
  add(slab(0.007, 0.024, 0.006, 0.002), metal, 0, -0.05, 0.016, 0.25);
  g.add(createGlove(low));
  g.userData.tip = tip; g.userData.tipMat = tipMat;
  return g;
}

// ---- cargo case ----------------------------------------------------------------------------------------------------
let crate = null;
function crateParts() {
  if (crate) return crate;
  const N = 512, [c, x] = canvas(N, N), [hc, h] = canvas(N, N), R = rng(31);
  x.fillStyle = '#8b8f90'; x.fillRect(0, 0, N, N); h.fillStyle = 'rgb(128,0,0)'; h.fillRect(0, 0, N, N);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '40,42,44' : '230,232,234'},${0.06 * R()})`; x.fillRect(R() * N, R() * N, 20 + 90 * R(), 1); }
  for (let i = 0; i < 3; i++) { const y = 96 + i * 130; for (const [k, v] of [[0, 158], [6, 176], [44, 150]]) { h.fillStyle = `rgb(${v},0,0)`; h.fillRect(44 + k, y + k, N - 88 - 2 * k, 60 - 2 * Math.min(k, 26)); } x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(44, y, N - 88, 60); }
  x.fillStyle = '#d7d5cc'; x.fillRect(300, 326, 150, 88); x.fillStyle = '#23262a'; x.font = '600 22px Helvetica, Arial, sans-serif'; x.fillText('CARGO', 312, 354); x.font = '12px Helvetica, Arial, sans-serif'; x.fillText('UNIT 07 / 0.6 m', 312, 374); for (let i = 0, a = 312; a < 436; i++) { const w = 1 + 3 * R(); x.fillRect(a, 384, w, 20); a += w + 1 + 3 * R(); }
  x.font = '600 30px Helvetica, Arial, sans-serif'; x.fillStyle = 'rgba(30,33,36,0.8)'; x.fillText('\u2191\u2191', 60, 398);
  for (let i = 0; i < 70; i++) { const a = R() * N, y = R() * N, L = 10 + 70 * R(), t = R() * 6; x.strokeStyle = `rgba(${R() < 0.5 ? '210,212,214' : '50,46,40'},${0.35 * R()})`; x.lineWidth = 0.6 + R(); x.beginPath(); x.moveTo(a, y); x.lineTo(a + Math.cos(t) * L, y + Math.sin(t) * L); x.stroke(); }
  const gr = x.createLinearGradient(0, N, 0, N * 0.55); gr.addColorStop(0, 'rgba(84,66,46,0.5)'); gr.addColorStop(1, 'rgba(84,66,46,0)'); x.fillStyle = gr; x.fillRect(0, 0, N, N);
  const sheet = new THREE.MeshStandardMaterial({ map: texture(c, false, true), normalMap: normalMap(hc, 0.05), roughness: 0.5, metalness: 0.55 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x4a4d50, roughness: 0.45, metalness: 0.8 }), S = 0.29, e = [], b = 0.018;
  for (const p of [-S, S]) for (const q of [-S, S]) e.push(new THREE.BoxGeometry(0.6, b * 2, b * 2).translate(0, p, q), new THREE.BoxGeometry(b * 2, 0.6, b * 2).translate(p, 0, q), new THREE.BoxGeometry(b * 2, b * 2, 0.6).translate(p, q, 0));
  for (const p of [-S, S]) for (const q of [-S, S]) for (const r of [-S, S]) e.push(new THREE.SphereGeometry(0.034, 10, 8).translate(p, q, r));
  for (const s of [-1, 1]) { e.push(new THREE.BoxGeometry(0.2, 0.022, 0.022).translate(0, 0.12, s * 0.335)); for (const a of [-0.1, 0.1]) e.push(new THREE.BoxGeometry(0.022, 0.03, 0.06).translate(a, 0.12, s * 0.31)); for (const a of [-0.17, 0.17]) e.push(new THREE.BoxGeometry(0.05, 0.075, 0.016).translate(a, 0.2, s * 0.303)); }
  crate = { box: new THREE.BoxGeometry(0.585, 0.585, 0.585), sheet, edge, frame: mergeGeometries(e) };
  return crate;
}
export function createItem(id) {
  if (id !== 'crate') { const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshLambertMaterial({ color: 0x7799bb })); m.userData.shared = true; return m; }
  const p = crateParts(), m = new THREE.Mesh(p.box, p.sheet), f = new THREE.Mesh(p.frame, p.edge);
  m.add(f); m.userData.shared = f.userData.shared = true;
  return m;
}
