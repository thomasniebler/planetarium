// The gates of a course (course.js) in the scene of the ground, and the race one flies through them. Belongs to low flight:
// lowflight.js hands on where the ship is, descent.js what lies below.
import * as THREE from 'three';
import { createTrack, createRace, RING } from './course.js';
import { AFTER } from '../surface/waves.js';

const SEEN = 3;                      // gates ahead that are already there
const NEXT = new THREE.Color(0.25, 1.5, 1.9), LATER = new THREE.Color(0.10, 0.35, 0.55), GOOD = new THREE.Color(0.3, 2.2, 0.5), BAD = new THREE.Color(2.2, 0.25, 0.12), LAST = new THREE.Color(2.2, 1.35, 0.25);

// host: scene, low; tell(event): what happened, also { what: 'flash' }
export function createCourse({ scene, low, tell }) {
  let run = null; const m = new THREE.Matrix4(), f = new THREE.Vector3(), u = new THREE.Vector3(), r = new THREE.Vector3(), O = new THREE.Vector3();
  const torus = new THREE.TorusGeometry(RING, 0.55, low ? 6 : 12, low ? 40 : 90), thin = new THREE.TorusGeometry(RING - 2.2, 0.12, 6, low ? 40 : 90), studs = new THREE.BoxGeometry(1.5, 4.2, 2.6);
  function build() {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: LATER.clone() }), dark = low ? new THREE.MeshLambertMaterial({ color: 0x20262c }) : new THREE.MeshStandardMaterial({ color: 0x20262c, metalness: 0.8, roughness: 0.35 });
    g.add(new THREE.Mesh(torus, mat), new THREE.Mesh(thin, mat)); for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(studs, dark), a = (i + 0.5) * Math.PI / 4; s.position.set(Math.cos(a) * RING, Math.sin(a) * RING, 0); s.rotation.z = a - Math.PI / 2; g.add(s); }
    const veil = new THREE.Mesh(new THREE.CircleGeometry(RING, 48), new THREE.MeshBasicMaterial({ color: 0x40c8ff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); veil.layers.set(AFTER); veil.renderOrder = 4; g.add(veil);
    g.traverse((o) => { o.frustumCulled = false; }); return { group: g, mat, veil };
  }
  function more() { while (run.gates.length < run.course.gates && run.gates.length < run.race.state.gate + SEEN) { const at = run.track.next(); if (!at) break; const g = { ...at, ...build(), age: 0, done: null }; run.gates.push(g); scene.add(g.group); } }
  const api = {
    get on() { return !!run; }, get course() { return run?.course ?? null; },
    get state() { if (!run) return null; const s = run.race.state, g = run.gates[s.gate]; return { id: run.course.id, name: run.course.name, gate: s.gate, total: s.total, timeS: run.race.time, missed: s.missed, done: s.done, aheadM: g ? Math.round(run.far) : null, left: g ? run.left : null, rise: g ? run.rise : null }; },
    // from: { U, F }, probe, base: as for createTrack
    begin(course, { from, R, probe, base }) { api.end(); run = { course, race: createRace({ total: course.gates }), track: createTrack({ from, R, probe, base, course }), gates: [], far: 0, left: 0, rise: 0, over: 0 }; more(); },
    // P: the ship, metres round the centre; F, U: ahead and up
    fly(P, F, U, dt) {
      if (!run) return; const s = run.race.state, g = run.gates[s.gate];
      if (g) { const d = g.P.map((v, k) => v - P[k]); run.far = Math.hypot(...d); const side = [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]], x = d[0] * side[0] + d[1] * side[1] + d[2] * side[2], y = d[0] * F[0] + d[1] * F[1] + d[2] * F[2]; run.left = -Math.atan2(x, y); run.rise = Math.atan2(d[0] * U[0] + d[1] * U[1] + d[2] * U[2], Math.hypot(x, y)); }
      const e = run.race.update(P, g, dt); if (e) { g.done = e.hit ? 'good' : 'bad'; g.age = 0; if (run.course.box === e.gate + 1) tell({ what: 'flash', course: run.course }); tell({ ...e, course: run.course }); if (!s.done) more(); }
      if (s.done && (run.over += dt) > 4) api.end();
    },
    // frame: the ground's axes (frame.js), turn: the layer's axes in the scene
    draw(frame, turn, t, dt) {
      if (!run) return; const p = [];
      for (const [i, g] of run.gates.entries()) {
        frame.toFrame(g.P, p); f.fromArray(g.F).applyQuaternion(turn); u.fromArray(g.U).applyQuaternion(turn); r.crossVectors(f, u); m.makeBasis(r, u, f.clone().negate()); g.group.position.fromArray(p); g.group.quaternion.setFromRotationMatrix(m);
        g.age += dt; const next = i === run.race.state.gate, beat = 0.8 + 0.2 * Math.sin(t * 6);
        if (g.done) { g.mat.color.copy(g.done === 'good' ? GOOD : BAD).multiplyScalar(Math.max(0, 1 - g.age / 1.6)); g.group.scale.setScalar(1 + (g.done === 'good' ? 0.5 * g.age : 0)); g.veil.visible = false; if (g.age > 1.6) g.group.visible = false; }
        else { g.mat.color.copy(next ? (i === run.course.gates - 1 ? LAST : NEXT) : LATER).multiplyScalar(next ? beat : 1); g.veil.visible = next; g.group.scale.setScalar(Math.min(1, 0.2 + 1.6 * g.age)); }
      }
    },
    end() { if (!run) return; for (const g of run.gates) { scene.remove(g.group); g.mat.dispose(); g.veil.material.dispose(); } run = null; },
  };
  return api;
}
