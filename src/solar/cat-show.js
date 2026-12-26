// The cat among the planets: where she sits, what the camera looks at, and the planet under her paw. What she does and when:
// cat.js; what she looks like: cat-model.js (loaded, like her files, when somebody first lets her in).
import * as THREE from 'three';
import { BODIES, G0 } from '../bodies.js';
import { KM_S } from './cue.js';
import { createCatPlay, fallDays, KEEPS, ORDER, pawSpeed } from './cat.js';

const SIDE = 0.62, HIGH_SUN = 0.52, YOU = [-0.36, 0.17], MIDDLE = [0, 0.43, 0.10], WATCH = 9;   // the Sun and the camera as she sees them (radians, 0 = straight ahead); seconds a fall takes
const the = (n) => (n === 'Earth' ? 'the Earth' : n), cap = (s) => s[0].toUpperCase() + s.slice(1);

// host: what system.js lends: params, shared, radiusOf(i) (scene units), focusOn(i, distance, direction or null), shove(i, v), refresh(), prepare(), possible(), playing(), pxPerRad(), tell(what, more)
export function createCatShow({ scene, camera, renderer, sim, bodies, U, LOG_V, LOG_F, LOW, HIGH, host }) {
  let model = null, lib = null, loading = null, wanted = null, i = -1, size = 1, taken = 0, days = 0, mine = -1, left = 0;
  const at = [0, 0, 0], moons = [], fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), here = new THREE.Vector3(), m4 = new THREE.Matrix4(), P = {}, off = new THREE.Vector3(), v = new THREE.Vector3(), head = new THREE.Vector3(), aim = new THREE.Vector3();
  const unit = () => size / U;                       // one cat in AU
  const fromSun = (k) => Math.hypot(...[0, 1, 2].map((c) => sim.pos[3 * k + c] - sim.pos[c]));
  const fits = (k) => k > 0 && !!sim.alive[k] && !sim.isMoon[k] && !BODIES[k].guest && sim.mass[0] > 0.01 && fromSun(k) > 0.15 && fromSun(k) < 110;
  const list = () => bodies.map((b) => b.i).filter(fits).map((k) => BODIES[k].name);
  const next = () => ORDER.find((n) => fits(sim.index.get(n))) ?? null;
  const inCat = (x, y, z, out) => out.copy(here).addScaledVector(right, x * size).addScaledVector(up, y * size).addScaledVector(fwd, z * size);

  const play = createCatPlay({
    next, act: (act) => host.tell(act, { body: play.state.name }),
    moved: (name) => sit(sim.index.get(name)),
    done() { stop('done'); },
    release(quick) {
      const f = [fwd.x, -fwd.z, fwd.y], r = fromSun(i), circ = Math.sqrt(G0 * sim.gMult * sim.mass[0] / r), kept = KEEPS * circ, was = Math.hypot(...[0, 1, 2].map((k) => sim.vel[3 * i + k] - sim.vel[k]));
      taken = (was - kept) / KM_S; left = kept / KM_S; days = fallDays(r, G0 * sim.gMult * sim.mass[0]);
      host.shove(i, f.map((x) => x * kept));
      // the clock runs so fast that the planet leaves the paw at the speed the paw has
      pace(pawSpeed(quick) * unit() / kept);
    },
  });
  const S = play.state, holds = () => S.on && ['eyes', 'sit', 'reach', 'tap', 'stare', 'push'].includes(S.act);
  function pace(perSecond) { host.params.speedExp = Math.min(3.3, Math.max(-2, Math.log10(perSecond))); host.params.reverse = false; host.refresh(); }

  // she sits down at planet k: behind it, seen from the Sun, a little to one side. She does not go round with it. She sits.
  function sit(k) {
    i = k; size = host.radiusOf(k) / lib.PLANET_R; taken = 0; for (let c = 0; c < 3; c++) at[c] = sim.pos[3 * k + c];
    moons.length = 0; for (let m = 0; m < sim.n; m++) if (sim.alive[m] && sim.isMoon[m] && sim.parent[m] === k) moons.push([m, [0, 1, 2].map((c) => sim.pos[3 * m + c] - at[c])]);
    fwd.set(sim.pos[0] - at[0], 0, -(sim.pos[1] - at[1])).normalize().applyAxisAngle(up, -SIDE); right.crossVectors(up, fwd).normalize();
    model.light.uSunL.value.set(Math.sin(SIDE), HIGH_SUN, Math.cos(SIDE)).normalize();
    look();
  }
  function look() {
    const a = YOU[0], e = YOU[1], dir = new THREE.Vector3().addScaledVector(right, Math.sin(a) * Math.cos(e)).addScaledVector(up, Math.sin(e)).addScaledVector(fwd, Math.cos(a) * Math.cos(e));
    mine = i; const half = Math.tan((camera.fov * Math.PI) / 360); host.focusOn(i, size * Math.max(0.64 / half, 0.50 / (half * camera.aspect)), dir);
  }
  function watch() { mine = 0; const r = fromSun(i); host.focusOn(0, 1.3 * r * U / (Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect)), v.copy(fwd).multiplyScalar(0.55).addScaledVector(right, -0.3).addScaledVector(up, 0.85).normalize().clone()); }

  async function start(name = null) {
    if (S.on) { if (name) play.offer(name); return true; }
    wanted = name ?? true; host.tell('called', {});
    try { loading ??= Promise.all([import('./cat-model.js').then(async (m) => { const c = await m.loadCat({ renderer, LOW, HIGH, LOG_V, LOG_F }); return [m, c]; })]).then(([x]) => x); const [m, c] = await loading; if (!model) { lib = m; model = c; scene.add(c.group); } }
    catch (e) { loading = null; const w = wanted; wanted = null; if (w) host.tell('missing', { message: e.message }); return false; }
    if (!wanted) return false;
    const w = wanted; wanted = null; if (!host.playing()) return false; host.prepare(); const n = w === true ? next() : fits(sim.index.get(w)) ? w : next(); if (!n) { host.tell('nothing', {}); return false; }
    S.fallen = 0; S.auto = true; sit(sim.index.get(n)); play.begin(n); return true;
  }
  function stop(why = 'shooed') { wanted = null; if (!S.on) return false; const n = S.fallen; play.end(); mine = -1; if (model) model.group.visible = false; host.tell(why, { fallen: n }); return true; }

  return {
    start, stop, fits: (name) => fits(sim.index.get(name)), list, get on() { return S.on; }, get coming() { return !!wanted; }, get holds() { return holds(); }, model: () => model,
    no: () => play.no(), stroke: () => play.stroke(), auto(on) { S.auto = on; },
    get state() { return S.on ? { act: S.act, seconds: S.t, body: S.name, no: S.no, fallen: S.fallen, takenKmS: taken || null, leftKmS: taken ? left : null, fallDays: taken ? days : null, purring: S.age - S.pet < 4.2 } : null; },
    // the camera is with her, and nothing else has taken it since
    get seen() { return S.on && mine > 0 && model?.group.visible; },
    // before the physics of a picture. Returns whether time has to stand still
    step(dt, focus) {
      if (!S.on) return false;
      if (!host.playing() || focus !== mine) { stop('unseen'); return false; }
      if (holds() && !sim.alive[i]) { stop('done'); return false; }
      const before = S.act; play.step(dt); if (!S.on) return false;
      if (S.act === 'fall' && before === 'gone') watch();
      if (S.act === 'gone') host.params.speedExp += 0.35 * dt * (Math.log10(days / WATCH) > host.params.speedExp ? 1 : 0);
      if (S.act === 'fall') { const to = Math.log10(Math.max(0.1, days / WATCH)); host.params.speedExp += Math.min(3.3 - host.params.speedExp, (Math.min(3.3, to) - host.params.speedExp) * (1 - Math.exp(-2.5 * dt))); if (!sim.alive[i]) play.landed(); }
      if (S.act === 'after' && host.params.speedExp > 0.7) { pace(5); }
      if (holds()) {           // under her paw it goes where the paw goes, and its moons with it
        const d = play.slide() * unit(), w = [fwd.x * d, -fwd.z * d, fwd.y * d];
        for (let c = 0; c < 3; c++) sim.pos[3 * i + c] = at[c] + w[c]; for (const [m, rel] of moons) for (let c = 0; c < 3; c++) sim.pos[3 * m + c] = at[c] + w[c] + rel[c];
      }
      return holds();
    },
    // from the body in focus to what the camera looks at (scene units), or null. disp: where the bodies are drawn
    offset(disp, out) { if (!S.on || mine !== i || mine <= 0) return null; anchor(disp, [0, 0, 0]); inCat(MIDDLE[0], MIDDLE[1] - 0.21 * Math.min(1, Math.max(0, 1 - camera.aspect) / 0.5), MIDDLE[2], out);          // (on a phone the panel covers the lower part)
       for (let c = 0; c < 3; c++) out.setComponent(c, out.getComponent(c) - disp[3 * i + c]); return out; },
    draw(origin, clock) {
      if (!S.on || !model) return; anchor(null, origin); m4.makeBasis(right, up, fwd).scale(v.setScalar(size)); m4.setPosition(here); model.group.matrix.copy(m4); model.group.visible = true;
      play.pose(P); model.local(bodies[i].group.position, aim); P.ball = P.ball ?? new THREE.Vector3(); if (sim.alive[i]) P.ball.copy(aim); else P.ball.set(0, -9, 0);
      model.group.updateMatrixWorld(true); model.local(camera.position, head); const J = model.J, ball = P.ball.y < -5 ? v.set(0, 0.1, 3) : v.copy(P.ball); P.look = (P.look ?? new THREE.Vector3()).lerpVectors(ball, head, P.you);
      // the head follows the eyes, a little late and not all the way
      off.copy(P.look).sub(J.neck); const yaw = Math.max(-0.95, Math.min(0.95, Math.atan2(off.x, off.z))), tip = Math.max(-0.45, Math.min(0.62, -Math.atan2(off.y - 0.15, Math.hypot(off.x, off.z)))), k = 1 - Math.exp(-7 * clock);
      turned.yaw += (0.82 * yaw - turned.yaw) * k; turned.tip += (0.75 * tip - turned.tip) * k; P.yaw = turned.yaw; P.pitch = turned.tip;
      P.wrist = (P.wrist ?? new THREE.Vector3()).set(-0.068, 0.108 + P.high, 0.205 + P.reach); model.draw(P, camera, host.pxPerRad());
    },
    // what the panel says
    words() {
      const n = the(S.name ?? ''), N = cap(n); if (S.age - S.pet < 4.2 && S.act !== 'fall') return 'She purrs. It changes nothing.';
      switch (S.act) {
        case 'eyes': return 'Something is sitting there in the dark.'; case 'sit': return `She has found ${n}.`; case 'reach': return S.no ? 'She has thought about it.' : `One paw. Only to see what ${n} feels like.`;
        case 'tap': return 'She looks at you. She looks at the planet. She looks at you.'; case 'stare': return S.no > 2 ? 'She knows the word. It is not that she does not understand it.' : S.no > 1 ? 'She heard you the first time.' : 'She has heard you.';
        case 'push': return 'She does not look away.'; case 'gone': return `${N} is off the table.`; case 'fall': return 'In space, down is where the Sun is.'; default: return 'She has no regrets.';
      }
    },
  };
  function anchor(disp, origin) { const s = lib.SPOT, sx = at[0] * U - origin[0], sy = at[2] * U - origin[1], sz = -at[1] * U - origin[2]; here.set(sx, sy, sz).addScaledVector(right, -s[0] * size).addScaledVector(up, -s[1] * size).addScaledVector(fwd, -s[2] * size); }
}
const turned = { yaw: 0, tip: 0 };
