// The ship flown by hand on its last 150 metres (lander.js), in the scene of the ground: the camera goes outside, behind the
// ship, with its flame, the dust it blows up, a ring where to land and a mark on the ground below. descent.js asks it to move the ship.
import * as THREE from 'three';
import { AFTER } from '../surface/waves.js';
import { createLander, copilot, pullOf, TOP, PAD } from './lander.js';
import { createShake, buzz } from './feel.js';

const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const PUFFS = 260;
const flat = (geo, color, k = 1, adds = false) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, depthWrite: false, blending: adds ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0.85, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })); m.layers.set(AFTER); m.renderOrder = 6; return m; };

function createPlume(low) {       // three flames under the three bells, in the ship's own metres
  const seg = low ? 14 : 28, cone = new THREE.CylinderGeometry(0.3, 1, 1, seg, 12, true).translate(0, -0.5, 0), mats = [], g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uAir: { value: 0 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying float v; varying vec3 n, e; void main() { v = -position.y; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normalize(vec3(position.x, 0.0, position.z)); e = -p.xyz; gl_Position = projectionMatrix * p;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform float uT, uK, uAir; varying float v; varying vec3 n, e;
      void main() {
        #include <logdepthbuf_fragment>
        float face = abs(dot(normalize(n), normalize(e))), core = pow(face, 1.6), fade = pow(1.0 - v, mix(2.6, 1.5, uAir));
        float knots = 1.0 + uAir * 0.8 * max(0.0, sin(v * 42.0 - 0.6)) * (1.0 - v), flick = 0.9 + 0.1 * sin(uT * 61.0 + v * 19.0);
        vec3 c = mix(vec3(0.75, 0.9, 1.5), mix(vec3(0.35, 0.45, 1.0), vec3(1.6, 0.62, 0.2), uAir), smoothstep(0.0, 0.5, v));
        gl_FragColor = vec4(c * core * fade * knots * flick * uK * 1.15, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, m = new THREE.Mesh(cone, mat); m.position.set(Math.sin(a) * 0.58, 0.46, Math.cos(a) * 0.58); m.layers.set(AFTER); m.renderOrder = 7; m.frustumCulled = false; g.add(m); mats.push(m); }
  return { group: g, set(k, t, air) {
    g.visible = k > 0.02; const u = mat.uniforms, thick = Math.min(1, air / 0.6); u.uT.value = t; u.uK.value = k; u.uAir.value = thick;
    const long = (3 + 8 * k) * (1 - 0.25 * thick), wide = 0.75 + (1 - thick) * 1.5 * k; for (const m of mats) m.scale.set(wide, long, wide);
  } };
}

// Dust under the engine. In air it billows and hangs around; without air every grain flies its own low arc, far and fast
function createDust(low) {
  const N = low ? 110 : PUFFS, pos = new Float32Array(3 * N), look = new Float32Array(2 * N), vel = new Float32Array(3 * N), age = new Float32Array(N).fill(9), life = new Float32Array(N).fill(1); let next = 0, owed = 0, alive = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 2));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new THREE.Color() }, uH: { value: 600 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 look; uniform float uH; varying float a; void main() { a = look.y; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(0.6 * uH, uH * look.x * projectionMatrix[1][1] * 0.5 / max(0.5, -p.z));
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform vec3 uC; varying float a; void main() {
      #include <logdepthbuf_fragment>
      vec2 q = 2.0 * gl_PointCoord - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(uC * (0.86 - 0.2 * q.y), a * (1.0 - r) * (1.0 - r));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const obj = new THREE.Points(g, mat); obj.frustumCulled = false; obj.layers.set(AFTER); obj.renderOrder = 5; obj.visible = false;
  return { obj, mat,
    blow(at, k, dt, air) {        // at: the ground below the engine
      owed = Math.min(owed + k * (low ? 45 : 110) * dt, N / 3);
      for (; owed >= 1; owed--) {
        const i = next; next = (next + 1) % N; const a = Math.random() * 6.283, r = 0.6 + 1.6 * Math.random(), v = (air > 0.01 ? 9 : 24) * k * (0.5 + Math.random()), up = air > 0.01 ? 0.7 + 1.6 * Math.random() : 0.6 + 3 * Math.random();
        pos.set([at.x + Math.cos(a) * r, at.y + 0.3, at.z + Math.sin(a) * r], 3 * i); vel.set([Math.cos(a) * v, up * k, Math.sin(a) * v], 3 * i); age[i] = 0; life[i] = air > 0.01 ? 2.2 + 2 * Math.random() : 1.6 + Math.random();
      }
    },
    update(dt, gAcc, air, h) {
      mat.uniforms.uH.value = h; alive = 0; const drag = air > 0.01 ? Math.exp(-1.7 * dt) : 1;
      for (let i = 0; i < N; i++) {
        if (age[i] >= life[i]) { look[2 * i + 1] = 0; continue; } alive++; age[i] += dt; const t = age[i] / life[i], b = 3 * i;
        vel[b] *= drag; vel[b + 2] *= drag; if (air <= 0.01) vel[b + 1] -= gAcc * dt; for (let k = 0; k < 3; k++) pos[b + k] += vel[b + k] * dt;
        look[2 * i] = (air > 0.01 ? 1.6 + 7 * Math.sqrt(t) : 0.8 + 2.2 * t); look[2 * i + 1] = Math.max(0, (air > 0.01 ? 0.62 : 0.45) * Math.min(1, 8 * t) * (1 - t));
      }
      obj.visible = alive > 0; if (alive) { g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true; }
    },
    clear() { age.fill(9); look.fill(0); obj.visible = false; owed = 0; },
  };
}

// host: scene, ship, low; floor(x, z) → height of what one stands on there; clear(x, z) → is there room for the ship?;
//   ground() → { g, air (kg/m³), colour: [r, g, b] of the dust or null }; day() → 0..1; pixels() → height of the picture; sfx; calm(); boom(at)
export function createHand(host) {
  const { scene, ship, sfx } = host, shake = createShake({ calm: host.calm }), keys = new Set(), stick = { x: 0, y: 0, turn: 0 }, pad = new THREE.Vector3();
  let lander = null, world = null, armed = false, out = 0, plan = null, made = null, result = null, t = 0;
  const eye = new THREE.Vector3(), gaze = new THREE.Vector3(), a = new THREE.Vector3(), spin = new THREE.Quaternion(), lean = new THREE.Quaternion(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  function make() {
    if (made) return made;
    const ring = new THREE.Group(), glow = flat(new THREE.CircleGeometry(4.5, 40), 0xff8a3c, 0.9, true), mark = new THREE.Group();
    ring.add(flat(new THREE.RingGeometry(4.75, 5.05, 72), 0x18b8e8, 1.1)); for (let i = 0; i < 4; i++) ring.add(flat(new THREE.RingGeometry(PAD - 0.35, PAD, 24, 1, i * Math.PI / 2 + 0.25, Math.PI / 2 - 0.5), 0x18b8e8, 0.9));
    mark.add(flat(new THREE.RingGeometry(1.5, 1.8, 40), 0xffffff, 1.6)); for (let i = 0; i < 4; i++) { const b = new THREE.PlaneGeometry(0.22, 1.5).translate(0, 2.7, 0).rotateZ(i * Math.PI / 2); mark.add(flat(b, 0xffffff, 1.6)); }
    const plume = createPlume(host.low), dust = createDust(host.low); ship.add(plume.group); scene.add(ring, glow, mark, dust.obj); for (const o of [ring, glow, mark]) o.visible = false; plume.group.visible = false;
    return (made = { ring, glow, mark, plume, dust });
  }
  addEventListener('keydown', (e) => { if (lander && !e.ctrlKey && !e.metaKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '')) keys.add(e.code); });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

  function controls() {
    if (plan) { if (plan.until > t) return plan.auto ? copilot(lander.state, world.g, host.floor(pad.x + lander.state.x, pad.z + lander.state.z) - pad.y) : plan; plan = null; }
    let x = stick.x, y = stick.y; for (const k of keys) if (KEYS[k]) { x += KEYS[k][0]; y += KEYS[k][1]; }
    const turn = stick.turn + (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0); stick.turn = 0;
    return { x, y, turn, thrust: keys.has('Space') ? 1 : 0 };
  }
  function place() {
    const s = lander.state, tilt = lander.tilt; ship.position.set(pad.x + s.x, pad.y + s.y, pad.z + s.z); spin.setFromAxisAngle(UP, world.turned);
    if (tilt > 1e-5) lean.setFromAxisAngle(a.set(s.lz, 0, -s.lx).normalize(), tilt); else lean.identity(); ship.quaternion.copy(lean).multiply(spin); ship.visible = true;
  }
  const api = {
    shake, get flying() { return !!lander; }, get armed() { return armed; }, set armed(v) { armed = !!v; },
    // what the panel shows: heights and speeds in metres and m/s, or null
    get state() {
      if (!lander) return null; const s = lander.state, h = s.y - (host.floor(pad.x + s.x, pad.z + s.z) - pad.y);
      return { heightM: Math.max(0, h), sinkMs: -s.vy, driftMs: lander.drift, fuel: s.fuel, offM: lander.off, thrust: s.thrust, bumps: s.bumps };
    },
    stick(x, y) { stick.x = x; stick.y = y; }, turn(rad) { if (lander) lander.state.yaw += rad; },
    // for scripts: hold this for so many seconds; auto: a few lines of code fly
    control({ x = 0, y = 0, thrust = 0, turn = 0, seconds = 1, auto = false } = {}) { if (!lander) return false; plan = { x, y, thrust, turn, auto, until: t + Math.max(0, Math.min(120, seconds)) }; return true; },
    // the autopilot hands over. feet: where the ship is (its feet), v: m/s
    begin(feet, v, yaw) {
      make(); armed = false; world = host.ground(); world.pull = pullOf(world.g); pad.copy(ship.position); world.turned = ship.rotation.y; plan = null; keys.clear(); result = null; made.dust.clear();
      const fast = Math.hypot(v[0], v[2]), k = fast > 7 ? 7 / fast : 1;
      lander = createLander({ at: { x: feet[0] - pad.x, y: Math.min(TOP, feet[1] - pad.y), z: feet[2] - pad.z }, v: { x: v[0] * k, y: Math.max(-14, Math.min(0, v[1])), z: v[2] * k }, yaw, g: world.g, air: world.air, seed: 1 + (world.g * 7) % 5 });
      place();
    },
    // back to the autopilot: the ship on the pad is only a place again
    stop() { armed = false; if (!lander) return; lander = null; ship.position.copy(pad); ship.quaternion.setFromAxisAngle(UP, world.turned); ship.visible = false; api.rest(); },
    rest() { if (made) { made.ring.visible = made.mark.visible = made.glow.visible = false; made.plume.set(0, 0, 0); } sfx.quiet(); keys.clear(); },
    get top() { return TOP; }, get yaw() { return lander?.state.yaw ?? 0; }, get speed() { const s = lander.state; return Math.hypot(s.vx, s.vy, s.vz); },
    // the marks of the last landing by hand, once
    take() { const r = result; result = null; return r; },
    // moves the ship; true once it stands
    fly(dt) {
      t += dt; const s = lander.state, how = lander.update(dt, controls(), (x, z) => host.floor(pad.x + x, pad.z + z) - pad.y, (x, z) => host.clear(pad.x + x, pad.z + z)); place();
      const h = api.state.heightM, k = s.thrust, near = Math.max(0, 1 - h / 28) * k, y = ship.position.y - h;
      made.plume.set(k, t, world.air); ship.userData.flame.material.color.setRGB(0.05 + 4 * k, 0.02 + 2.6 * k, 0.01 + 1.6 * k); sfx.engine(k, world.air); if (s.vy < -5 && h < 45 && h > 1 && -s.vy > Math.sqrt(1.1 * world.pull * h)) sfx.warn(t);
      made.ring.visible = made.mark.visible = true; made.ring.position.set(pad.x, pad.y + 0.14, pad.z); made.mark.position.set(ship.position.x, y + 0.2, ship.position.z);
      const bad = s.vy < -5 || lander.drift > 3.6, okay = s.vy > -2.4 && lander.drift < 1.8; for (const o of made.mark.children) o.material.color.setRGB(...(bad ? [1.2, 0.08, 0.04] : okay ? [0.06, 1, 0.25] : [1.2, 0.65, 0.05]));
      made.glow.visible = near > 0.03; made.glow.position.set(ship.position.x, y + 0.17, ship.position.z); made.glow.scale.setScalar(0.6 + 0.6 * h / 28); made.glow.material.opacity = 0.7 * near * (0.9 + 0.1 * Math.sin(t * 60));
      if (near > 0.05 && world.colour) made.dust.blow(a.set(ship.position.x, y, ship.position.z), near, dt, world.air);
      if (how === 'bump') { shake.knock(0.55); sfx.bump(); buzz(60); host.bump?.(); }
      if (how !== 'landed') return false;
      const l = result = { ...s.landed }; shake.knock(l.grade === 'crash' ? 1 : l.grade === 'rough' ? 0.75 : 0.3 + 0.12 * l.sink); sfx.landed(l.grade); buzz(l.grade === 'crash' ? [200, 60, 300] : l.grade === 'rough' ? 120 : 30);
      if (world.colour) made.dust.blow(a.set(ship.position.x, y, ship.position.z), 1, l.grade === 'crash' ? 1 : 0.3 + 0.1 * l.sink, world.air);
      if (l.grade === 'crash') host.boom(ship.position);
      ship.quaternion.copy(spin); s.lx = s.lz = 0; lander = null; api.rest(); return true;
    },
    // where the camera is, over from the ship's window and back. Called every picture on the way down
    view(camera, dt) {
      const on = !!lander; out += ((on ? 1 : 0) - out) * (1 - Math.exp(-(on ? 2.2 : 3.5) * dt)); if (!on && out < 0.004) { out = 0; }
      const j = shake.update(dt, on ? lander.state.thrust : 0);
      if (on) {
        const s = lander.state, p = ship.position, low = Math.max(0, Math.min(1, (s.y - 6) / 90)), back = 21 + 12 * low + 6 * Math.max(0, 1 - camera.aspect), sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
        eye.set(p.x + sin * back, p.y + 9 + 15 * low, p.z + cos * back); eye.y = Math.max(eye.y, host.floor(eye.x, eye.z) + 2.2);
        gaze.set(p.x - sin * 3, p.y + 5 - 13 * low, p.z - cos * 3);
      }
      if (out > 0) {
        if (on) { m.lookAt(eye, gaze, UP); q.setFromRotationMatrix(m); }
        camera.position.lerp(eye, out); camera.quaternion.slerp(q, out); camera.fov += (55 - camera.fov) * out; camera.near = Math.min(camera.near, 1);
      }
      api.jolt(camera, j); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
    jolt(camera, j) { if (j.x || j.y || j.roll) camera.quaternion.multiply(lean.setFromEuler(new THREE.Euler(j.y, j.x, j.roll))); },
    // the dust goes on after the landing. looking: on foot, the shaking dies down there
    after(dt, camera = null) {
      if (camera && shake.strength > 0) { api.jolt(camera, shake.update(dt)); camera.updateMatrixWorld(); } if (!lander) out = camera ? 0 : out;
      if (!made || !world) return; const c = world.colour; if (c) { const l = 0.06 + 1.5 * host.day(), pale = 0.09 * (c[0] + c[1] + c[2]); made.dust.mat.uniforms.uC.value.setRGB((0.85 * c[0] + pale) * l, (0.85 * c[1] + pale) * l, (0.85 * c[2] + pale) * l); } made.dust.update(dt, world.pull, world.air, host.pixels());
    },
    // at once and without a trace, also when the ground gets another frame
    clear() { api.stop(); made?.dust.clear(); shake.stop(); out = 0; },
  };
  return api;
}
