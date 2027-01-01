// "View from Earth": the camera sits at the Sun's place (at these scales the Earth and the Sun are one point) and
// only turns. Drag to look around, wheel or pinch to zoom the field of view. Either the whole celestial sphere
// with the celestial pole "up", or the local sky over a place at a time, with a horizon and compass points.
import * as THREE from 'three';
import { RAD, eqToScene, skyFrame, frameDir, frameAzAlt, solarSystemSky, dirToRaDec } from './skymath.js';

const FOV_MIN = 0.05, FOV_MAX = 110, FOV_HOME = 60;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createEarthView({ camera, dom, scene, state }) {
  // state: { on, horizon, lat, lon, ms, rate } is owned by the page (its GUI edits it)
  const view = { az: 0, alt: 0, fov: FOV_HOME, goal: null };
  let frame = skyFrame(null);
  const observer = () => (state.horizon ? { lat: state.lat, lon: state.lon, ms: state.ms } : null);

  // ground: everything below the horizon is dimmed, with a line where it ends
  const ground = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 12, 0, 2 * Math.PI, Math.PI / 2, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.88, side: THREE.BackSide, depthTest: false, depthWrite: false }));
  const ringPts = [];
  for (let k = 0; k < 128; k++) ringPts.push(new THREE.Vector3(Math.cos((k / 64) * Math.PI), 0, Math.sin((k / 64) * Math.PI)));
  const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({ color: 0x5f7f9f, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
  const land = new THREE.Group();
  land.add(ground, ring); land.matrixAutoUpdate = false; land.visible = false;
  ground.renderOrder = 20; ring.renderOrder = 21; ground.frustumCulled = false; ring.frustumCulled = false;
  scene.add(land);

  // labels that move with time and place: compass points, Sun and planets
  const marks = ['N', 'E', 'S', 'W'].map((name, k) => ({ kind: 'mark', name, az: 90 * k, local: [0, 0, 0], prio: 2 }));
  const bodies = solarSystemSky(state.ms).map((b) => ({ kind: 'planet', name: b.name, color: b.color, local: [0, 0, 0], prio: b.name === 'Sun' ? 3 : 20 }));
  let bodiesAt = NaN;

  // --- pointer: drag to turn, wheel / pinch to zoom ---------------------------------------------------------
  const pointers = new Map();
  let pinch = 0;
  const turn = (dx, dy) => {
    const k = view.fov / dom.clientHeight;
    view.alt = clamp(view.alt + dy * k, -89.7, 89.7);
    view.az = (view.az - (dx * k) / Math.max(0.12, Math.cos(view.alt * RAD)) + 360) % 360;
    view.goal = null;
  };
  // the same with a stick: degrees of the picture's height, and how much closer
  const look = (right, up, closer = 1) => { if (right || up) turn(-right * dom.clientHeight, up * dom.clientHeight); view.fov = clamp(view.fov / closer, FOV_MIN, FOV_MAX); };
  dom.addEventListener('pointerdown', (e) => { if (!state.on) return; pointers.set(e.pointerId, [e.clientX, e.clientY]); try { dom.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } pinch = 0; });
  dom.addEventListener('pointermove', (e) => {
    if (!state.on || !pointers.has(e.pointerId)) return;
    const p = pointers.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1];
    p[0] = e.clientX; p[1] = e.clientY;
    if (pointers.size === 1) turn(dx, dy);
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) view.fov = clamp((view.fov * pinch) / Math.max(d, 1), FOV_MIN, FOV_MAX);
      pinch = d;
    }
  });
  const release = (e) => { pointers.delete(e.pointerId); pinch = 0; };
  dom.addEventListener('pointerup', release); dom.addEventListener('pointercancel', release);
  dom.addEventListener('wheel', (e) => {
    if (!state.on) return;
    e.preventDefault();
    view.fov = clamp(view.fov * Math.exp(clamp(e.deltaY, -300, 300) * 0.0016), FOV_MIN, FOV_MAX);
  }, { passive: false });

  const dirEq = () => frameDir(frame, view.az, view.alt);
  function setDir(d) { const a = frameAzAlt(frame, d); view.az = a.az; view.alt = clamp(a.alt, -89.7, 89.7); }
  // re-express the current gaze after the frame changed (horizon switched, or the sky turned with time)
  function reframe(keepSky) {
    const d = dirEq();
    frame = skyFrame(observer());
    if (keepSky) setDir(d);
  }

  const vUp = new THREE.Vector3(), vDir = new THREE.Vector3();
  return {
    view, look,
    get frame() { return frame; },
    direction: dirEq,
    // turn towards an equatorial direction; fov optional
    lookAt(d, fov, instant) { view.goal = { d: d.slice(), fov }; if (instant) { setDir(d); if (fov) view.fov = fov; view.goal = null; } },
    setHorizon() { reframe(true); },
    reset() { frame = skyFrame(observer()); },
    // `away`: the observer stands at another star, where there is no horizon, Sun or planet of ours
    update(dt, sunWorld, away = false) {
      if (away) frame = skyFrame(null);
      const horizon = state.horizon && !away;
      if (state.horizon && state.rate) state.ms += dt * 1000 * state.rate;
      frame = skyFrame(away ? null : observer()); // with a horizon the sky turns overhead while the gaze stays on the landscape
      if (view.goal) {
        const cur = dirEq(), g = view.goal, f = 1 - Math.exp(-5 * dt);
        const mix = cur.map((c, k) => c + (g.d[k] - c) * f), l = Math.hypot(...mix);
        if (l < 1e-3) mix[0] += 0.01; // exactly behind us: start turning somewhere
        setDir(mix);
        if (g.fov) view.fov *= Math.pow(g.fov / view.fov, f);
        const done = cur[0] * g.d[0] + cur[1] * g.d[1] + cur[2] * g.d[2] > 1 - 1e-9 && (!g.fov || Math.abs(Math.log(g.fov / view.fov)) < 0.01);
        if (done) view.goal = null;
      }
      const d = dirEq();
      camera.fov = view.fov; camera.near = 1e-9; camera.far = 1e8;
      camera.position.copy(sunWorld);
      camera.up.copy(vUp.fromArray(eqToScene(frame.up)));
      camera.lookAt(vDir.fromArray(eqToScene(d)).multiplyScalar(1e-3).add(sunWorld));
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();

      land.visible = horizon;
      const extra = [];
      if (horizon) {
        const n = eqToScene(frame.north), u = eqToScene(frame.up), e = eqToScene(frame.east), r = 3e-8;
        land.matrix.set(n[0] * r, u[0] * r, e[0] * r, sunWorld.x, n[1] * r, u[1] * r, e[1] * r, sunWorld.y, n[2] * r, u[2] * r, e[2] * r, sunWorld.z, 0, 0, 0, 1);
        land.matrixWorldNeedsUpdate = true;
        for (const m of marks) { m.local = frameDir(frame, m.az, 0.6).map((x) => x * 100); extra.push(m); }
      }
      if (!(Math.abs(state.ms - bodiesAt) < 6e4)) {
        bodiesAt = state.ms;
        solarSystemSky(state.ms).forEach((b, k) => { bodies[k].local = b.dir.map((x) => x * 100); bodies[k].dist = b.dist; });
      }
      if (!away) for (const b of bodies) if (!state.horizon || frameAzAlt(frame, b.local).alt > -0.5) extra.push(b);
      const sunAlt = horizon ? frameAzAlt(frame, bodies[0].local).alt : null;
      return { fov: view.fov, horizonUp: horizon ? frame.up : null, extra, sunAlt, ...dirToRaDec(d), ...(horizon ? { az: view.az, alt: view.alt } : {}) };
    },
    leave() { land.visible = false; pointers.clear(); view.goal = null; },
  };
}
