// The boroughs of a city world (boroughs.js) as they lie in the frame one is in, and the same as a small texture, from
// which the ground's shader reads which borough a pixel belongs to, where its streets run and how far the canal is.
import * as THREE from 'three';
import { placeUnder } from './travel.js';
import { hash } from './noise.js';

export function createCityMap(hf) {
  const B = hf.field.boroughs; let frame = null; const seen = new Map(), out = { b: null, edge: 0 };
  // a borough's plaza in the frame, and the direction (c, s) its own x runs in
  function view(b) {
    if (frame !== hf.frame) { frame = hf.frame; seen.clear(); }
    let v = seen.get(b.id); if (v) return v;
    const p = frame.at(b.u), q = frame.at(B.spot(b, 200, 0)), dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
    seen.set(b.id, v = { b, x: p[0], z: p[2], c: dx / l, s: dz / l }); return v;
  }
  return {
    boroughs: B, view,
    put(b, x, z) { const v = view(b); return [v.x + v.c * x - v.s * z, v.z + v.s * x + v.c * z]; },
    into(b, x, z) { const v = view(b), dx = x - v.x, dz = z - v.z; return [v.c * dx + v.s * dz, -v.s * dx + v.c * dz]; },
    // { b, edge }: valid until the next call
    where: (x, z) => B.where(placeUnder(hf.frame, x, z), out),
    near: (x, z, reach) => B.near(placeUnder(hf.frame, x, z), reach),
  };
}


// The texture: N x N texels of TEXEL metres round a middle, each with the numbers of the four plazas nearest to it; below
// that a table with PER texels for each borough:
//   x, z of the plaza (from the middle), c, s | height, half a canal's share, number for dice, where the landmark stands |
//   four texels with the directions of its boulevards, two in each
const N = 96, TEXEL = 480, PER = 6, ROW = N / PER, TALL = N + 40, MOST = ROW * (TALL - N);
export function createPlan(field) {
  const a = new Float32Array(4 * N * TALL), tex = new THREE.DataTexture(a, N, TALL, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  const uniforms = { tPlan: { value: tex }, uPlan: { value: new THREE.Vector3(0, 0, 0) } }, hf = { field, frame: null }, map = createCityMap(hf); let drawn = null;
  return {
    uniforms,
    // for the ground round (x, z) of a frame. Does something only when the frame is another or one has come far
    update(frame, x, z) {
      const u = uniforms.uPlan.value; if (drawn === frame && Math.hypot(u.x - x, u.y - z) < 7000) return;
      const X = x, Z = z, half = N * TEXEL / 2; hf.frame = drawn = frame; u.set(X, Z, 1); a.fill(-1);
      const all = map.near(X, Z, half * 1.42 + 2000).slice(0, MOST), grid = new Map(), G = 3000;
      all.forEach((b, k) => {
        const v = map.view(b), o = 4 * (N * (N + Math.floor(k / ROW)) + PER * (k % ROW)), key = `${Math.floor((v.x - X) / G)},${Math.floor((v.z - Z) / G)}`;
        if (!grid.has(key)) grid.set(key, []); grid.get(key).push([k, v.x - X, v.z - Z]);
        a.set([v.x - X, v.z - Z, v.c, v.s, b.level, 42.5 + 35 * b.wide, hash(b.seed, 3, 5), 0], o); a.fill(0, o + 8, o + 24);
        map.boroughs.links(b).forEach((l, m) => { a[o + 8 + 2 * m] = l.dir[0]; a[o + 9 + 2 * m] = l.dir[1]; });
      });
      const best = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const px = (i + 0.5) * TEXEL - half, pz = (j + 0.5) * TEXEL - half, gi = Math.floor(px / G), gj = Math.floor(pz / G); best.length = 0;
        for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const b of grid.get(`${gi + p},${gj + q}`) ?? []) best.push([(b[1] - px) ** 2 + (b[2] - pz) ** 2, b[0]]);
        best.sort((p, q) => p[0] - q[0]); for (let k = 0; k < 4; k++) a[4 * (j * N + i) + k] = best[k]?.[1] ?? -1;
      }
      tex.needsUpdate = true;
    },
    dispose() { tex.dispose(); },
  };
}

// lies: x, z along the borough's own axes, distance from the foot of the wall, and whether the place is known at all.
// ways: how far the middle of the nearest boulevard is, and how far along it one is
export const PLAN_GLSL = /* glsl */`
uniform sampler2D tPlan; uniform vec3 uPlan;
vec4 planRow(float k, int m) { int i = int(k + 0.5); return texelFetch(tPlan, ivec2((i % ${ROW}) * ${PER} + m, ${N} + i / ${ROW}), 0); }
vec4 cityPlan(vec2 p, out vec4 own, out vec2 ways) {
  p -= uPlan.xy; own = vec4(0.0); ways = vec2(1e4); ivec2 t = ivec2(floor(p / ${TEXEL.toFixed(1)} + ${(N / 2).toFixed(1)}));
  if (uPlan.z < 0.5 || min(t.x, t.y) < 0 || max(t.x, t.y) >= ${N}) return vec4(p, 1e4, 0.0);
  vec4 who = texelFetch(tPlan, t, 0), P[4]; float D[4], best = 1e12; int b = 0;
  for (int k = 0; k < 4; k++) { if (who[k] < 0.0) { D[k] = 1e12; continue; } P[k] = planRow(who[k], 0); vec2 d = p - P[k].xy; D[k] = dot(d, d); if (D[k] < best) { best = D[k]; b = k; } }
  if (best > 1e11) return vec4(p, 1e4, 0.0);
  own = planRow(who[b], 1); float edge = 1e4;
  for (int k = 0; k < 4; k++) if (k != b && D[k] < 1e11) edge = min(edge, (D[k] - best) / (2.0 * distance(P[k].xy, P[b].xy)) - own.y - planRow(who[k], 1).y);
  vec2 d = p - P[b].xy, q = vec2(dot(P[b].zw, d), P[b].z * d.y - P[b].w * d.x);
  for (int m = 2; m < ${PER}; m++) {
    vec4 l = planRow(who[b], m); vec2 al = vec2(dot(l.xy, q), dot(l.zw, q)), ac = abs(vec2(l.x * q.y - l.y * q.x, l.z * q.y - l.w * q.x));
    if (al.x > 0.0 && dot(l.xy, l.xy) > 0.5 && ac.x < ways.x) ways = vec2(ac.x, al.x);
    if (al.y > 0.0 && dot(l.zw, l.zw) > 0.5 && ac.y < ways.x) ways = vec2(ac.y, al.y);
  }
  return vec4(q, edge, 1.0);
}`;
