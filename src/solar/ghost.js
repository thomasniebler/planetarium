// The neighbouring Solar system, faintly drawn over this one while the lateral drive is on: orbits, and a ring where each
// body would be. Only lines and names; no second set of globes. Half way there it is half way moved, which is a picture,
// not physics: nothing lies between two neighbours.
// The same rings also stand for the other one of two realities (realities.js): then with a trail of the last days.
import * as THREE from 'three';
import { BODIES, G0 } from '../bodies.js';
import { orbitOf } from '../physics.js';
import { TRACKED, placeOn } from './realities.js';

const SEG = 128, COLOR = 0xc79bff, TRAIL = 60; // days
const JUPITER = BODIES.findIndex((b) => b.name === 'Jupiter');
const shown = BODIES.map((b, i) => i).filter((i) => i > 0 && !BODIES[i].guest && (!BODIES[i].parent || BODIES[i].parent === 'Jupiter'));

// points of the orbit of body i (AU, from the Sun, physics axes), the first one being the body itself; null if unbound
export function orbitPoints(state, i, seg = SEG) {
  const { pos, vel } = state, j = state.parent[i], d = (a, o, k) => a[3 * i + k] - a[3 * o + k];
  const mass = (q) => (state.alive[q] ? state.baseMass[q] * state.massMult[q] : 0);
  const el = orbitOf([0, 1, 2].map((k) => d(pos, j, k)), [0, 1, 2].map((k) => d(vel, j, k)), G0 * state.gMult * (mass(i) + mass(j)));
  if (!el.bound) return null;
  const { a, e, P, Q, r } = el, b = a * Math.sqrt(1 - e * e), out = new Float64Array(3 * (seg + 1));
  const E0 = Math.atan2((r[0] * Q[0] + r[1] * Q[1] + r[2] * Q[2]) / b, (r[0] * P[0] + r[1] * P[1] + r[2] * P[2]) / a + e);
  for (let s = 0; s <= seg; s++) {
    const E = E0 + (2 * Math.PI * s) / seg, x = a * (Math.cos(E) - e), y = b * Math.sin(E);
    for (let k = 0; k < 3; k++) out[3 * s + k] = pos[3 * j + k] - pos[k] + x * P[k] + y * Q[k];
  }
  return out;
}

export function createGhost({ scene, labelRoot, U }) {
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const lineMat = new THREE.LineBasicMaterial({ color: COLOR, transparent: true, opacity: 0, depthWrite: false });
  const items = shown.map((i) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * (SEG + 1)), 3));
    const line = new THREE.Line(g, lineMat); line.frustumCulled = false; group.add(line);
    const label = document.createElement('div'); label.className = 'ghost'; label.textContent = `${BODIES[i].name} there`; label.style.display = 'none'; labelRoot.append(label);
    return { i, line, label, at: null, a: null, b: null };
  });
  const v = new THREE.Vector3();
  let alpha = 0, pair = null;
  function draw() {
    lineMat.opacity = 0.15 + 0.6 * alpha;
    for (const it of items) {
      it.line.visible = !!(it.a && it.b);
      it.at = it.p && it.p.map((x, k) => (it.q ? x + (it.q[k] - x) * alpha : x)); // gone over there: the name stays with the one here
      if (!it.line.visible) continue;
      const arr = it.line.geometry.attributes.position.array;
      for (let s = 0; s <= SEG; s++) {
        const m = (k) => (it.a[3 * s + k] + (it.b[3 * s + k] - it.a[3 * s + k]) * alpha) * U;
        arr[3 * s] = m(0); arr[3 * s + 1] = m(2); arr[3 * s + 2] = -m(1);
      }
      it.line.geometry.attributes.position.needsUpdate = true;
    }
  }
  const span = (it, n) => it.line.geometry.setDrawRange(0, n);
  const hide = () => { group.visible = false; pair = null; items.forEach((it) => { it.label.style.display = 'none'; }); };
  return {
    // home, there: states from parallel.js; a: how far the cursor is on its way (0 to 1)
    show(home, there, a) {
      if (!there) { hide(); return; }
      if (pair !== there) {
        pair = there;
        for (const it of items) {
          const place = (s) => (s.alive[it.i] ? [0, 1, 2].map((k) => s.pos[3 * it.i + k] - s.pos[k]) : null);
          span(it, SEG + 1); it.p = place(home); it.q = place(there);
          it.label.textContent = it.q ? `${BODIES[it.i].name} there` : 'gone there'; it.label.classList.toggle('gone', !it.q);
          it.a = it.p && orbitPoints(home, it.i); it.b = it.q && orbitPoints(there, it.i);
        }
      } else if (a === alpha && group.visible) return;
      alpha = a; group.visible = true; draw();
    },
    // the other reality on that day, its distance from this one drawn `gain` times as long
    track(tracks, day, gain) {
      pair = null; alpha = 1; group.visible = true; lineMat.opacity = 0.75;
      for (const it of items) {
        const b = TRACKED.indexOf(BODIES[it.i].name); it.line.visible = false; it.at = it.p = it.q = null; if (b < 0) continue;
        it.at = it.q = placeOn(tracks, 'there', b, day, gain); if (!it.at) continue;
        const arr = it.line.geometry.attributes.position.array, from = Math.max(0, day - TRAIL); let n = 0;
        for (let d = from; d <= day; d++, n++) { const p = placeOn(tracks, 'there', b, d, gain); arr[3 * n] = p[0] * U; arr[3 * n + 1] = p[2] * U; arr[3 * n + 2] = -p[1] * U; }
        it.line.geometry.attributes.position.needsUpdate = true; span(it, n); it.line.visible = n > 1;
        it.label.textContent = `${BODIES[it.i].name} there`; it.label.classList.remove('gone');
      }
    },
    hide,
    // each frame. sun: where the Sun is drawn; here(i): where body i is drawn
    update(sun, camera, here) {
      if (!group.visible) return;
      group.position.copy(sun);
      const w = innerWidth, h = innerHeight, away = camera.position.distanceTo(here(JUPITER)) > 0.3 * U;
      for (const it of items) {
        let ok = !!it.at && alpha > 0.05 && !(away && BODIES[it.i].parent);
        if (ok) {
          v.set(it.at[0], it.at[2], -it.at[1]).multiplyScalar(U).add(sun).project(camera);
          const x = (v.x * 0.5 + 0.5) * w, y = (0.5 - v.y * 0.5) * h; ok = v.z < 1 && x > 0 && x < w && y > 0 && y < h;
          v.copy(here(it.i)).project(camera);
          ok &&= !it.q || Math.hypot((v.x * 0.5 + 0.5) * w - x, (0.5 - v.y * 0.5) * h - y) > 14; // on top of each other: one name is enough
          if (ok) it.label.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        }
        it.label.style.display = ok ? '' : 'none';
      }
    },
  };
}
