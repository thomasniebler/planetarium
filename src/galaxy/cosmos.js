// The universe at large: galaxies and quasars with measured redshifts from the Sloan Digital Sky Survey, placed at
// their distances (comoving, i.e. where they are today), and the cosmic microwave background as the wall around
// everything we can see. Built by tools/sky/build-cosmos.py; loaded only when the camera leaves the Local Group.
//
// The survey looked at about a third of the sky, away from the Milky Way's dust. South of −25° measured galaxies of the
// 6dF Galaxy Survey join in (south.js, a file of its own, can be switched off). The empty directions are not
// empty: nobody has measured there with these surveys. The fan-like stripes pointing at us ("fingers of God") are
// also not real structures: a redshift measures speed as well as distance, and galaxies racing around inside a
// cluster get smeared along the line of sight.
import * as THREE from 'three';
import { REL_GLSL } from './relativity.js';
import { EQ2SCENE, eqDir } from './skymath.js';
import { OFF, comoving, readSouth } from './south.js';

const ASSETS = `${import.meta.env.BASE_URL}sky/`;
const additive = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

// Landmarks of the nearby universe: [name, RA, Dec, distance in Mpc, what it is, a note]
export const LANDMARKS = [
  ['Virgo Cluster', 187.7, 12.4, 16.5, 'Galaxy cluster', 'The nearest big cluster: about 1,500 galaxies. The Local Group sits at the edge of its supercluster.'],
  ['Fornax Cluster', 54.6, -35.5, 19, 'Galaxy cluster', ''],
  ['Perseus Cluster', 49.95, 41.51, 73, 'Galaxy cluster', 'One of the most massive objects nearby, full of gas at tens of millions of degrees.'],
  ['Coma Cluster', 194.95, 27.98, 99, 'Galaxy cluster', 'More than a thousand galaxies. Fritz Zwicky found the first signs of dark matter here in 1933.'],
  ['Hercules Cluster', 241.3, 17.75, 155, 'Galaxy cluster', ''],
  ['Shapley Supercluster', 202.0, -31.0, 200, 'Supercluster', 'The largest concentration of galaxies nearby. The Sloan survey did not look here, the 6dF survey did: with “Southern galaxies” on, the dots are measured, without it they are invented.'],
  ['Boötes Void', 218.5, 46.0, 215, 'Void', 'A nearly empty bubble 330 million light-years across.'],
  ['Sloan Great Wall', 195.0, 2.0, 310, 'Wall of galaxies', 'A chain of galaxy clusters 1.4 billion light-years long, found in this survey in 2003.'],
];

export function createCosmos({ scene, sky, rel, low = false }) {
  const E = EQ2SCENE;
  let loading = null, data = null;
  const group = new THREE.Group(); group.visible = false; scene.add(group);

  const dots = (color, sizeKpc) => new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1000 }, uMin: { value: 1.3 }, uSize: { value: sizeKpc }, uGain: { value: 1 }, uGrow: { value: 1 }, uFar2: { value: 1e12 }, uCol: { value: new THREE.Color(...color) }, ...rel },
    vertexShader: /* glsl */ `uniform float uScale, uMin, uSize, uGain, uGrow, uFar2; varying float vA; ${REL_GLSL}
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D);
        gl_Position = projectionMatrix * mv;
        float px = uSize * uGrow * uScale / max(length(mv.xyz), 1e-3);
        vA = uGain * (px < uMin ? px * px / (uMin * uMin) : 1.0);    // smaller than a pixel: dimmer instead, so crowds add up correctly
        // an 8-bit picture cannot add up contributions of less than 1/255: below a floor, draw only a matching
        // share of the galaxies at the floor brightness instead (which share is fixed by each one's position)
        if (vA < 0.16) { if (fract(sin(dot(position, vec3(12.9898, 78.233, 37.719))) * 43758.5453) > vA / 0.16) vA = 0.0; else vA = 0.16; }
        if (dot(position, position) > uFar2) vA = 0.0;                // beyond the chosen redshift
        gl_PointSize = clamp(px, uMin, 28.0);
        if (vA < 0.0008 || mv.z > 0.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
      }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d2 = dot(c, c) * 4.0; if (d2 > 1.0) discard; gl_FragColor = vec4(uCol * min(vA, 1.5) * exp(-d2 * 3.0), 1.0); }',
    ...additive,
  });
  // the microwave background: a sphere around us, at the distance its light has come from
  const wall = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uOpacity: { value: 0 }, ...rel },
    vertexShader: `varying vec3 vD; ${REL_GLSL} void main(){ vD = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform sampler2D map; uniform float uOpacity; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD);                                    // scene axes -> Galactic: x to the centre, y = -z(scene), north = y(scene)
        float l = atan(-d.z, d.x), b = asin(clamp(d.y, -1.0, 1.0));
        gl_FragColor = vec4(texture2D(map, vec2(0.5 - l / 6.28318530718, 0.5 + b / 3.14159265359)).rgb * uOpacity, 1.0);
      }`,
    side: THREE.DoubleSide, ...additive,
  }));
  wall.matrixAutoUpdate = false; wall.frustumCulled = false; wall.renderOrder = -20; wall.visible = false; scene.add(wall);

  let gal = null, qso = null, south = null, southPts = null, southLoading = null, namesLoading = null, asking = null, end2 = null;      // end2: the square of the cutoff's distance in the file's units, null: no cutoff (0 is one)
  const get = (file, as) => fetch(`${ASSETS}${file}`).then((r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r[as](); });
  // The southern galaxies on their own: if they do not come, the Sloan sky is as it was. They are few and stand in the order
  // of their redshift, so all of them are drawn on every device, and a cutoff takes the front part of the list
  async function loadSouth() {
    const [meta, raw] = await Promise.all([get('south.json', 'json'), get('south.bin', 'arrayBuffer')]), s = readSouth(raw, meta), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(s.place, 3));
    const p = new THREE.Points(g, dots([1.0, 0.84, 0.72], 70)); p.frustumCulled = false; p.matrixAutoUpdate = false; p.unit = meta.unitMpc * 1000; p.renderOrder = 1; group.add(p);
    south = s; southPts = p; state.southern = 'ready'; state.counts6df = s.n; cutoff();
  }
  // catalogue names and what a card shows: a second file, first asked for when the dots are there
  const loadNames = () => (namesLoading ??= wantSouth().then(() => south && get('south-ids.bin', 'arrayBuffer').then((b) => south.addNames(b))).catch((e) => { console.error('names of the southern galaxies failed to load', e); namesLoading = null; }));
  const wantSouth = () => (southLoading ??= loadSouth().catch((e) => { console.error('southern galaxies failed to load', e); state.southern = 'failed'; }));
  const inSouth = () => state.south && !!south;
  // where the shown part ends: exactly by the redshift in the southern list, by the distance that goes with it in the Sloan file
  function cutoff() {
    const all = state.maxZ >= OFF; end2 = all || !data ? null : (comoving(data.cosmology)(state.maxZ) / data.galaxies.unitMpc) ** 2;
    if (gal) gal.material.uniforms.uFar2.value = end2 ?? 1e12;
    if (southPts) southPts.geometry.setDrawRange(0, south.upTo(state.maxZ));
  }
  async function load() {
    const [meta, raw] = await Promise.all([
      fetch(`${ASSETS}cosmos.json`).then((r) => { if (!r.ok) throw new Error(`cosmos.json: ${r.status}`); return r.json(); }),
      fetch(`${ASSETS}cosmos.bin`).then((r) => { if (!r.ok) throw new Error(`cosmos.bin: ${r.status}`); return r.arrayBuffer(); }),
    ]);
    const mk = (offset, n, unitMpc, mat, keep) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(raw, offset, 3 * n), 3));
      g.setDrawRange(0, Math.floor(n * keep));                      // the file is in random order: any part of it is a fair sample
      const p = new THREE.Points(g, mat); p.frustumCulled = false; p.matrixAutoUpdate = false; p.unit = unitMpc * 1000; group.add(p);
      return p;
    };
    gal = mk(0, meta.galaxies.n, meta.galaxies.unitMpc, dots([1.0, 0.9, 0.78], 70), low ? 0.35 : 1);
    qso = mk(6 * meta.galaxies.n, meta.quasars.n, meta.quasars.unitMpc, dots([0.62, 0.7, 1.0], 900), low ? 0.5 : 1);
    gal.renderOrder = 1; qso.renderOrder = 1;
    new THREE.TextureLoader().load(`${ASSETS}cmb.jpg`, (t) => { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; wall.material.uniforms.map.value = t; });
    data = meta; cutoff();
    state.counts = { galaxies: meta.galaxies.n, quasars: meta.quasars.n, inSurvey: meta.inSurvey };
    state.wallKpc = meta.cmbMpc * 1000;
  }
  // names for the big structures; they join the catalogue at once, so they can be flown to before the survey has loaded
  sky.addItems(LANDMARKS.map(([name, ra, dec, mpc, type, note], k) => ({ kind: 'web', name, local: eqDir(ra, dec).map((x) => x * mpc * 1e6), distPc: mpc * 1e6,
    prio: 40 + k, type, note, col: [0.75, 0.82, 1.0], flightPc: mpc * 1e6 * 0.55 })), ' (cluster)');

  // south, maxZ: what the visitor has chosen; southern: 'waiting', 'ready' or 'failed'
  const state = { loaded: false, counts: null, wallKpc: 1.39e7, south: true, maxZ: OFF, southern: 'waiting' };
  // the single galaxies (G; S: southern) and quasars (Q), for picking one and flying to it: places in parsecs from the Sun
  const set = (kind) => (kind === 'G' ? gal : kind === 'Q' ? qso : kind === 'S' ? southPts : null);
  // those one can meet now: [list, how many of it, the name of the i-th]
  const met = () => [[gal, gal?.geometry.drawRange.count, (i) => `SDSS G${i}`], ...(inSouth() && south.named ? [[southPts, southPts.geometry.drawRange.count, south.name]] : [])];
  const sweepNow = { list: 0, i: 0, best: null, d: Infinity };
  return {
    state,
    place(kind, i) { const p = set(kind), a = p?.geometry.attributes.position; if (!a || !(i >= 0 && i < a.count)) return null; if (p.away?.i === i) return p.away.at.map((x) => x * p.unit * 1000); return [0, 1, 2].map((k) => a.array[3 * i + k] * p.unit * 1000); },
    // everything that is drawn now, for picking.js
    sources: () => (group.visible ? [['G', gal, 1.5], ...(end2 !== null ? [] : [['Q', qso, 3]]), ...(inSouth() && south.named ? [['S', southPts, 1.5]] : [])].map(([kind, p, more]) => { const a = p.geometry.attributes.position.array, u = p.unit * 1000;
      return { n: p.geometry.drawRange.count, at: (i, q) => { q[0] = a[3 * i] * u; q[1] = a[3 * i + 1] * u; q[2] = a[3 * i + 2] * u; }, cost: (i, d) => (kind === 'G' && end2 !== null && a[3 * i] ** 2 + a[3 * i + 1] ** 2 + a[3 * i + 2] ** 2 > end2 ? null : more + 1.5 * Math.log10(1 + d / 1e7)), key: (i) => (kind === 'S' ? south.name(i) : `SDSS ${kind}${i}`) }; }) : []),
    // the galaxy of the surveys nearest to a place, no further off than `most`: at once, or a slice of the lists per picture (scan)
    nearest(at, most = 15e6) {
      let best = null, bd = most; if (!gal) return null;
      for (const [p, , key] of met()) { const a = p.geometry.attributes.position.array, n = p === southPts ? p.geometry.drawRange.count : a.length / 3, u = p.unit * 1000, q = at.map((x) => x / u);
        for (let i = 0; i < n; i++) { const d2 = (a[3 * i] - q[0]) ** 2 + (a[3 * i + 1] - q[1]) ** 2 + (a[3 * i + 2] - q[2]) ** 2; if (d2 < (bd / u) ** 2) { bd = Math.sqrt(d2) * u; best = key(i); } } }
      return best === null ? null : { key: best, d: bd };
    },
    scan(at) {
      if (!gal || !group.visible) return null;
      const s = sweepNow, lists = met(); if (s.list >= lists.length) { s.list = 0; s.i = 0; }
      const [p, n, key] = lists[s.list], a = p.geometry.attributes.position.array, u = p.unit * 1000, x = at[0] / u, y = at[1] / u, z = at[2] / u, end = Math.min(n, s.i + 40000), lim = p === gal && end2 !== null ? end2 : Infinity;
      for (; s.i < end; s.i++) { const i = 3 * s.i, d = (a[i] - x) ** 2 + (a[i + 1] - y) ** 2 + (a[i + 2] - z) ** 2; if (d * u * u < s.d && (lim === Infinity || a[i] ** 2 + a[i + 1] ** 2 + a[i + 2] ** 2 <= lim)) { s.d = d * u * u; s.best = key(s.i); } }
      if (s.i < n) return null;
      s.i = 0; if (++s.list < lists.length) return null;
      let out = s.best === null ? null : { key: s.best, d: Math.sqrt(s.d) }; s.list = 0; s.best = null; s.d = Infinity;
      for (const [q, , name] of lists) if (q.away) { const v = q.unit * 1000, h = Math.hypot(...q.away.at.map((c, k) => c * v - at[k])); if (!out || h < out.d) out = { key: name(q.away.i), d: h }; }
      return out;
    },
    // a dot steps aside while its galaxy is drawn close up (it takes the place of its neighbour in the list); returns the way back
    hide(kind, i) {
      const p = set(kind), a = p?.geometry.attributes.position; if (!a || p.away) return () => {};
      const put = (v) => { a.array.set(v, 3 * i); a.clearUpdateRanges(); a.addUpdateRange(3 * i, 3); a.needsUpdate = true; }, j = i ? i - 1 : 1;
      p.away = { i, at: [...a.array.subarray(3 * i, 3 * i + 3)] }; put(a.array.slice(3 * j, 3 * j + 3));
      return () => { put(p.away.at); p.away = null; };
    },
    // the southern galaxies: a place in their list by catalogue name (-1: none, or not loaded yet), what the catalogue says about one
    southIndex: (name) => south?.find(name) ?? -1, southEntry: (i) => south?.entry(i) ?? null,
    // both surveys with all names, for whoever has to have them now
    async all() { await this.ensure(); await loadNames(); },
    // starts loading the names; `then` is called once they are there, but not if they were already
    whenNamed(then) { if (south?.named) return; if (!asking) loadNames().then(() => { const ask = asking; asking = null; if (south?.named) ask?.(); }); asking = then; },
    // choose what is shown: { south: true or false, maxZ: redshift up to which (0.25: everything) }
    choose({ south: on, maxZ } = {}) { if (typeof on === 'boolean') state.south = on; if (Number.isFinite(maxZ)) state.maxZ = Math.max(0, Math.min(OFF, maxZ)); cutoff(); },
    // plain data for scripts. cone: { ra, dec, deg }: the southern galaxies shown in that direction, straight from the catalogue
    tell(cone) {
      const on = inSouth(), shown = on ? southPts.geometry.drawRange.count : 0;
      return { south: state.south, maxZ: state.maxZ, loaded: state.loaded, southern: state.southern, sdss: state.counts?.galaxies ?? 0, sixdf: { all: south?.n ?? 0, shown },
        ...(cone && { cone, measured: true, galaxies: on ? south.cone(cone, state.maxZ).map(south.entry) : [] }) };
    },
    ensure() { loading ??= load().then(() => { state.loaded = true; }).catch((e) => { console.error('galaxy survey failed to load', e); }); return loading; },
    // z: how far the clock has been turned back (redshift); fade: 0 hides everything
    update({ sunWorld, camera, fade, show, pxScale, pixelRatio, brightness, z }) {
      const d = camera.position.distanceTo(sunWorld);               // kpc
      if (!state.loaded) { if (show && (d > 2500 || z > 0)) this.ensure(); return state; }
      const far = Math.min(1, Math.max(0, (d - 1500) / 6000));      // inside the Local Group the survey steps aside
      const on = show && fade > 0.002 && far > 0 && z < 1150;
      group.visible = on;
      if (on) {
        qso.visible = end2 === null; if (state.south) { wantSouth(); if (south && !south.named) loadNames(); } if (southPts) southPts.visible = state.south;
        for (const p of southPts ? [gal, qso, southPts] : [gal, qso]) {
          const s = p.unit;
          p.matrix.set(E[0][0] * s, E[0][1] * s, E[0][2] * s, sunWorld.x, E[1][0] * s, E[1][1] * s, E[1][2] * s, sunWorld.y, E[2][0] * s, E[2][1] * s, E[2][2] * s, sunWorld.z, 0, 0, 0, 1);
          p.matrixWorldNeedsUpdate = true;
          const u = p.material.uniforms;
          u.uScale.value = pxScale; u.uMin.value = 1.3 * pixelRatio; u.uGrow.value = 1 + z;
        }
        // from further out more galaxies share a pixel and each is dimmer: lift the exposure, as a camera would
        const expo = Math.min(4000, Math.max(1, Math.pow(d / 2.5e5, 1.7))) * fade * far * (0.5 + brightness);
        const born = (zz, a, b) => 1 - Math.min(1, Math.max(0, (zz - a) / (b - a)));   // going back, galaxies have not formed yet
        gal.material.uniforms.uGain.value = 1.6 * expo * born(z, 5, 14) / Math.pow(1 + z, 1.2);
        if (southPts) southPts.material.uniforms.uGain.value = 4 * gal.material.uniforms.uGain.value;      // (a survey of bright galaxies only, a tenth as many: each has to carry more)
        qso.material.uniforms.uGain.value = 0.05 * Math.min(40000, Math.max(1, Math.pow(d / 2.5e5, 2.2))) * fade * far * (0.5 + brightness) * born(z, 5, 10) / Math.pow(1 + z, 1.2);
      }
      const R = state.wallKpc;
      wall.visible = show && fade > 0.002 && d > 2e4 && !!wall.material.uniforms.map.value && z < 0.5;
      if (wall.visible) {
        wall.matrix.set(R, 0, 0, sunWorld.x, 0, R, 0, sunWorld.y, 0, 0, R, sunWorld.z, 0, 0, 0, 1); wall.matrixWorldNeedsUpdate = true;
        // faint from inside, a glowing ball from outside
        wall.material.uniforms.uOpacity.value = fade * (0.5 + brightness) * (d > R ? 0.5 : 0.025 + 0.3 * Math.pow(Math.min(1, d / R), 1.5)) * Math.min(1, (d - 2e4) / 2e5) * (1 - z / 0.5);
      }
      return state;
    },
  };
}
