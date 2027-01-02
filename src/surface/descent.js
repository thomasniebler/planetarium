// From orbit to the ground and back without a cut. Once the ship is close above a planet, the planet is drawn here, in
// metres, on top of the picture of the globe, and takes over from it bit by bit; from then on it is the same ground,
// the same air and the same light all the way down to one's boots. What the page has to provide is a planet
// (planetOf in src/solar/globemap.js):
//
//   { key, R, globe, kind, living, seed, map, gas, cover, cloudMap, cloudTurn, readGrid(key), view(at, half, n, mode),
//     specAt(frame, landing), start(u) -> where a ship coming down at u is steered to: { u } or null, undefined: cannot tell yet }
//   globe: rows of the matrix from the unit sphere (map axes) to metres round the centre (axes of the solar layer)
//   cover: height (m) of clouds that hide everything (then the globe's map shows them, not the ground)
//
// and, every picture, where the ship is (fly). In return it gets the share of the picture that is ours and the height
// above the real ground. For the last leg, and for lifting off, guide() moves the ship.
import { raftAt } from './raft.js';
import * as THREE from 'three';
import { airDensity } from './car-physics.js';
import { createField } from './field.js';
import { createFrame, invertRows, heightAbove } from './frame.js';
import { createGround, createClipmap, clipUniforms } from './clipmap.js';
import { terrainMaterial, landingPad, planOf } from './terrain.js';
import { localGround, plainPlace } from './localground.js';
import { createDeck } from './deck.js';
import { smooth } from './noise.js';
import { findMountain } from './summits.js';
import { sunAtGroundJS } from './atmosphere.js';

const BLEND = [0.03, 0.06];                           // in radii: all ours .. only the globe
const WHITE = [1, 1, 1];
const SCENERY = 900;                                  // m: below that there are trees and houses to see from low flight
const CLEAR = 12;                                     // m: no lower than this over ground that is not made for landing
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const mul = (m, v) => m.map((r) => dot(r, v));
const turnY = (v, a) => [v[0] * Math.cos(a) - v[2] * Math.sin(a), v[1], v[0] * Math.sin(a) + v[2] * Math.cos(a)];

export function createDescent({ SUN_I, renderer, scene, camera, low, atmoU, cloudU, clouds, sky, env, S, ship, setAir, buildSite, disposeWorld, liveWorld, show, bodyLight, getPost, cabin, arrive, render, hand, lowFlight: lf, tall }) {
  let planet = null, field = null, ground = null, back = null, queue = [], cur = null, next = null, site = null, deck = null;
  let fade = 0, grown = 0, sheet = 0, flying = false, alt = Infinity, high = Infinity, steady = 0, air = 0, rise = null, blendRT = null, blendQuad = null;
  const pos = [0, 0, 0], last = [NaN, 0, 0], vel = [0, 0, 0], up = [0, 1, 0];
  const q = new THREE.Quaternion(), qf = new THREE.Quaternion(), qi = new THREE.Quaternion(), M = new THREE.Matrix4(), v3 = new THREE.Vector3(), lvl = new THREE.Quaternion(), e = new THREE.Euler();

  // ---- the planet --------------------------------------------------------------------------------------------------------
  function open(p) {
    if (planet?.key === p.key) return;
    close(); planet = p; back = invertRows(p.globe);
    const plan = { kind: p.kind, living: p.living, seed: p.seed, R: p.R, real: p.real, shape: p.shape, snowM: p.snowM };
    field = createField(plan); ground = createGround(field, plan);
    queue = p.map ? ['0', '1', '2', '3', '4', '5'] : [];
  }
  function load() {
    const key = queue.shift(); if (!key || field.has(key)) return;
    ground.add(key, planet.readGrid(key)); if (!queue.length) { cur?.set?.refresh(); next?.set?.refresh(); }
  }
  const loadAll = () => { while (queue.length) load(); };
  function want(u, reach) { if (planet.map) for (const k of field.tilesNear(u, reach)) if (!field.has(k) && !queue.includes(k)) queue.push(k); }
  // measured ground (src/earth/data.js), whenever it has arrived
  function setPlace(place) { if (!planet || field.local?.place === place) return; ground.setLocal(localGround(place, planet.R), plainPlace(place)); if (!cur?.landing) cur?.set?.refresh(); next?.set?.refresh(); }

  // the globe's own picture of the region (mode 0: colours, 2: clouds), for everything too far away to tell what it is
  // made of. One picture serves all the frames near its middle.
  const views = new Set(), HALF = 0.62;
  function farView(frame, mode, turn = 0) {
    let v = [...views].find((x) => x.mode === mode && dot(x.c, frame.u0) > 0.97);
    if (!v) {
      const c = frame.u0, ex = unit(frame.bx.map((x, i) => x - dot(frame.bx, c) * c[i])), ny = cross(c, ex);
      v = { mode, c, ex, ny, rt: planet.view({ c: turnY(c, turn), e: turnY(ex, turn), n: turnY(ny, turn) }, HALF, low ? 512 : 2048, mode) }; views.add(v);
    }
    const o = frame.place(0, 0, 0);
    const row = (a, k) => [dot(frame.bx, a) / k, dot(frame.by, a) / k, dot(frame.bz, a) / k];
    return { v, rt: v.rt, M: new THREE.Matrix3().set(...row(v.ex, HALF), ...row(v.ny, HALF), ...row(v.c, 1)), O: new THREE.Vector3(dot(v.ex, o) / HALF, dot(v.ny, o) / HALF, dot(v.c, o)) };
  }
  function tidy() { for (const v of views) if (![cur?.far, cur?.clouds, next?.far].some((f) => f?.v === v)) { v.rt.dispose(); views.delete(v); } }

  // A stay in one frame: what it is like there, and the ground drawn from there.
  function settle(u, { landing = false, east = null } = {}) {
    const l = field.local?.weight(u) > 0 ? field.local : null, frame = createFrame(planet.globe, u, (east ?? (l && mul(planet.globe, l.axes.e))) ?? mul(planet.globe, cross([0, 1, 0], u))), R = planet.R, far = planet.cover ? null : farView(frame, 0);
    const view = far && { tFar: { value: far.rt.texture }, uFarM: { value: far.M }, uFarO: { value: far.O }, uFarK: { value: new THREE.Vector3(Math.min(5000, 0.1 * R), Math.min(20000, 0.3 * R), 1.05) } };
    const spec = { ...planet.specAt(frame, landing), ground: { field, frame, planet, far: view } }, w = { frame, spec, far, clouds: null, landing, local: l, set: null, compiled: !renderer.compileAsync, height: null };
    if (!planet.gas) {
      w.set = drawn(frame, spec, view);
    }
    return w;
  }
  function drawn(frame, spec, view) {
    const cu = clipUniforms(), mat = terrainMaterial(spec, low, env, { clip: cu, far: view }), mu = mat.userData.u;
    mu.uDay.value = S.day ?? 1; mu.uSunDirW.value.fromArray(spec.sun.dir).normalize();
    ground.use(frame, spec.sun.dir); return createClipmap(ground, frame, mat, cu, low);
  }
  function drop(w) { if (!w) return; w.set?.dispose(); }
  // everything is seen from w's frame from now on
  function enterFrame(w) {
    drop(cur); leaveSite(); cur = w; next = null; steady = 0;
    setAir(w.spec, true);
    if (w.set) scene.add(w.set.group);
    dress(w); tidy(); last[0] = NaN; vel.fill(0); getPost()?.forget();
  }
  // the clouds from above
  function dress(w) {
    deck ??= createDeck({ atmoU, low }); if (!deck.mesh.parent) scene.add(deck.mesh);
    const on = planet.cover || planet.cloudMap, c = clouds?.weather, d = deck.u;
    w.clouds = on ? farView(w.frame, planet.cover ? 0 : 2, planet.cover ? 0 : planet.cloudTurn) : null;
    d.uMap.value = on ? 1 : 0; d.uFull.value = planet.cover ? 1 : 0; d.tDeck.value = w.clouds?.rt.texture ?? null;
    if (w.clouds) { d.uFarM.value.copy(w.clouds.M); d.uFarO.value.copy(w.clouds.O); }
    d.uMid.value.fromArray(w.frame.toFrame([0, 0, 0]));
    w.height = planet.cover || (c?.cover > 0 ? 0.55 * c.base + 0.45 * c.top : planet.cloudMap ? 3000 : null);
    w.round = !planet.cover && c?.cover > 0; d.uNearK.value = w.round ? 1 : 0;
  }
  function leaveSite() { hand.stop(); site = null; if (cur) cur.landing = false; if (S.world) disposeWorld(); sheet = 0; if (cur?.set) { cur.set.uniforms.uSink.value = 0; cur.set.group.visible = true; } }

  // ---- per picture -------------------------------------------------------------------------------------------------------
  function pose(p) {
    const f = cur.frame; f.toFrame(p.pos, pos);
    M.set(f.X[0], f.X[1], f.X[2], 0, f.Y[0], f.Y[1], f.Y[2], 0, f.Z[0], f.Z[1], f.Z[2], 0, 0, 0, 0, 1); qf.setFromRotationMatrix(M); q.copy(qf).multiply(p.quat);
    const c = deck.u.uMid.value, l = Math.hypot(pos[0] - c.x, pos[1] - c.y, pos[2] - c.z); up[0] = (pos[0] - c.x) / l; up[1] = (pos[1] - c.y) / l; up[2] = (pos[2] - c.z) / l;
    v3.set(0, 0, -1).applyQuaternion(q);
  }
  // height above the ground or the water, m. v: metres round the centre
  function heightOver(v, bare = false) {
    const h = heightAbove(back, v); if (bare || !field || planet.gas) return h;
    const u = unit(mul(back, v)), g = field.height(u), w = field.water(u);
    return h - (w === null ? g : Math.max(g, w));
  }
  // p: { pos: metres round the centre, quat: Quaternion (both in the layer's axes), fov, throttle }
  function fly(p, dt) {
    if (!planet) return null;
    flying = true; load(); ground.tick();
    const R = planet.R, u = unit(mul(back, p.pos)); high = heightAbove(back, p.pos); alt = heightOver(p.pos);
    if (high < 0.07 * R) want(u, Math.min(0.12 * R, 60000 + high));
    if (!cur && !next && !queue.length) next = settle(u);
    if (next) {      // ground being made ready for another frame, or for the first picture
      const n = next, at = n.frame.toFrame(p.pos);
      n.set?.update(at[0], at[2], Math.max(alt, 2));
      if (n.set && !n.compiled && !n.compiling) {
        n.compiling = true; const holder = new THREE.Scene(); for (const o of scene.children) if (o.isLight) holder.add(o.clone());
        holder.environment = scene.environment; holder.fog = scene.fog; holder.add(n.set.group);
        renderer.compileAsync(holder, camera).catch(() => {}).then(() => { n.compiled = true; });
      }
      if (!n.set || (n.set.ready && n.compiled)) enterFrame(n);
    }
    if (!cur) return { fade: 0, alt, high };
    pose(p);
    for (let k = 0; k < 3; k++) { const a = (pos[k] - last[k]) / Math.max(dt, 1e-3); vel[k] = Number.isFinite(a) ? a : 0; last[k] = pos[k]; }

    // which frame next: the landing site's on the way down, else one below the ship once it has gone far from this one's middle
    if (!next && !rise && !queue.length) {
      const near = Math.min(7000, 0.05 * R), level = Math.hypot(pos[0] - cur.frame.x0, pos[2] - cur.frame.z0), down = -dot(v3.toArray(), up);
      if (lf.on) {     // whatever stands on the ground is built round the ship, and stays as long as it is not too far from there
        const measured = field.local?.weight(u) > 0, stale = level > (cur.landing ? (cur.local ? 60000 : Math.max(900, 0.012 * R)) : Math.max(0.02 * R, 5 * alt)) || (measured && cur.local !== field.local);
        if (alt < SCENERY && (stale || !cur.landing)) next = scenery(u, measured); else if (stale) next = settle(u);
      }
      else if (cur.landing && !cur.scenery) { if (level > Math.max(4 * alt, 900, cur.far0 ?? 0) || alt > 1.7 * near) leaveSite(); if (cur) cur.far0 = cur.far0 && Math.min(cur.far0, 1.2 * level + 900); }
      else if (alt < near && p.throttle > 0.02 && down > 0.12) next = land(down);
      else if (level > Math.max(0.02 * R, 5 * alt) + Math.min(3000, 0.003 * R) || (field.local && cur.local !== field.local && field.local.weight(u) > 0)) next = settle(u);
    }
    cur.set?.update(pos[0], pos[2], Math.max(alt, 2), vel[0], vel[2]); planOf(field)?.update(cur.frame, pos[0], pos[2]);
    stage(dt);
    grown = Math.min(1, grown + dt / 0.8); fade = grown * (1 - smooth(BLEND[0], BLEND[1], high / R));   // (never all at once, however late it is)
    look(p, dt);
    return { fade, alt, high };
  }
  // what stands and grows where the ship flies low, with nothing made level
  function scenery(u, here) {
    want(u, 20000); loadAll(); const w = settle(u, { landing: true, east: here && field.local ? mul(planet.globe, field.local.axes.e) : null }); w.scenery = true; return w;
  }
  // the place to come down, where the nose meets the ground: at a measured place's own spot, or on ground made level
  function land(down) {
    const reach = Math.min(alt / down, 3.5 * alt), x = pos[0] + v3.x * reach, z = pos[2] + v3.z * reach, f = cur.frame;
    const u = unit(f.place(x, f.sag(x, z), z)), s = planet.start?.(u), at = plaza(u) ?? s?.u ?? (planet.gas ? raftAt(u, planet.R) : u); if (s === undefined && planet.start) return null;     // (not known yet)
    want(at, 20000); loadAll();
    if (!planet.gas) ground.setPads([landingPad(field, at, !!s)]);
    const w = settle(at, { landing: true, east: s && field.local ? mul(planet.globe, field.local.axes.e) : null });
    if (s || field.boroughs) w.far0 = 90000;                       // (however far off that is)
    return w;
  }
  // on a city world one comes down on the plaza of the borough. off: metres beside its middle (someone else may stand there)
  function plaza(u, off = 0) { const B = field.boroughs; if (!B) return null; const a = Math.random() * 6.28; return B.spot(B.where(u).b, off * Math.cos(a), off * Math.sin(a)); }
  // the landing site is built while the ship comes down, and shows itself when it is complete
  function stage(dt) {
    if (!cur.landing) return;
    if (!site) site = { job: buildSite(false), at: new THREE.Vector3(), done: false, warm: false, shown: false };
    if (!site.done) {
      const t = performance.now(), here = S.pos.clone(); S.pos.copy(site.at);    // (while it is built, S.pos is where the walk will begin)
      while (!site.done && performance.now() - t < 5) site.done = !!site.job.next().done;
      site.at.copy(S.pos); S.pos.copy(here);
      if (site.done) {
        const s = site; if (!renderer.compileAsync) s.warm = true;
        else { show(true, !cur.scenery); renderer.compileAsync(scene, camera).catch(() => {}).then(() => { s.warm = true; }); show(false); }
      }
      return;
    }
    if (!site.warm) return;
    if (!site.shown) { site.shown = true; show(true, !cur.scenery); ship.visible = hand.flying || lf.on; }      // (one is on board of it)
    const wd = S.world, near = alt < 40 && !cur.scenery;                                      // the ground for walking on, once one cannot tell
    if (wd.terrain) { wd.terrain.mesh.visible = near; cur.set.group.visible = !near; }
    if (wd.water) { sheet = Math.min(1, Math.max(0, sheet + (alt < 2500 && !cur.scenery ? dt : -dt) / 0.8)); wd.water.mesh.visible = near || sheet > 0.5; cur.set.uniforms.uSink.value = sheet; }
    S.t += dt;
  }
  function look(p, dt) {
    // (on foot, the air counts from the ground one stands on: over into that on the last kilometres)
    const g0 = planet.gas ? 0 : S.hf.h0 * (1 - smooth(600, 4000, alt)), h = Math.max(high - g0, 0), R = planet.R; S.base = g0; const post = getPost(), thin = Math.exp(-h / atmoU.uHs.value), H = cur.height; S.air = planet.cover ? 1 - smooth(0.6 * planet.cover, planet.cover, h) : thin;
    camera.position.fromArray(pos); camera.quaternion.copy(q); camera.fov = p.fov;
    camera.near = Math.max(0.05, Math.min(alt * 0.05, 500)); camera.far = Math.max(4e5, 12 * R); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); hand.view(camera, dt); hand.after(dt); lf.view(camera, qf, pos, dt, floorAt); lf.course?.draw(cur.frame, qf, S.t, dt);
    atmoU.uEye.value.set(up[0], up[1], up[2], h); atmoU.uRp.value = R;
    sky.group.scale.setScalar(Math.max(1, camera.far / 4e5));
    S.pos.set(pos[0], pos[1] - Math.min(alt, 400), pos[2]);
    liveWorld(dt, site?.shown ? alt : Infinity);
    // clouds: the painted sky from below, the sheet from above, and the white in between
    const above = high - (H ?? 0), thick = 260 + 0.06 * Math.abs(H ?? 0); let mist = 0;
    deck.mesh.visible = false;
    if (H !== null) {
      const d = deck.u; d.uAt.value.set(pos[0] - up[0] * above, pos[1] - up[1] * above, pos[2] - up[2] * above, H);
      // the sun on top of the clouds has come through less air than the one on the ground
      const top = sunAtGroundJS(S.atm, sky.sunDir, S.spec.sun.color || [1, 1, 1], Math.exp(-Math.max(H, 0) / atmoU.uHs.value)), lit = smooth(-0.03, 0.06, sky.sunDir.y) * sky.state.alive * (S.ecl?.seen ?? 1) * SUN_I;
      d.uSunTop.value.setRGB(top[0] * lit, top[1] * lit, top[2] * lit); post?.volume?.mat.uniforms.uSunTop.value.copy(d.uSunTop.value);
      d.uReach.value = Math.min(1.2 * R, 1.3 * Math.sqrt(2 * R * Math.max(h, 1000) + h * h) + 1e4); d.uShow.value = smooth(0, 2.2 * thick, above); deck.mesh.visible = d.uShow.value > 0.01;
      deck.mesh.material.depthWrite = !!planet.cover && d.uShow.value > 0.99;     // (nothing is seen through it: the haze counts up to there)
      if (H > 0) mist = Math.exp(-((above / thick) ** 2)) * (planet.cover ? 1 : cur.round ? 0 : 0.15);
    }
    if (clouds) {
      const painted = h < 40000 ? clouds.more(alt < 4000 ? 8 : 3) : clouds.more(0), goal = !painted ? 0 : H === null ? smooth(26000, 9000, h) : 1 - smooth(-1.6 * thick, 0, above);
      cloudU.uCloudMix.value.z += (goal - cloudU.uCloudMix.value.z) * Math.min(1, dt * 5);
    }
    if (post) {
      if (post.volume) post.volume.on = cur.round && h < 90000 ? 1 - cloudU.uCloudMix.value.z : 0;
      const m = post.uniforms, g = H > 0 ? deck.u.uSunTop.value : atmoU.uSunG.value, a = atmoU.uSkyAmb.value, day = Math.max(0, sky.sunDir.y) / Math.PI;
      m.uFade.value = fade; m.uReach.value = camera.far * 0.45;
      const tint = planet.cover && S.spec.colors.haze || WHITE, most = Math.max(...tint, 0.01);
      m.uMist.value.set(0.9 * (g.r * day + a.r) * tint[0] / most, 0.9 * (g.g * day + a.g) * tint[1] / most, 0.9 * (g.b * day + a.b) * tint[2] / most, mist > 0.01 ? mist * 0.02 : 0);
    } else if (scene.fog) scene.fog.density = S.fogDensity * thin / (1 + h / 2500);
    air = airDensity(S.spec) * thin; S.starVis = Math.max(S.starVis, 1 - smooth(0.02, 0.4, thin));
    sky.update(dt, camera, S.starVis, (d) => { const [L, T] = bodyLight(d); return [L.map((v) => v * thin), T.map((v) => v ** thin)]; }, S.t);
  }

  // ---- flying low ----------------------------------------------------------------------------------------------------------
  const floorAt = (x, z) => { const w = S.hf.water === null || planet.gas ? null : S.hf.waterAt?.(x, z) ?? null, g = S.hf.H(x, z); return w === null ? g : Math.max(g, w); };
  // height of what is below a place: the ground or the water, and what stands on it there as far as it is known (roofs, woods)
  const under = (v) => { const u = unit(mul(back, v)), g = field.height(u), w = field.water(u), h = w === null ? g : Math.max(g, w); if (!site?.done || !cur?.scenery) return h; const p = cur.frame.at(u); return h + tall(p[0], p[2]); };
  // p: as in fly(); from the picture's camera to the ship in front of it, and back
  const canSkim = () => !!cur && !!planet && !planet.gas && !rise && !hand.flying && !hand.armed && alt < lf.doorOf(planet.R);
  function skim(p, speed) { if (lf.on || !canSkim()) return false; lf.begin({ pos: p.pos, quat: p.quat, speed, R: planet.R, ground: under, high: (v) => heightAbove(back, v) }); last[0] = NaN; if (cur.landing) cur.scenery = true; return true; }

  // gates along the valley or the river ahead (src/game/course.js), from where the ship is now
  function race(course) {
    if (!lf.on || !lf.course) return false; const s = lf.model.state;
    const probe = (U) => { const u = unit(mul(back, U)), g = field.height(u), w = field.water(u), wet = w !== null && w > g; return { h: wet ? w : g, wet }; }, base = (U, h) => { const r = h + 1 / Math.hypot(...mul(back, U)); return U.map((v) => v * r); };
    lf.course.begin(course, { from: { U: s.U, F: s.F }, R: planet.R, probe, base }); return true;
  }

  // ---- the last leg ------------------------------------------------------------------------------------------------------
  const seat = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 60 };
  function goal() {       // where the ship's window is once it stands
    if (site?.done) return cabin(seat, 0).pos;
    return seat.pos.set(cur.frame.x0, (planet.gas ? 0 : field.height(cur.frame.u0)) + cabin.high, cur.frame.z0);
  }
  const out = (speed, more) => ({ pos: cur.frame.fromFrame(pos), quat: q.clone().premultiply(qi.copy(qf).invert()), speed, ...more });
  // Moves the ship where that is needed. p: as in fly(), after the ship has gone `speed` m/s along its nose for dt;
  // hands: seconds since somebody steered. Returns { pos, quat, speed, landed? } or null.
  // (the platform on a gas giant hangs from a balloon: up there the way leads round it)
  const round = (g, a) => { if (planet.gas && site?.done) { const k = 1 + 1.6 * smooth(22, 42, a); g.x *= k; g.z *= k; } return g; };
  function guide(p, dt, speed) {
    if (!cur || !planet) return null;
    pose(p);
    if (rise) {     // lifting off: straight up, the nose coming up with it
      rise.t += dt; rise.v = Math.min(60, rise.v + (4 + rise.v * 0.6) * dt);
      if (rise.t > 1.5 && (p.hands < 0.3 || rise.t > 5)) { rise = null; return out(60); }
      pos[1] += rise.v * dt;
      if (planet.gas) { const g = round(goal(), pos[1] - goal().y); pos[0] += (g.x - pos[0]) * Math.min(1, 4 * dt); pos[2] += (g.z - pos[2]) * Math.min(1, 4 * dt); }
      lvl.setFromEuler(e.set(-0.06 + smooth(0.8, 4.5, rise.t), rise.yaw, 0, 'YXZ')); q.slerp(lvl, Math.min(1, dt * 6));
      return out(rise.v);
    }
    const free = () => {   // over any other ground: keep clear of it
      const h = heightOver(p.pos), lack = (planet.gas ? 60 : CLEAR) - h; if (lack <= 0) return null;
      for (let k = 0; k < 3; k++) pos[k] += up[k] * lack; return out(speed);
    };
    if (!cur.landing || cur.scenery || next) return free();
    if (hand.flying) {      // whoever wants to does it themselves (src/game)
      const down = hand.fly(dt); pos[0] = ship.position.x; pos[1] = ship.position.y + cabin.high; pos[2] = ship.position.z; if (!down) cur.yaw = hand.yaw;
      q.setFromEuler(e.set(-0.06, cur.yaw ?? 0, 0, 'YXZ')); return out(down ? 0 : hand.speed, { steers: true, landed: down });
    }
    const g = goal(), a = pos[1] - g.y; round(g, a); const dx = pos[0] - g.x, dz = pos[2] - g.z, off = Math.hypot(dx, dz), R = planet.R;
    if (p.throttle <= 0.02 || p.hands < 0.8 || (v3.y > 0.12 && steady < 0.2)) { steady = Math.max(0, steady - dt); return free(); }
    const far = cur.far0 && off > 1.2 * a + 300, take = cur.far0 ? 1 : smooth(Math.min(1400, 0.1 * R), Math.min(300, 0.03 * R), a); if (take <= 0) return null;
    if (hand.armed && site?.shown && a < 70) { cur.climb = true; }      // (too late for that: up again first)
    if (hand.armed && cur.climb) { if (a > 110) cur.climb = false; else { pos[1] += Math.min(28, 4 + a) * dt - v3.y * speed * dt; pos[0] -= v3.x * speed * dt; pos[2] -= v3.z * speed * dt; return out(speed, { steers: true }); } }
    if (hand.armed && site?.shown && a < hand.top - 15 && off < 70) {
      hand.begin([pos[0], pos[1] - cabin.high, pos[2]], vel, cur.yaw ?? cur.spec.view?.yaw ?? Math.atan2(-v3.x, -v3.z)); return out(speed, { steers: true });
    }
    // from here on the way leads to the pad, ever more upright
    steady = Math.min(1, steady + dt * take);
    const wait = (!site?.shown && a < Math.min(130, 0.012 * R + 40)) || (planet.gas && a < 105 && a > 25 && off > 5), sink = far ? -Math.max(0, Math.min(0.12 * off + 60 - a, 300 + 0.3 * a), 200 - heightOver(p.pos)) : wait ? 0 : Math.min(Math.abs(speed), Math.max(2.5, a * 0.7));
    // a long way to go: over the hills, as fast as is fitting for the height, and down only close to it
    const pace = 120 + 1.3 * a;
    cur.yaw ??= cur.spec.view?.yaw ?? Math.atan2(-v3.x, -v3.z);
    lvl.setFromEuler(far ? e.set(-0.4, Math.atan2(dx, dz), 0, 'YXZ') : e.set(-0.06 - 0.6 * smooth(15, 200, a), cur.yaw, 0, 'YXZ')); q.slerp(lvl, 1 - Math.exp(-dt * 2.4 * take));
    // (the ship has already gone along its nose for this picture: take back the part of it that is ours to decide)
    const own = speed * dt * take; pos[0] -= v3.x * own; pos[1] -= v3.y * own + sink * dt * take; pos[2] -= v3.z * own;
    const k = far ? Math.min(1, dt * pace / off) : 1 - Math.exp(-dt * take * Math.max(0.5, wait ? 1 : 2.2 * sink / Math.max(a, 1))); pos[0] -= (pos[0] - g.x) * k; pos[2] -= (pos[2] - g.z) * k;
    if (pos[1] <= g.y + 0.3) {
      pos[1] = g.y;
      if (off < 1.5 && site?.shown) { pos[0] = g.x; pos[2] = g.z; return out(0, { landed: true }); }
    }
    return out(far ? pace : Math.max(sink, 0), { steers: take > 0.05 });
  }

  function close() {
    hand.clear(); lf.end();
    drop(cur); drop(next); cur = next = null; tidy(); planOf(field)?.dispose(); if (S.world && !S.active) disposeWorld(); ground?.dispose(); blendRT?.dispose(); blendRT = null;
    if (deck) deck.mesh.visible = false;
    site = planet = field = ground = null; queue = []; fade = grown = 0; flying = false; alt = high = Infinity; rise = null; steady = 0; sheet = 0;
  }

  return {
    open, close, fly, guide, setPlace, heightOver,
    get planet() { return planet; }, get fade() { return flying ? fade : 1; }, get flying() { return flying; }, get alt() { return alt; },
    get air() { return flying && planet ? air : 0; },          // kg/m³ round the ship
    get landing() { return !!cur?.landing && !cur.scenery; }, hand, lowFlight: lf, get canLandByHand() { return !!cur?.landing && !cur.scenery && !lf.on && !rise && flying && !hand.flying; }, get rising() { return !!rise; }, get canFly() { return !!cur; }, get ready() { return !cur?.set || cur.set.ready; }, get there() { return !!cur; },
    get spec() { return cur?.spec; },
    get debug() { return { cur, next, site, field, queue, ground, steady, pos, deck, vel, cloudU }; },
    materials: () => [cur?.set?.material.userData.u, next?.set?.material.userData.u],
    draw() { render(); }, skim, canSkim, race, lower(m) { alt -= m; high -= m; last[0] = NaN; },
    get tooHigh() { return !!planet && alt > lf.ceilingOf(planet.R); },
    // the high mountains nearest to u: { summit, u: a place at its foot } or null (summits.js)
    mountain(p, u) { close(); open(p); loadAll(); const m = findMountain(field, u, (v) => { want(v, 20000); loadAll(); }); close(); return m; },
    // straight to the ground at u, without a flight: everything at once. Returns what enter() wants
    direct(p, u, { place = null, east = false } = {}) {
      close(); open(p); if (place) setPlace(place); u = plaza(u, 13) ?? (p.gas ? raftAt(u, p.R) : u); want(u, 20000); loadAll();
      if (!p.gas) ground.setPads([landingPad(field, u, !!place)]);
      cur = settle(u, { landing: true, east: east && field.local ? mul(p.globe, field.local.axes.e) : null }); cur.compiled = true;
      return cur.spec;
    },
    // the ship stands: one gets out
    touchdown(verdict = null) {
      flying = false; sheet = 1; S.pos.copy(S.spawn);
      if (cur.set) { cur.set.group.visible = false; cur.set.uniforms.uSink.value = 1; } deck.mesh.visible = false;
      for (const m of [S.world.terrain, S.world.water]) if (m) m.mesh.visible = true;
      arrive({ pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov }, verdict);
      return cur.spec;
    },
    // one has walked into another frame (travel.js); the ground as it is drawn from the air follows when it is needed
    reframe(frame) {
      if (!cur) return; cur.frame = frame; cur.stale = true;
      if (cur.far) { const v = cur.far = farView(frame, 0), u = cur.spec.ground.far; u.tFar.value = v.rt.texture; u.uFarM.value.copy(v.M); u.uFarO.value.copy(v.O); }
      cur.clouds = null; tidy();
    },
    // the map around, for wherever one gets to
    explore(u) { if (!planet) return; want(u, 20000); load(); },
    // before take-off: the ground as it is drawn from the air
    warm() {
      if (cur.stale) {
        cur.stale = false; cur.spec = S.spec; if (cur.set) { cur.set.dispose(); cur.set = drawn(cur.frame, S.spec, cur.spec.ground.far); cur.set.uniforms.uSink.value = 1; } dress(cur);
      }
      if (cur.height === null && !cur.clouds) dress(cur);
      if (!cur.set) return;
      if (!cur.set.group.parent) scene.add(cur.set.group); cur.set.group.visible = false;
      const t = () => { if (!cur?.set || flying) return; cur.set.update(ship.position.x, ship.position.z, 12); ground.tick(); if (!cur.set.ready) setTimeout(t, 30); }; t();
    },
    // off the ground; returns the pose the ship starts with (layer axes)
    liftoff() {
      const yaw = e.setFromQuaternion(camera.quaternion, 'YXZ').y, f = cur.frame;
      flying = true; fade = grown = 1; site = { done: true, shown: true, warm: true }; steady = 0; last[0] = NaN; sheet = 1; rise = { t: 0, v: 0, yaw };
      cabin(seat, yaw).pos.toArray(pos); q.copy(camera.quaternion);
      M.set(f.X[0], f.X[1], f.X[2], 0, f.Y[0], f.Y[1], f.Y[2], 0, f.Z[0], f.Z[1], f.Z[2], 0, 0, 0, 0, 1); qf.setFromRotationMatrix(M);
      return out(0);
    },
    // the simple picture has no composite of its own to fade: draw into a target, and lay that over what is there
    blend(draw) {
      const s = renderer.getDrawingBufferSize(new THREE.Vector2());
      blendRT ??= new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType });
      blendQuad ??= Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: null }, k: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D t; uniform float k; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(t, v).rgb, k);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })), { frustumCulled: false });
      if (blendRT.width !== s.x || blendRT.height !== s.y) blendRT.setSize(s.x, s.y);
      const before = renderer.getRenderTarget(); renderer.setRenderTarget(blendRT); draw(); renderer.setRenderTarget(before);
      blendQuad.material.uniforms.t.value = blendRT.texture; blendQuad.material.uniforms.k.value = fade; renderer.render(blendQuad, camera);
    },
  };
}
