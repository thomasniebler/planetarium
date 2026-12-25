#!/usr/bin/env node
// Builds public/earth/people/people.bin: the bodies of the people of the Earth (src/earth/people.js), dressed, in three
// steps of detail, on the seventeen bones that src/earth/bodies.js moves.
//   usage: node tools/earth/people/build-meshes.mjs ASSETS [OUT]     ASSETS: the folder assets/ of the npm package ara3d-data 1.4.0
// The bodies, clothes and hair are MakeHuman's, released into the public domain (CC0). looks.json says who wears what.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const [assets, out = 'public/earth/people/people.bin'] = process.argv.slice(2), C = JSON.parse(fs.readFileSync(new URL('./looks.json', import.meta.url)));
const TYPES = { Uint32Array, Float32Array, Uint8Array, Uint16Array };
function pack(name) {
  const b = zlib.gunzipSync(fs.readFileSync(path.join(assets, name))), n = b.readUInt32LE(4), { meta, arrays } = JSON.parse(b.toString('utf8', 8, 8 + n)), r = { meta };
  for (const a of arrays) { const T = TYPES[a.type], at = b.byteOffset + 8 + n + a.offset; r[a.name] = new T(b.buffer.slice(at, at + a.length * T.BYTES_PER_ELEMENT)); } return r;
}
const base = pack('base.pack'), targets = pack('targets.pack'), V = base.meta.vertexCount, lerp = (a, b, t) => a + (b - a) * t;

// ---- the bare body: the average one, pushed towards age, weight, muscles and a face of its own ------------------------------
function shape(k) {
  const p = Float32Array.from(base.positions), sex = k.male ? 'male' : 'female';
  // each number in these lists is the step from the one before
  const add = (name, w) => {
    const t = targets.meta.targets[name], T = targets; if (!t) throw new Error(`no such target: ${name}`); if (!w) return; const [at, n, s] = t, d = [0, 0, 0], step = [[T.xlo, T.xhi], [T.ylo, T.yhi], [T.zlo, T.zhi]];
    for (let i = at, v = 0; i < at + n; i++) { v += T.idx[i]; for (let c = 0; c < 3; c++) { d[c] = (d[c] + (step[c][0][i] | (step[c][1][i] << 8))) & 65535; p[3 * v + c] += w * s * ((d[c] << 16) >> 16); } }
  };
  const between = (x, names) => (x < 0.5 ? [[names[0], 1 - 2 * x], [names[1], 2 * x]] : [[names[1], 2 - 2 * x], [names[2], 2 * x - 1]]).filter(([, w]) => w > 0);
  for (const [age, wa] of [['young', 1 - k.age], ['old', k.age]]) {
    add(`macrodetails/caucasian-${sex}-${age}`, wa);
    for (const [m, wm] of between(k.muscle, ['minmuscle', 'averagemuscle', 'maxmuscle'])) for (const [g, wg] of between(k.weight, ['minweight', 'averageweight', 'maxweight'])) { add(`macrodetails/universal-${sex}-${age}-${m}-${g}`, wa * wm * wg); add(`macrodetails/proportions/${sex}-${age}-${m}-${g}-idealproportions`, 0.4 * wa * wm * wg); }
  }
  for (const [n, w] of Object.entries(k.face)) add(n, w);
  add('expression/units/caucasian/mouth-corner-puller', 0.25); return p;
}

// ---- the bones: MakeHuman's 163 joined into ours ------------------------------------------------------------------------------
const OURS = ['pelvis', 'belly', 'chest', 'neck', 'head', 'upL', 'foL', 'haL', 'hipL', 'kneeL', 'footL', 'upR', 'foR', 'haR', 'hipR', 'kneeR', 'footR'];
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 0, 8, 9, 2, 11, 12, 0, 14, 15], STARTS = ['', 'spine04', 'spine02', 'neck01', 'head', 'upperarm01', 'lowerarm01', 'wrist', 'upperleg01', 'lowerleg01', 'foot'];
const names = base.meta.bones.map((b) => b.name), ours = names.map((n) => {
  const s = n.endsWith('.R') ? 6 : 0; if (/^(root|spine05|pelvis)/.test(n)) return 0; if (/^spine0[34]/.test(n)) return 1; if (/^(spine|breast|clavicle|shoulder)/.test(n)) return 2; if (/^neck/.test(n)) return 3;
  if (/^upperarm/.test(n)) return 5 + s; if (/^lowerarm/.test(n)) return 6 + s; if (/^(wrist|metacarpal|finger)/.test(n)) return 7 + s; if (/^upperleg/.test(n)) return 8 + s; if (/^lowerleg/.test(n)) return 9 + s; if (/^(foot|toe)/.test(n)) return 10 + s; return 4;
});
const ROLL = 0.16;        // how far the arms are held off the body, as in planFrom() of bodies.js
const ENDS = { upperarm01: 'lowerarm01', lowerarm01: 'wrist', upperleg01: 'lowerleg01', lowerleg01: 'foot' };        // these are in two halves
const joint = (p, name) => { const l = base.meta.joints[name], v = new THREE.Vector3(); for (const i of l) v.add(new THREE.Vector3(p[3 * i], p[3 * i + 1], p[3 * i + 2])); return v.divideScalar(l.length); };

// The stance everything starts from: arms nearly down, feet under the hips, fingers a little bent, as nobody holds them flat
function stance(p) {
  const B = base.meta.bones, M = new Map(), at = (n) => B.find((b) => b.name === n), mat = (n) => M.get(n);
  const about = (c, q) => new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  const turn = (b, head, tail) => {
    const side = b.name.endsWith('.L') ? 1 : -1, dir = tail.clone().sub(head).normalize(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), up = new THREE.Quaternion();
    const aim = (to, k = 1) => { const f = new THREE.Quaternion().setFromUnitVectors(dir, to.normalize()); q.copy(new THREE.Quaternion().slerp(f, k)); };
    // the shoulder goes down with the arm, in three steps; otherwise it would stand up like a pad
    if (/^clavicle/.test(b.name)) q.setFromAxisAngle(Z, -side * 0.12);
    if (/^shoulder01/.test(b.name)) q.setFromAxisAngle(Z, -side * 0.22);
    if (/^upperarm01/.test(b.name)) aim(new THREE.Vector3(side * ROLL, -1, -0.05));
    if (/^lowerarm01/.test(b.name)) aim(new THREE.Vector3(side * ROLL * 0.8, -1, 0.14));
    if (/^wrist/.test(b.name)) aim(new THREE.Vector3(side * ROLL * 0.4, -1, 0.12));
    // feet under the hips, toes forward
    if (/^upperleg01/.test(b.name)) aim(new THREE.Vector3(side * 0.02, dir.y, dir.z));
    if (/^lowerleg01/.test(b.name)) aim(new THREE.Vector3(side * 0.015, dir.y, dir.z));
    if (/^foot/.test(b.name)) { q.setFromRotationMatrix(new THREE.Matrix4().extractRotation(mat(b.parent))).invert(); q.premultiply(up.setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * -0.02)); }
    const f = /^finger(\d)-(\d)/.exec(b.name); if (f && f[1] !== '1') {        // round the row of knuckles, towards the palm, and closer together
      const s = b.name.slice(-2), turned = new THREE.Matrix4().extractRotation(mat(b.parent)), a = joint(p, `finger2-1${s}____head`), c = joint(p, `finger5-1${s}____head`), ax = c.sub(a).applyMatrix4(turned).normalize();
      if (f[2] === '1') { const m = joint(p, `finger3-1${s}____tail`).sub(joint(p, `finger3-1${s}____head`)).applyMatrix4(turned).normalize(); aim(m, 0.65); }
      q.premultiply(up.setFromAxisAngle(ax, side * (0.2 + 0.05 * f[1]) * [0, 0.9, 1, 0.6][f[2]]));
    }
    return q;
  };
  const go = (b) => {
    if (M.has(b.name)) return M.get(b.name); const up = b.parent && b.parent !== 'None' ? go(at(b.parent)) : new THREE.Matrix4(), h = joint(p, b.head).applyMatrix4(up), t = joint(p, ENDS[b.name.slice(0, -2)] ? `${ENDS[b.name.slice(0, -2)]}${b.name.slice(-2)}____head` : b.tail).applyMatrix4(up);
    M.set(b.name, up); const m = about(h, turn(b, h, t)).multiply(up); M.set(b.name, m); return m;
  };
  return B.map(go);
}

// ---- a dressed person ---------------------------------------------------------------------------------------------------------
const PART = { skin: 0, top: 1, low: 2, under: 3, shoe: 4, hair: 5, eye: 6, brow: 7, trim: 8, sock: 10 }, nSkin = C.skins.length, nOut = C.outfits.length;
const box = (name, u, v) => { const { from: f, to: t } = C[name]; return [t[0] + (u - f[0]) / f[2] * t[2], t[1] + (v - f[1]) / f[3] * t[3]]; };
const outfitLayer = (o) => nSkin + C.outfits.indexOf(o.replace('female_double', 'male_double'));

function person(k) {
  const bare = shape(k), bones = stance(bare), parts = [], hide = new Uint8Array(V);
  // where each piece sits on the bare body, before anything is bent
  const fit = (f) => {
    const d = pack(`proxies/${f}.pack`), n = d.meta.vertexCount, pos = new Float32Array(3 * n), w = [], s = d.meta.scale.map(([a, b, l], i) => Math.abs(bare[3 * a + i] - bare[3 * b + i]) / l); for (const v of d.deleteVerts) hide[v] = 1;
    for (let i = 0; i < n; i++) { const m = new Map(); for (let j = 0; j < 3; j++) { const r = d.refs[3 * i + j], q = d.weights[3 * i + j]; for (let c = 0; c < 3; c++) pos[3 * i + c] += bare[3 * r + c] * q; for (let e = base.wOff[r]; e < base.wOff[r + 1]; e++) m.set(base.wBone[e], (m.get(base.wBone[e]) ?? 0) + base.wVal[e] * q); } for (let c = 0; c < 3; c++) pos[3 * i + c] += d.offsets[3 * i + c] * s[c]; w.push(m); }
    const flat = new Float32Array(3 * n); for (let i = 0; i < 3 * n; i++) for (let j = 0; j < 3; j++) flat[i] += base.positions[3 * d.refs[3 * Math.floor(i / 3) + j] + i % 3] * d.weights[3 * Math.floor(i / 3) + j];
    return { pos, flat, w, faces: d.faceVerts, fuv: d.faceUVs, uvs: d.uvs };
  };
  const bodyW = []; for (let v = 0; v < V; v++) { const m = new Map(); for (let e = base.wOff[v]; e < base.wOff[v + 1]; e++) m.set(base.wBone[e], base.wVal[e]); bodyW.push(m); }
  const cloth = fit(`outfit_${k.outfit}`), shoes = fit(`shoes_${k.shoes}`), hair = fit(`hair_${k.hair}`), eyes = fit('eyes_low-poly'), brows = fit(k.male ? 'eyebrows_eyebrow001' : 'eyebrows_eyebrow006'), lashes = fit('eyelashes_eyelashes01');
  // pieces of a mesh that hang together in the picture, and how high they sit on the average body
  const pieces = (g) => { const p = Int32Array.from({ length: g.uvs.length / 2 }, (_, i) => i), f = (a) => { while (p[a] !== a) a = p[a] = p[p[a]]; return a; }; for (let q = 0; q < g.fuv.length; q += 4) for (let c = 1; c < 4; c++) p[f(g.fuv[q + c])] = f(g.fuv[q]);
    const S = new Map(); for (let q = 0; q < g.faces.length; q++) { const r = f(g.fuv[q]), s = S.get(r) ?? S.set(r, { hi: -1e9, lo: 1e9, u: 0, v: 0, n: 0 }).get(r), y = g.flat[3 * g.faces[q] + 1]; s.hi = Math.max(s.hi, y); s.lo = Math.min(s.lo, y); s.u += g.uvs[2 * g.fuv[q]]; s.v += 1 - g.uvs[2 * g.fuv[q] + 1]; s.n++; } return (q) => { const s = S.get(f(g.fuv[q])); return { ...s, u: s.u / s.n, v: s.v / s.n }; }; };
  const put = (name, g, budget, layer, part, uv, keep = () => true) => parts.push({ name, ...g, budget, layer, part, uv, keep });

  const island = pieces({ ...base, flat: base.positions, faces: base.faceVerts, fuv: base.faceUVs }), body = { pos: bare, w: bodyW, faces: base.faceVerts, fuv: base.faceUVs, uvs: base.uvs };
  const seen = (q) => !(hide[body.faces[q]] && hide[body.faces[q + 1]] && hide[body.faces[q + 2]] && hide[body.faces[q + 3]]), where = (q) => { const s = island(q); return s.hi > 8 ? 'head' : s.v > 0.8 ? (s.u > 0.36 && s.u < 0.76 ? 'hands' : null) : s.v > 0.36 && s.u < 0.16 ? null : 'body'; };
  put('head', body, [3000, 900, 220], k.skin, 0, (u, v) => box('head', u, v), (q) => where(q) === 'head' && seen(q));
  put('hands', body, [1500, 340, 50], k.skin, 0, (u, v) => box('hands', u, v), (q) => where(q) === 'hands');
  put('skin', body, [1300, 340, 70], k.skin, 0, (u, v) => box('body', u, v), (q) => where(q) === 'body' && seen(q));
  const piece = pieces(cloth), suit = k.outfit.startsWith('toigo') && k.outfit.endsWith('suit'), dress = k.outfit.includes('dress');
  put('cloth', cloth, [5200, 1300, 420], outfitLayer(k.outfit), (q) => {
    const s = piece(q); if (suit) return s.u > 0.8 && s.v < 0.25 ? PART.trim : s.u > 0.48 && s.u < 0.56 && s.v > 0.18 && s.v < 0.31 ? PART.trim : s.u > 0.43 && s.v < 0.31 ? PART.under : s.hi < 2 ? PART.low : PART.top;
    if (k.outfit === 'male_casualsuit05' && ((s.u > 0.57 && s.u < 0.7 && s.v < 0.3) || (s.u > 0.84 && s.v > 0.25 && s.v < 0.56) || (s.v > 0.56 && s.v < 0.63 && s.u > 0.6 && s.u < 0.8) || (s.v > 0.18 && s.v < 0.22 && s.u < 0.21))) return PART.under;
    return !dress && s.hi < 2 ? PART.low : PART.top; }, (u, v) => [u, v]);
  const sole = pieces(shoes), sock = (q) => { const c = sole(q); return k.shoes === 'shoes02' ? c.u > 0.75 && c.v > 0.8 : c.u > 0.82 && c.v < 0.28; };      // socks: only where one sees them
  const sh = C.shoes.indexOf(k.shoes); put('shoes', shoes, [1300, 320, 80], nSkin + nOut + 2, (q) => (sock(q) && !/shorts/.test(k.id) ? PART.sock : PART.shoe), (u, v) => [(u + sh % 2) / 2, (v + (sh >> 1)) / 2], (q) => !sock(q) || /shorts|skirt|dress/.test(k.id));
  const ha = C.hair.indexOf(k.hair); put('hair', hair, [3200, 1000, 260], nSkin + nOut + (ha >> 2), 5, (u, v) => [(u + ha % 2) / 2, (v + ((ha >> 1) & 1)) / 2]);
  const ex = nSkin + nOut + 2; put('eyes', eyes, [172, 60, 0], ex, 6, (u, v) => [0.5 + u / 8, 0.5 + v / 8]); put('brows', brows, [400, 160, 0], ex, 7, (u, v) => (k.male ? [0.75 + u / 4, 0.5 + v / 4] : [0.5 + u / 4, 0.75 + v / 4])); put('lashes', lashes, [600, 0, 0], ex, 7, (u, v) => [0.75 + u / 4, 0.75 + v / 4]);

  // into the stance, to metres, soles on the ground, hips above the middle
  const q = new THREE.Vector3(), t = new THREE.Vector3(), bend = (pos, w) => { const r = new Float32Array(pos.length); w.forEach((m, i) => { t.set(0, 0, 0); let sum = 0; for (const [b, x] of m) { q.set(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]).applyMatrix4(bones[b]); t.addScaledVector(q, x); sum += x; } t.divideScalar(sum || 1); r[3 * i] = t.x; r[3 * i + 1] = t.y; r[3 * i + 2] = t.z; }); return r; };
  const posed = new Map(); for (const g of parts) { if (!posed.has(g.pos)) posed.set(g.pos, bend(g.pos, g.w)); g.pos = posed.get(g.pos); }
  let top = -1e9, ground = 1e9; for (const g of parts) if (g.name === 'head') for (let i = 1; i < g.pos.length; i += 3) top = Math.max(top, g.pos[i]); for (const g of parts) if (g.name === 'shoes') for (let i = 1; i < g.pos.length; i += 3) ground = Math.min(ground, g.pos[i]);
  const at = (n) => joint(bare, `${n}____head`).applyMatrix4(bones[names.indexOf(n)]), rig = OURS.map((_, i) => (i ? at(i < 5 ? STARTS[i] : `${STARTS[i > 10 ? i - 6 : i]}.${i > 10 ? 'R' : 'L'}`) : null)); rig[0] = rig[8].clone().add(rig[14]).divideScalar(2); rig[0].y += 0.3;
  const s = k.height / (top - ground), z0 = rig[0].z, metres = (a) => { for (let i = 0; i < a.length; i += 3) { a[i] *= s; a[i + 1] = (a[i + 1] - ground) * s; a[i + 2] = (a[i + 2] - z0) * s; } }; for (const a of posed.values()) metres(a); const R = rig.map((v) => { const a = v.toArray(); metres(a); return a.map((x) => +x.toFixed(4)); });

  const lods = [0, 1, 2].map((l) => mesh(parts, l, R)); shade(lods); return { rig: R, lods };
}

// one mesh out of all parts, with no more triangles than allowed
function mesh(parts, lod, rig) {
  const o = { position: [], normal: [], uv: [], bone: [], weight: [], look: [], index: [] };
  for (const g of parts) {
    const budget = g.budget[lod]; if (!budget) continue; const N = new Float32Array(g.pos.length), P = g.pos, a = new THREE.Vector3(), b = new THREE.Vector3(), tri = [];
    for (let q = 0; q < g.faces.length; q += 4) {
      const f = [0, 1, 2, 3].map((c) => g.faces[q + c]), n = a.set(P[3 * f[2]] - P[3 * f[0]], P[3 * f[2] + 1] - P[3 * f[0] + 1], P[3 * f[2] + 2] - P[3 * f[0] + 2]).cross(b.set(P[3 * f[3]] - P[3 * f[1]], P[3 * f[3] + 1] - P[3 * f[1] + 1], P[3 * f[3] + 2] - P[3 * f[1] + 2]));
      for (const v of new Set(f)) { N[3 * v] += n.x; N[3 * v + 1] += n.y; N[3 * v + 2] += n.z; } if (!g.keep(q)) continue; const p = typeof g.part === 'function' ? g.part(q) : g.part;
      for (const c of [0, 1, 2, 0, 2, 3]) tri.push([g.faces[q + c], g.fuv[q + c], p]); if (f[2] === f[3]) tri.length -= 3; 
    }
    const ids = new Map(), idx = [], v = []; for (const [i, u, p] of tri) { const key = `${i},${u}`; if (!ids.has(key)) { ids.set(key, v.length); v.push([i, u, p]); } idx.push(ids.get(key)); }
    const pos = new Float32Array(v.length * 3), at = new Float32Array(v.length * 5);
    v.forEach(([i, u], j) => { pos.set(P.subarray(3 * i, 3 * i + 3), 3 * j); a.fromArray(N, 3 * i).normalize(); if (g.name === 'hair') a.lerp(b.fromArray(P, 3 * i).sub(new THREE.Vector3(rig[4][0], rig[4][1] + 0.09, rig[4][2] + 0.01)).normalize(), 0.65).normalize(); at.set([a.x, a.y, a.z, ...g.uv(g.uvs[2 * u], 1 - g.uvs[2 * u + 1])], 5 * j); });
    let index = Uint32Array.from(idx); if (index.length > 3 * budget) [index] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, at, 5, [0.3, 0.3, 0.3, 0.6, 0.6], null, 3 * budget, 1, [[], ['Prune'], ['Prune', 'Permissive']][lod]);
    if (lod === 2 && g.name === 'hair' && index.length > 9 * budget) [index] = MeshoptSimplifier.simplifySloppy(index, pos, 3, null, 3 * budget, 1);
    const used = new Map(), start = o.position.length / 3;
    for (const i of index) {
      if (!used.has(i)) {
        used.set(i, start + used.size); const [j, , p] = v[i], w = new Map(); for (const [bn, x] of g.w[j]) w.set(ours[bn], (w.get(ours[bn]) ?? 0) + x); const four = [...w].filter(([, x]) => x > 0.004).sort((x, y) => y[1] - x[1]).slice(0, 4); while (four.length < 4) four.push([0, 0]); const sum = four.reduce((x, y) => x + y[1], 0), by = four.map(([, x]) => Math.round(x / sum * 255)); by[0] += 255 - by.reduce((x, y) => x + y, 0);
        o.position.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); o.normal.push(at[5 * i], at[5 * i + 1], at[5 * i + 2]); o.uv.push(at[5 * i + 3], at[5 * i + 4]); o.bone.push(...four.map(([x]) => x)); o.weight.push(...by); o.look.push(p, g.layer, 255, 0);
      }
      o.index.push(used.get(i));
    }
  }
  return o;
}

// How much sky each spot sees past the rest of the body: rays through a grid of 14 mm cells
function shade(lods) {
  const cell = 0.014, key = (x, y, z) => (Math.floor(x / cell) + 128) + 256 * ((Math.floor(y / cell) + 8) + 256 * (Math.floor(z / cell) + 128)), full = new Set(), { position: P, index: I, look } = lods[0];
  for (let t = 0; t < I.length; t += 3) { if (look[4 * I[t]] === PART.brow) continue; const c = [0, 1, 2].map((j) => P.slice(3 * I[t + j], 3 * I[t + j] + 3)), n = Math.ceil(Math.max(...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(...c[a].map((x, i) => x - c[b][i])))) / cell * 1.5) + 1; for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n; full.add(key(...[0, 1, 2].map((q) => c[0][q] * (1 - u - v) + c[1][q] * u + c[2][q] * v))); } }
  const rays = Array.from({ length: 64 }, (_, i) => { const y = 1 - (2 * i + 1) / 64, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  for (const m of lods) for (let v = 0; v < m.position.length / 3; v++) {
    const p = m.position.slice(3 * v, 3 * v + 3), n = m.normal.slice(3 * v, 3 * v + 3); let open = 0, all = 0;
    for (const d of rays) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c < 0.15) continue; const w = c * (0.6 + 0.4 * d[1]); all += w; let hit = 0; for (let s = 0.034; s < 0.3; s += cell) if (full.has(key(p[0] + n[0] * 0.012 + d[0] * s, p[1] + n[1] * 0.012 + d[1] * s, p[2] + n[2] * 0.012 + d[2] * s))) { hit = 1 - s / 0.36; break; } open += w * (1 - hit); }
    m.look[4 * v + 2] = Math.round(255 * open / all);
  }
}

// ---- the file: a line of JSON, then the arrays ----------------------------------------------------------------------------------
await MeshoptSimplifier.ready; const chunks = [], arrays = (list) => list.map((a) => { const at = chunks.reduce((s, c) => s + c.length, 0), b = Buffer.from(a.buffer), pad = (4 - b.length % 4) % 4; chunks.push(b, Buffer.alloc(pad)); return [at, a.length]; });
const only = process.env.ONLY?.split(','), head = { about: 'People of the Earth, see tools/earth/people. Bodies and clothes: MakeHuman, CC0', bones: OURS, parent: PARENT, layers: nSkin + nOut + 3, looks: [] };
for (const k of C.looks) {
  if (only && !only.includes(k.id)) continue; const p = person(k), S = 2.1; if (p.lods[0].position.some((x) => Math.abs(x) >= S || !Number.isFinite(x))) throw new Error(`${k.id}: out of the box`);
  head.looks.push({ id: k.id, male: k.male, grey: k.grey ?? 0, skins: k.skins, suit: +k.outfit.endsWith('suit') && +k.outfit.startsWith('toigo'), dress: +k.outfit.includes('dress'), height: k.height, rig: p.rig, scale: S,
    lods: p.lods.map((m) => arrays([Int16Array.from(m.position, (x) => Math.round(x / S * 32767)), Int8Array.from(m.normal.flatMap((x, i) => (i % 3 === 2 ? [x, 0] : [x])), (x) => Math.round(x * 127)), Uint16Array.from(m.uv, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535)), Uint8Array.from(m.bone), Uint8Array.from(m.weight), Uint8Array.from(m.look), Uint16Array.from(m.index)])) });
  console.log(k.id.padEnd(10), p.lods.map((m) => `${m.index.length / 3} triangles, ${m.position.length / 3} corners`).join(' | '), 'hip', p.rig[8].slice(0, 2).join(' '), 'knee', p.rig[9][0], 'ankle', p.rig[10].join(' '));
}
const j = Buffer.from(JSON.stringify(head)), all = Buffer.concat([Buffer.from(Uint32Array.of(j.length + (4 - j.length % 4) % 4).buffer), j, Buffer.alloc((4 - j.length % 4) % 4, 32), ...chunks]);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, zlib.deflateSync(all, { level: 9 })); console.log(`${out}: ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);
