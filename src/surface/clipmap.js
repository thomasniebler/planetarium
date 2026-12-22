// The ground as it is drawn from the air: square grids inside one another, each half as fine and twice as wide as the
// one within it, all the way to the horizon. The points of a grid never move, so nothing flickers however fast one
// flies; towards its edge, and while it is new, each grid glides over into the shape of the next coarser one, so that
// neither edges nor changes show. The heights come from a worker (ground-worker.js).
import * as THREE from 'three';
import { createPatches, sizeOf } from './patch.js';

// The planet's ground on both sides: field (field.js) here, for walking and landing on, and its twin in the worker.
export function createGround(field, planet) {
  let worker = null, here = null, frame = null, n = 0; const asked = new Map(), todo = [];
  const lava = field.p.kind === 'lava';
  try {
    worker = new Worker(new URL('./ground-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const f = asked.get(data.id); asked.delete(data.id); f?.(data); };
    worker.onerror = (e) => { console.warn('ground worker:', e.message); worker = null; for (const [id, f] of asked) f(null, id); asked.clear(); };
    worker.postMessage({ planet });
  } catch { worker = null; }
  return {
    field, get busy() { return asked.size + todo.length; },
    add(key, grid) { field.add(key, grid); worker?.postMessage({ key, grid: { ...grid, lakes: undefined } }); here?.forget(); },
    setLocal(l, plain) { field.setLocal(l); worker?.postMessage({ local: plain }); here?.forget(); },
    setPads(pads) { field.setPads(pads); worker?.postMessage({ pads }); here?.forget(); },
    // from now on pieces are built for this frame
    use(f, sun) { frame = f; here = null; worker?.postMessage({ frame: f.data, sun }); this.sun = sun; },
    build(k, i, j, m, done) {
      const id = ++n;
      if (worker) { asked.set(id, (d) => done(d)); worker.postMessage({ id, build: [k, i, j, m] }); } else todo.push([k, i, j, m, frame, done]);
      return id;
    },
    // without a worker: one piece per picture
    tick() { const t = todo.shift(); if (!t) return; if (!here || here.frame !== t[4]) { here = createPatches(field, t[4], this.sun); here.frame = t[4]; } t[5](here.build(t[0], t[1], t[2], t[3], lava)); },
    dispose() { worker?.terminate(); worker = null; asked.clear(); todo.length = 0; },
  };
}

function gridIndex(n) {
  const idx = new Uint32Array(6 * (n - 1) * (n - 1));
  for (let b = 0, o = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) { const v = b * n + a; idx.set([v, v + n, v + 1, v + 1, v + n, v + n + 1], o); o += 6; }
  return new THREE.BufferAttribute(idx, 1);
}

export const clipUniforms = () => ({ uClip: { value: new THREE.Vector4() }, uEyeXZ: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uSink: { value: 0 } });

// One set of grids in one frame. material: terrainMaterial(..., { clip: u })
export function createClipmap(ground, frame, material, u, low) {
  const m = low ? 32 : 56, n = 2 * m + 1, group = new THREE.Group(), levels = new Map(), index = gridIndex(n);
  const size = 0.75 * frame.R, floor = -1;                            // the finest: half a metre
  let dead = false, lo = 0, hi = 0;
  u.uMid.value.fromArray(frame.toFrame([0, 0, 0]));
  // A level's own material: the same program and the same uniforms but for its place (three.js sends a material's uniforms
  // only when the material changes, not from mesh to mesh)
  function own() {
    const keep = material.userData; material.userData = {}; const mat = material.clone(); material.userData = keep; mat.defines = { ...material.defines };   // (clone() leaves those out)
    const at = { uClip: { value: new THREE.Vector4() }, uEyeXZ: { value: new THREE.Vector3() } };
    mat.onBeforeCompile = (s, r) => { material.onBeforeCompile(s, r); Object.assign(s.uniforms, at); };
    mat.customProgramCacheKey = () => material.customProgramCacheKey();
    return [mat, at];
  }
  function make(k) {
    const g = new THREE.BufferGeometry(); g.setIndex(index);
    for (const [name, c] of [['position', 3], ['normal', 3], ['coarse', 4], ['more', 3]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(c * n * n), c));
    const [mat, at] = own(), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = !low;
    const l = { k, mesh, ready: false, i: 0, j: 0, asked: null, fade: 0 };
    mesh.onBeforeRender = () => {
      const c = sizeOf(k), f = levels.get(k - 1), inner = f?.mesh.visible;
      at.uClip.value.set(inner ? f.mesh.position.x : 0, inner ? f.mesh.position.z : 0, inner ? (m - 1) * sizeOf(k - 1) : -1, m * c);     // (they overlap by a cell, or single pixels between them would stay open)
      at.uEyeXZ.value.set(u.uEyeXZ.value.x, u.uEyeXZ.value.y, l.fade);
    };
    group.add(mesh); levels.set(k, l); return l;
  }
  function free(l) { l.mesh.removeFromParent(); l.mesh.geometry.setIndex(null); l.mesh.geometry.dispose(); l.mesh.material.dispose(); }
  // When the field changes, all grids change together, or there would be gaps between old and new ones: `fresh` keeps the
  // new ones until every grid has one
  let age = 0, fresh = null;
  function ask(l, i, j) {
    const asked = l.asked = [i, j], born = age;
    ground.build(l.k, i, j, m, (d) => {
      if (l.asked === asked) l.asked = null;
      if (dead || !d || levels.get(l.k) !== l || born !== age) return;
      if (fresh) fresh.set(l, [d, i, j]); else fill(l, d, i, j);
    });
  }
  function fill(l, d, i, j) {
    const a = l.mesh.geometry.attributes;
    for (const [name, from] of [['position', d.place], ['normal', d.normal], ['coarse', d.coarse], ['more', d.more]]) { a[name].array.set(from); a[name].needsUpdate = true; }
    l.i = i; l.j = j; l.ready = true; l.mesh.position.set(i * sizeOf(l.k), 0, j * sizeOf(l.k));
  }
  return {
    group, frame, material, uniforms: u, levels,
    // x, z: where the eye is; alt: its height above the ground; ahead: where it will be shortly (dx, dz)
    update(x, z, alt, dx = 0, dz = 0) {
      const L = Math.max(floor, Math.log2(Math.max(alt, 1) / (low ? 34 : 60)));
      const reach = Math.min(size, 1.25 * Math.sqrt(2 * frame.R * (alt + 3000) + alt * alt) + 2000), top = Math.max(Math.floor(L) + 1, Math.ceil(Math.log2(reach / (0.84 * m))));
      lo = Math.floor(L); hi = top;
      while (sizeOf(hi) * m > 1.1 * frame.R && hi > lo + 1) hi--;
      u.uEyeXZ.value.x = x; u.uEyeXZ.value.y = z;
      for (const [k, l] of levels) if (k < lo || k > hi) { if (k < lo - 1 || k > hi + 1 || k < lo) { free(l); levels.delete(k); } }
      if (fresh?.has(levels.get(hi)) && [...levels.values()].every((l) => l.k > hi || !l.ready || fresh.has(l))) {
        for (const l of levels.values()) if (fresh.has(l)) fill(l, ...fresh.get(l)); else l.ready = false;
        fresh = null;
      }
      let all = true;
      for (let k = hi; k >= lo; k--) {
        const l = levels.get(k) ?? make(k), c = sizeOf(k), lim = 0.09 * m * c;
        const sx = Math.max(-lim, Math.min(lim, dx * 0.5)), sz = Math.max(-lim, Math.min(lim, dz * 0.5));   // (never so far ahead that the edge comes near)
        const i = 2 * Math.round((x + sx) / c / 2), j = 2 * Math.round((z + sz) / c / 2);
        l.fade = k === lo ? Math.min(1, Math.max(0, L - lo)) : 0;
        if (!l.asked && !fresh?.has(l) && (fresh || !l.ready || Math.max(Math.abs(i - l.i), Math.abs(j - l.j)) >= Math.max(2, 0.05 * m))) ask(l, i, j);
        // left behind (its edge would show): the coarser one does until it has caught up
        const near = l.ready && Math.max(Math.abs(x - l.mesh.position.x), Math.abs(z - l.mesh.position.z)) < 0.17 * m * c;
        l.mesh.visible = all && (near || (k === hi && l.ready)); all = l.mesh.visible;
      }
      return all;
    },
    // everything that should be there is
    get ready() { for (let k = lo; k <= hi; k++) if (!levels.get(k)?.mesh.visible) return false; return hi > lo; },
    // rebuild all pieces (the field has changed), keeping the old ones until the new ones are there
    refresh() { age++; fresh = new Map(); for (const l of levels.values()) l.asked = null; },
    dispose() { dead = true; for (const l of levels.values()) free(l); levels.clear(); group.removeFromParent(); material.dispose(); },
  };
}
