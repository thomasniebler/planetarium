// The S-stars: young, hot stars that race around Sagittarius A* on tight ellipses. Their orbits weighed the black
// hole (Nobel Prize 2020). Orbital elements from Gillessen et al. 2017 (ApJ 837, 30), rounded; the time of
// closest approach anchors each star where it really is today. They run on their own clock here (a year per
// second), or nothing would move: S2 needs 16 years for one turn.
//
// Drawn in a group of its own whose matrix puts it at the hole, so the positions inside stay precise: a whole
// orbit of S2 is a thousandth of a parsec, eight kiloparsecs from the Milky Way's centre in scene units.
import * as THREE from 'three';
import { EQ2SCENE } from './skymath.js';
import { SGR_A } from './blackhole.js';

const AU_PC = 1 / 206264.806;
const R0 = 8200; // pc: one arcsecond at the Galactic centre is 8200 AU
// name, a (arcsec), e, i, Ω, ω (degrees), year of closest approach
export const S_STARS = [
  ['S2', 0.1255, 0.884, 134.18, 226.94, 65.51, 2018.38],
  ['S1', 0.595, 0.556, 119.14, 342.04, 122.3, 2001.8],
  ['S8', 0.405, 0.803, 74.37, 315.43, 346.7, 1983.64],
  ['S12', 0.299, 0.888, 33.56, 230.1, 317.9, 1995.59],
  ['S13', 0.264, 0.425, 24.7, 74.5, 245.2, 2004.86],
  ['S14', 0.225, 0.976, 100.59, 226.38, 334.59, 2000.12],
  ['S38', 0.1416, 0.818, 171.1, 101.06, 17.99, 2003.19],
  ['S55', 0.1078, 0.721, 150.1, 325.5, 331.5, 2009.31],
  ['S4', 0.357, 0.391, 80.33, 258.84, 290.8, 1957.4],
  ['S9', 0.2724, 0.644, 82.41, 156.6, 150.6, 1976.71],
];
const RAD = Math.PI / 180;

// position (AU) in the sky frame at the hole: [north, east, away from us], `year` as a decimal year
export function sStarPosition([, aAs, e, i, O, w, tp], year) {
  const a = aAs * R0, P = Math.pow(a, 1.5) / Math.sqrt(SGR_A.massSun);   // Kepler: years, AU, solar masses
  let M = (2 * Math.PI * (year - tp)) / P;
  M = ((M % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  let E = e < 0.8 ? M : Math.PI * Math.sign(M);
  for (let k = 0; k < 60; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)), r = a * (1 - e * Math.cos(E));
  const u = nu + w * RAD, ci = Math.cos(i * RAD), si = Math.sin(i * RAD), cO = Math.cos(O * RAD), sO = Math.sin(O * RAD);
  return { pos: [r * (cO * Math.cos(u) - sO * Math.sin(u) * ci), r * (sO * Math.cos(u) + cO * Math.sin(u) * ci), r * Math.sin(u) * si], P, a };
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createSStars({ scene, sgr }) {
  // the sky frame at Sgr A*, equatorial
  const los = sgr.local.map((x) => x / sgr.distPc), ra = Math.atan2(los[1], los[0]), dec = Math.asin(los[2]);
  const east = [-Math.sin(ra), Math.cos(ra), 0], north = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)];
  const toEq = (p) => [0, 1, 2].map((k) => (p[0] * north[k] + p[1] * east[k] + p[2] * los[k]) * AU_PC); // AU in sky frame -> pc
  const E = EQ2SCENE;
  const group = new THREE.Group();
  group.matrixAutoUpdate = false; group.visible = false; // no renderOrder here: on a group it would put the orbits in front of the black hole
  scene.add(group);

  const lines = S_STARS.map((el) => {
    const { P } = sStarPosition(el, 2000), pts = [];
    for (let k = 0; k < 256; k++) pts.push(...toEq(sStarPosition(el, el[6] + (P * k) / 256).pos));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const line = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: el[0] === 'S2' ? 0x9fd0ff : 0x6f8fb8, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    line.frustumCulled = false; line.renderOrder = 6; group.add(line);
    return line;
  });
  const dotGeo = new THREE.BufferGeometry(); dotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * S_STARS.length), 3));
  const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({ color: 0xcfe2ff, size: 7, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(200,220,255,0.6)'); gr.addColorStop(1, 'rgba(160,190,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() }));
  dots.frustumCulled = false; dots.renderOrder = 7; group.add(dots);

  const nowYear = () => 1970 + Date.now() / 3.15576e10;
  const state = { year: nowYear(), shown: 0 };
  const labels = S_STARS.map((el) => ({ kind: 'planet', name: el[0], color: '#bcd6ff', local: [0, 0, 0], prio: el[0] === 'S2' ? 20 : 40 }));
  return {
    state,
    reset() { state.year = nowYear(); },
    // camera distance from the hole decides: the orbits show from a tenth of a parsec in
    update({ holeWorld, camera, fade, dt, running }) {
      const dPc = camera.position.distanceTo(holeWorld) * 1000;
      const f = fade * (1 - smooth(0.05, 0.3, dPc));
      state.shown = f;
      group.visible = f > 0.003;
      if (!group.visible) return [];
      if (running) state.year += dt;
      group.matrix.set(
        E[0][0] * 1e-3, E[0][1] * 1e-3, E[0][2] * 1e-3, holeWorld.x,
        E[1][0] * 1e-3, E[1][1] * 1e-3, E[1][2] * 1e-3, holeWorld.y,
        E[2][0] * 1e-3, E[2][1] * 1e-3, E[2][2] * 1e-3, holeWorld.z, 0, 0, 0, 1);
      group.matrixWorldNeedsUpdate = true;
      lines.forEach((l, k) => { l.material.opacity = (k === 0 ? 0.55 : 0.3) * f; });
      dots.material.opacity = f;
      const arr = dotGeo.attributes.position.array;
      S_STARS.forEach((el, k) => {
        const p = toEq(sStarPosition(el, state.year).pos);
        arr.set(p, 3 * k);
        labels[k].local = p.map((x, j) => x + sgr.local[j]);
      });
      dotGeo.attributes.position.needsUpdate = true;
      return f > 0.3 ? labels : [];
    },
  };
}
