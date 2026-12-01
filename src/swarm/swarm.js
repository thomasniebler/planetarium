// Picosatellite swarm scene: re-implementation of the clustering experiments from T. Niebler's diploma thesis
// "Clusteralgorithmen für Multisatellitensysteme" (Würzburg, 2011), plus a contact-plan aware algorithm and a
// no-clustering baseline.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { feature } from 'topojson-client';
import land from 'world-atlas/land-110m.json';
import { gstime, sunPos, jday } from 'satellite.js';
import { query, LOW, createRenderer, fpsMeter } from '../common/gfx.js';
import { backdrop } from '../galaxy/points.js';
import { GROUND_STATIONS, GROUPS, PERIODS, START } from './scenarios.js';
import { RE, Constellation, groundStationsEcf, lineOfSight } from './orbits.js';
import { SwarmSim, summarize } from './simulate.js';
import { lineChart } from './chart.js';

const K = 1 / 1000;                                   // scene units per km
const toScene = (x, y, z, v) => v.set(x * K, z * K, -y * K); // ECI/ECF (z north) -> scene (y up)

// fixed categorical order, validated for the dark panel surface; new algorithms carry a dash pattern too
const ALGO_STYLE = {
  NH: { color: '#3987e5', name: 'NH (thesis)' },
  BC: { color: '#d95926', name: 'BC' },
  WCA: { color: '#199e70', name: 'WCA' },
  PMW: { color: '#c98500', name: 'PMW' },
  KP: { color: '#d55181', name: 'KP – contact plan (new)', dash: [6, 4] },
  NONE: { color: '#0ca30c', name: 'No clustering (baseline)', dash: [2, 3] },
};
const ALGO_KEYS = Object.keys(ALGO_STYLE);

const METRICS = {
  sessions: { label: 'Ground sessions used (cumulative)', unit: 'sessions', get: (m) => m.sessions },
  delivered: { label: 'Data delivered to the ground, store & forward (kbit, cum.)', unit: 'kbit', get: (m) => m.delivered },
  tpCum: { label: 'Throughput, thesis estimate (kbit, cumulative)', unit: 'kbit', get: (m) => m.tpCum },
  tpMean: { label: 'Throughput, thesis estimate (kbit, running mean)', unit: 'kbit', get: (m) => m.tpMean },
  links: { label: 'Ground links per snapshot', unit: 'links', get: (m) => m.links },
  facs0: { label: 'Gap to optimal cluster count over Europe', unit: '|3 − heads|', get: (m) => m.facs[0] },
  facs1: { label: 'Gap to optimal cluster count over the USA', unit: '|4 − heads|', get: (m) => m.facs[1] },
  facs2: { label: 'Gap to optimal cluster count over East Asia', unit: '|5 − heads|', get: (m) => m.facs[2] },
  clusters: { label: 'Number of clusters', unit: 'clusters', get: (m) => m.clusters },
  meanSize: { label: 'Mean cluster size', unit: 'satellites', get: (m) => m.meanSize },
  sdSize: { label: 'Standard deviation of cluster sizes', unit: 'satellites', get: (m) => m.sdSize },
  recl: { label: 'Reclusterings (cumulative)', unit: 'count', get: (m) => m.recl },
  reass: { label: 'Reassignments (cumulative)', unit: 'count', get: (m) => m.reass },
  unassigned: { label: 'Satellites without a cluster', unit: 'satellites', get: (m) => m.unassigned },
  backlog: { label: 'Data still on board (kbit)', unit: 'kbit', get: (m) => m.backlog },
};

const params = {
  scenario: Number(query.get('scenario') ?? 3),
  period: query.get('period') === 'long' ? 'long' : 'short',
  link: query.get('range') ? 'range' : 'los',
  range: Number(query.get('range') ?? 1000),
  clusters: 5,
  genRate: 5,
  seed: 2011,
  algo: ALGO_KEYS.includes(query.get('algo')) ? query.get('algo') : 'NH',
  metric: query.get('metric') in METRICS ? query.get('metric') : 'sessions',
  playing: !query.has('paused'),
  speed: 3,
  orbits: true,
  follow: false,
  labels: true,
  reroll: () => { params.seed = Math.floor(Math.random() * 1e6); rebuild(true); },
};

// --- renderer ----------------------------------------------------------------------------------------
const renderer = createRenderer();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 1e4);
camera.position.set(9, 13, 24);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = RE * K * 1.15; controls.maxDistance = 200;
backdrop(scene, 2500, 4000);

const sun = new THREE.DirectionalLight(0xffffff, 2.2);
scene.add(sun, new THREE.AmbientLight(0x8899bb, 0.35));

// --- the Earth: dark globe, real coastlines, graticule; rotates with Greenwich sidereal time -------------
const earth = new THREE.Group();
scene.add(earth);
earth.add(new THREE.Mesh(new THREE.SphereGeometry(RE * K, 96, 48),
  new THREE.MeshStandardMaterial({ color: 0x1d4170, emissive: 0x0b1a30, roughness: 0.9, metalness: 0 })));
const ecfPoint = (latDeg, lonDeg, r = RE * K) => {
  const la = (latDeg * Math.PI) / 180, lo = (lonDeg * Math.PI) / 180;
  return new THREE.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
};
(() => {
  const pts = [];
  const rings = feature(land, land.objects.land).features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)).flat();
  for (const ring of rings) for (let i = 1; i < ring.length; i++) {
    pts.push(ecfPoint(ring[i - 1][1], ring[i - 1][0], RE * K * 1.002), ecfPoint(ring[i][1], ring[i][0], RE * K * 1.002));
  }
  earth.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x7fa6cf, transparent: true, opacity: 0.85 })));
  const grat = [];
  for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 3) grat.push(ecfPoint(lat, lon, RE * K * 1.001), ecfPoint(lat, lon + 3, RE * K * 1.001));
  for (let lon = -180; lon < 180; lon += 30) for (let lat = -87; lat < 87; lat += 3) grat.push(ecfPoint(lat, lon, RE * K * 1.001), ecfPoint(lat + 3, lon, RE * K * 1.001));
  earth.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(grat), new THREE.LineBasicMaterial({ color: 0x2b4a70, transparent: true, opacity: 0.35 })));
})();

// ground stations (in the rotating Earth frame)
const gsPos = groundStationsEcf.map((g) => new THREE.Vector3(g.x * K, g.z * K, -g.y * K).multiplyScalar(1.004));
{
  const geo = new THREE.BufferGeometry().setFromPoints(gsPos);
  earth.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe9a8, size: 7, sizeAttenuation: false, depthWrite: false })));
}

// --- satellites, links, orbits ---------------------------------------------------------------------------
const dot = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.fill();
  return new THREE.CanvasTexture(c);
})();
const ring = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.strokeStyle = '#fff'; x.lineWidth = 7; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.stroke();
  return new THREE.CanvasTexture(c);
})();
let satPts, headPts, memberLines, groundLines, orbitLines;
const linkMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false });
const groundMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9, depthWrite: false });
const orbitMat = new THREE.LineBasicMaterial({ color: 0x5f7ea6, transparent: true, opacity: 0.16, depthWrite: false });

function buildSatelliteObjects(n) {
  for (const o of [satPts, headPts, memberLines, groundLines, orbitLines]) if (o) { scene.remove(o); o.geometry.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
  satPts = new THREE.Points(g, new THREE.PointsMaterial({ size: n > 20 ? 9 : 11, sizeAttenuation: false, vertexColors: true, map: dot, alphaTest: 0.5 }));
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
  headPts = new THREE.Points(hg, new THREE.PointsMaterial({ size: 22, sizeAttenuation: false, color: 0xffffff, map: ring, transparent: true, depthWrite: false }));
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * n), 3));
  lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(6 * n), 3));
  memberLines = new THREE.LineSegments(lg, linkMat);
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * n * 4), 3));
  groundLines = new THREE.LineSegments(gg, groundMat);
  const og = new THREE.BufferGeometry();
  og.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3 * 64), 3));
  orbitLines = new THREE.LineSegments(og, orbitMat);
  for (const o of [orbitLines, memberLines, groundLines, satPts, headPts]) { o.frustumCulled = false; scene.add(o); }
  satPts.renderOrder = 3; headPts.renderOrder = 4;
}

// cluster colours: golden-angle hues keyed by the head's index, so a cluster keeps its colour while it lives
const clusterColor = (h, c) => c.setHSL(((h * 0.618034) % 1), 0.75, 0.62);

// --- labels ----------------------------------------------------------------------------------------------
const labelRoot = document.getElementById('labels');
const gsLabels = GROUND_STATIONS.map((s) => {
  const el = document.createElement('div'); el.className = 'label gs'; el.textContent = s.name;
  labelRoot.appendChild(el); return el;
});
let satLabels = [];
function buildSatLabels(names) {
  satLabels.forEach((e) => e.remove());
  satLabels = names.map((nm) => { const el = document.createElement('div'); el.className = 'label sat'; el.textContent = nm; labelRoot.appendChild(el); return el; });
}

// --- simulation state --------------------------------------------------------------------------------------
let sim = null, results = { los: null, range: null }, kf = 0;
const busy = document.getElementById('loading');

async function rebuild(newSim) {
  busy.textContent = 'Computing orbits and clusters…';
  busy.classList.remove('done');
  await new Promise((r) => setTimeout(r, 30));
  if (newSim || !sim) {
    sim = new SwarmSim({ scenario: params.scenario, period: params.period, seed: params.seed });
    buildSatelliteObjects(sim.n);
    buildSatLabels(sim.scenario.sats.map((s) => s.name));
    kf = query.has('k') && !rebuild.done ? Number(query.get('k')) : 0;
    if (!rebuild.done) { // first view: look at the swarm from above, slightly from the side
      const p = sim.con.positions(sim.times[Math.floor(kf)]);
      const c = new THREE.Vector3();
      for (let i = 0; i < sim.n; i++) c.add(toScene(p[3 * i], p[3 * i + 1], p[3 * i + 2], tmp));
      c.divideScalar(sim.n);
      let spread = 0;
      for (let i = 0; i < sim.n; i++) spread = Math.max(spread, toScene(p[3 * i], p[3 * i + 1], p[3 * i + 2], tmp).distanceTo(c));
      // a compact swarm gets a close-up that follows it; a spread-out one is shown with the whole Earth
      params.follow = spread < 2;
      const up = c.clone().normalize(), side = new THREE.Vector3(0, 1, 0).cross(up).normalize();
      if (params.follow) {
        controls.target.copy(c);
        camera.position.copy(c).add(up.multiplyScalar(1.3)).add(side.multiplyScalar(0.9));
      } else camera.position.copy(up.multiplyScalar(24).add(side.multiplyScalar(6)));
      gui.controllersRecursive().forEach((x) => x.updateDisplay());
      rebuild.done = true;
    }
  }
  const opts = { nhClusters: params.clusters, genRate: params.genRate };
  results.los = sim.run({ ...opts, maxRange: null });
  results.range = sim.run({ ...opts, maxRange: params.range });
  orbitsFor = -1;
  updateChart(); updateTable();
  busy.classList.add('done');
}
const current = () => results[params.link];

// --- results panel: chart + table ----------------------------------------------------------------------------
const chartTitle = document.getElementById('chart-title');
const chart = lineChart(document.getElementById('chart'), {
  onPick: (key, k) => {
    if (key) { params.algo = key; gui.controllersRecursive().forEach((c) => c.updateDisplay()); chart.setHighlight(key); updateTable(); }
    if (k != null) { kf = k; params.playing = false; gui.controllersRecursive().forEach((c) => c.updateDisplay()); }
  },
});
function updateChart() {
  const res = current(); if (!res) return;
  const M = METRICS[params.metric], per = PERIODS[params.period];
  chartTitle.textContent = `${M.label} · per algorithm`;
  const n = per.steps;
  const ticks = [];
  if (params.period === 'short') for (let h = 0; h <= 24; h += 4) ticks.push([Math.min(n - 1, (h * 60) / per.stepMin), `${h} h`]);
  else for (let d = 0; d <= 60; d += 10) ticks.push([Math.min(n - 1, (d * 24 * 60) / per.stepMin), `${d} d`]);
  chart.setData({
    n, ticks, xLabel: '', unit: '',
    xFormat: (k) => timeLabel(k),
    series: ALGO_KEYS.map((key) => ({ key, label: ALGO_STYLE[key].name, color: ALGO_STYLE[key].color, dash: ALGO_STYLE[key].dash, values: Array.from(M.get(res[key].metrics)) })),
  });
  chart.setHighlight(params.algo);
}
function timeLabel(k) {
  const per = PERIODS[params.period], min = k * per.stepMin;
  return params.period === 'short' ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `day ${(min / 1440).toFixed(1)}`;
}

const tableEl = document.getElementById('table');
function updateTable() {
  if (!results.los) return;
  const a = summarize(results.los), b = summarize(results.range);
  const f0 = (x) => Math.round(x).toLocaleString('en'), f1 = (x) => x.toFixed(1);
  // a column's best value among the clustering algorithms; "kbit per session" only counts for algorithms that
  // deliver (nearly) all the data – fewer, fuller sessions are no merit if data is left behind
  const eligible = (rows, key) => {
    const top = Math.max(...rows.filter((r) => r.key !== 'NONE').map((r) => r.delivered));
    return rows.filter((r) => r.key !== 'NONE' && (key !== 'perSession' || r.delivered >= 0.95 * top));
  };
  // [key, header, format, "best" = max (true) / not marked (null)]
  const cols = [
    ['tpCum', 'Thesis through­put Σ (Mbit)', (x) => (x / 1000).toFixed(1), true],
    ['delivered', 'Delivered, S&amp;F (Mbit)', (x) => (x / 1000).toFixed(1), true],
    ['sessions', 'Ground sessions', f0, null],
    ['perSession', 'kbit per session', f0, true],
  ];
  const head = `<tr><th rowspan="2">Algorithm</th><th colspan="${cols.length}">Line of sight (as in 2011)</th><th colspan="${cols.length}">Range ≤ ${params.range} km</th></tr>
    <tr>${[...cols, ...cols].map((c) => `<th>${c[1]}</th>`).join('')}</tr>`;
  const body = a.map((r, i) => {
    const r2 = b[i];
    const cell = (row, rows, [key, , f, mark]) => {
      const el = eligible(rows, key), top = Math.max(...el.map((r) => r[key]));
      const isBest = mark && el.includes(row) && f(row[key]) === f(top);
      return `<td class="${isBest ? 'best' : ''}">${f(row[key])}</td>`;
    };
    return `<tr class="${r.key === params.algo ? 'sel' : ''}"><th><i style="border-top:2px ${ALGO_STYLE[r.key].dash ? 'dashed' : 'solid'} ${ALGO_STYLE[r.key].color}"></i>${ALGO_STYLE[r.key].name}</th>
      ${cols.map((c) => cell(r, a, c)).join('')}${cols.map((c) => cell(r2, b, c)).join('')}</tr>`;
  }).join('');
  tableEl.innerHTML = `<table><thead>${head}</thead><tbody>${body}</tbody></table>
    <p class="note">Bold: best clustering algorithm per column (baseline excluded). Fewer ground sessions for the same delivered data means less expensive ground contact. Store &amp; forward: every satellite produces ${params.genRate} bit/s, members hand their data to the head over the inter-satellite link, heads downlink 1200 bit/s for up to 10 min per snapshot.${params.period === 'long' ? ' With one snapshot every 8 h most passes are not sampled, so store-and-forward numbers are only indicative here.' : ''}</p>`;
}
document.getElementById('tab-chart').addEventListener('click', () => setTab('chart'));
document.getElementById('tab-table').addEventListener('click', () => setTab('table'));
function setTab(t) {
  document.getElementById('chart-wrap').hidden = t !== 'chart';
  tableEl.hidden = t !== 'table';
  document.getElementById('tab-chart').setAttribute('aria-selected', t === 'chart');
  document.getElementById('tab-table').setAttribute('aria-selected', t === 'table');
}

// --- GUI ---------------------------------------------------------------------------------------------------
const gui = new GUI({ title: 'Satellite swarm' });
const fScen = gui.addFolder('Scenario');
fScen.add(params, 'scenario', { '1 – 13 real CubeSats, similar orbits': 1, '2 – 7 satellites, one launch': 2, '3 – 50 sats right after deployment': 3, '4 – 50 sats strung out': 4 })
  .name('Scenario').onChange(() => rebuild(true));
fScen.add(params, 'period', { 'Short: 1 day, every 8 min': 'short', 'Long: 2 months, every 8 h': 'long' }).name('Test period').onChange(() => rebuild(true));
fScen.add(params, 'reroll').name('New random orbits (3, 4)');
const fNet = gui.addFolder('Network');
fNet.add(params, 'link', { 'Line of sight only (2011)': 'los', 'Limited range': 'range' }).name('Inter-satellite links').onChange(() => { updateChart(); updateTable(); });
fNet.add(params, 'range', 100, 5000, 50).name('Range (km)').onFinishChange(() => rebuild(false));
fNet.add(params, 'clusters', 2, 12, 1).name('NH / KP: clusters n').onFinishChange(() => rebuild(false));
fNet.add(params, 'genRate', 1, 100, 1).name('Data per satellite (bit/s)').onFinishChange(() => rebuild(false));
const fView = gui.addFolder('View');
fView.add(params, 'algo', Object.fromEntries(ALGO_KEYS.map((k) => [ALGO_STYLE[k].name, k]))).name('Show algorithm').onChange(() => { chart.setHighlight(params.algo); updateTable(); });
fView.add(params, 'metric', Object.fromEntries(Object.entries(METRICS).map(([k, m]) => [m.label, k]))).name('Chart').onChange(updateChart);
fView.add(params, 'playing').name('Play');
fView.add(params, 'speed', 0.5, 20, 0.5).name('Snapshots per second');
fView.add(params, 'orbits').name('Orbit tracks');
fView.add(params, 'follow').name('Follow the swarm').onChange((v) => { if (!v) { camera.position.sub(controls.target); controls.target.set(0, 0, 0); camera.position.setLength(24); } });
fView.add(params, 'labels').name('Labels').onChange((v) => { labelRoot.style.display = v ? '' : 'none'; });
if (innerWidth < 700) gui.close();

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { params.playing = !params.playing; e.preventDefault(); }
  else if (e.key === 'ArrowRight') { kf = Math.min(PERIODS[params.period].steps - 1, Math.floor(kf) + 1); params.playing = false; }
  else if (e.key === 'ArrowLeft') { kf = Math.max(0, Math.ceil(kf) - 1); params.playing = false; }
  else return;
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
});
// shift the picture up so the Earth is not hidden behind the results panel
function fitView() {
  camera.aspect = innerWidth / innerHeight;
  camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.13, innerWidth, innerHeight);
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', fitView);
fitView();

// --- per-frame drawing ---------------------------------------------------------------------------------------
let eciNow = null;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), col = new THREE.Color();
let orbitsFor = -1;
const timeEl = document.getElementById('date'), subEl = document.getElementById('speed'), infoEl = document.getElementById('facts');
const meter = fpsMeter();

function drawOrbits(t) {
  // one revolution ahead for every satellite, recomputed once per snapshot
  const n = sim.n, arr = orbitLines.geometry.attributes.position.array;
  const buf = new Float64Array(3 * n), prev = new Float32Array(3 * n);
  let o = 0;
  for (let s = 0; s < 64; s++) {
    sim.con.positions(t + (s / 63) * 98 * 60000, buf);
    for (let i = 0; i < n; i++) {
      toScene(buf[3 * i], buf[3 * i + 1], buf[3 * i + 2], tmp);
      if (s > 0) { arr.set([prev[3 * i], prev[3 * i + 1], prev[3 * i + 2], tmp.x, tmp.y, tmp.z], o); o += 6; }
      prev[3 * i] = tmp.x; prev[3 * i + 1] = tmp.y; prev[3 * i + 2] = tmp.z;
    }
  }
  orbitLines.geometry.setDrawRange(0, o / 3);
  orbitLines.geometry.attributes.position.needsUpdate = true;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - (frame.last ?? now); frame.last = now;
  meter.tick(raw);
  const dt = Math.min(raw / 1000, 0.1);
  if (!sim || !results.los) { renderer.render(scene, camera); return; }
  const per = PERIODS[params.period], steps = per.steps;
  if (params.playing) { kf += dt * params.speed; if (kf >= steps - 1) kf = 0; }
  const k = Math.min(steps - 1, Math.floor(kf));
  // short period: positions move smoothly between snapshots; long period: positions at the snapshot time
  const t = params.period === 'short' ? START + kf * per.stepMin * 60000 : sim.times[k];
  const res = current()[params.algo], head = res.heads[k], n = sim.n;

  earth.rotation.y = gstime(new Date(t));
  const sp = sunPos(jday(new Date(t))).rsun; // ECI, AU
  sun.position.set(sp[0], sp[2], -sp[1]).normalize().multiplyScalar(50);

  if (!eciNow || eciNow.length !== 3 * n) eciNow = new Float64Array(3 * n);
  const eci = sim.con.positions(t, eciNow);
  const pos = satPts.geometry.attributes.position.array, cols = satPts.geometry.attributes.color.array;
  const hp = headPts.geometry.attributes.position.array;
  let nh = 0;
  for (let i = 0; i < n; i++) {
    toScene(eci[3 * i], eci[3 * i + 1], eci[3 * i + 2], tmp);
    pos.set([tmp.x, tmp.y, tmp.z], 3 * i);
    if (head[i] >= 0) clusterColor(head[i], col); else col.set('#6b6b6b');
    cols.set([col.r, col.g, col.b], 3 * i);
    if (head[i] === i) { hp.set([tmp.x, tmp.y, tmp.z], 3 * nh); nh++; }
  }
  satPts.geometry.attributes.position.needsUpdate = true; satPts.geometry.attributes.color.needsUpdate = true;
  headPts.geometry.setDrawRange(0, nh); headPts.geometry.attributes.position.needsUpdate = true;

  // member -> head links (drawn while the link geometrically exists) and head -> ground station links
  const maxRange = params.link === 'range' ? params.range : null;
  const la = memberLines.geometry.attributes.position.array, lc = memberLines.geometry.attributes.color.array;
  let nl = 0;
  for (let i = 0; i < n; i++) {
    const h = head[i];
    if (h < 0 || h === i) continue;
    const d = Math.hypot(eci[3 * i] - eci[3 * h], eci[3 * i + 1] - eci[3 * h + 1], eci[3 * i + 2] - eci[3 * h + 2]);
    if (!lineOfSight(eci, i, h) || (maxRange != null && d > maxRange)) continue;
    clusterColor(h, col);
    la.set([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], pos[3 * h], pos[3 * h + 1], pos[3 * h + 2]], 6 * nl);
    lc.set([col.r, col.g, col.b, col.r, col.g, col.b], 6 * nl);
    nl++;
  }
  memberLines.geometry.setDrawRange(0, 2 * nl);
  memberLines.geometry.attributes.position.needsUpdate = true; memberLines.geometry.attributes.color.needsUpdate = true;

  const ecf = Constellation.toEcf(t, eci);
  const ga = groundLines.geometry.attributes.position.array;
  let ng = 0;
  const over = [new Set(), new Set(), new Set()];
  for (let i = 0; i < n; i++) {
    if (head[i] !== i) continue;
    for (let s = 0; s < groundStationsEcf.length; s++) {
      const g = groundStationsEcf[s];
      const dx = ecf[3 * i] - g.x, dy = ecf[3 * i + 1] - g.y, dz = ecf[3 * i + 2] - g.z;
      if (dx * g.up[0] + dy * g.up[1] + dz * g.up[2] < 0) continue;
      over[g.group].add(i);
      if (6 * ng + 6 > ga.length) continue;
      tmp.copy(gsPos[s]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, earth.rotation.y);
      ga.set([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], tmp.x, tmp.y, tmp.z], 6 * ng);
      ng++;
    }
  }
  groundLines.geometry.setDrawRange(0, 2 * ng);
  groundLines.geometry.attributes.position.needsUpdate = true;

  if (params.orbits && orbitsFor !== k) { drawOrbits(sim.times[k]); orbitsFor = k; }
  orbitLines.visible = params.orbits;

  if (params.follow) { // keep the swarm's centre where the camera looks
    tmp.set(0, 0, 0);
    for (let i = 0; i < n; i++) { tmp.x += pos[3 * i]; tmp.y += pos[3 * i + 1]; tmp.z += pos[3 * i + 2]; }
    tmp.divideScalar(n).sub(controls.target);
    controls.target.add(tmp); camera.position.add(tmp);
  }
  controls.update();
  renderer.render(scene, camera);

  // labels
  if (params.labels) {
    const w = innerWidth, hgt = innerHeight, camDir = tmp2.copy(camera.position).normalize();
    gsLabels.forEach((el, s) => {
      tmp.copy(gsPos[s]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, earth.rotation.y);
      const facing = tmp.clone().normalize().dot(camDir) > 0.15;
      place(el, tmp, w, hgt, facing && camera.position.length() < 40);
    });
    satLabels.forEach((el, i) => {
      tmp.set(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
      const hidden = tmp.clone().normalize().dot(camDir) < -0.2 && tmp.length() < camera.position.length();
      place(el, tmp, w, hgt, n <= 13 && !hidden);
    });
  }

  if ((frame.tick = (frame.tick ?? 0) - 1) <= 0) {
    frame.tick = 8;
    chart.setCursor(k);
    const d = new Date(t);
    timeEl.textContent = `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    subEl.textContent = `snapshot ${k + 1} / ${steps} · ${timeLabel(k)} after start · ${params.playing ? `${params.speed} snapshots/s` : 'paused'} · ${meter.fps.toFixed(0)} fps`;
    const sizes = new Map(); let un = 0;
    for (let i = 0; i < n; i++) if (head[i] >= 0) sizes.set(head[i], (sizes.get(head[i]) || 0) + 1); else un++;
    infoEl.innerHTML = `<h2>${ALGO_STYLE[params.algo].name}</h2><table>
      <tr><td>Satellites</td><td>${n}${un ? ` (${un} without cluster)` : ''}</td></tr>
      <tr><td>Clusters</td><td>${sizes.size} · sizes ${sizeList([...sizes.values()])}</td></tr>
      <tr><td>Heads over ${GROUPS.join(' / ')}</td><td>${over.map((s) => s.size).join(' / ')} (ideal 3 / 4 / 5)</td></tr>
      <tr><td>Ground links now</td><td>${ng}</td></tr>
    </table>`;
  }
}
const sizeList = (v) => { v.sort((a, b) => b - a); return v.length > 12 ? `${v.slice(0, 12).join(', ')}, …` : v.join(', '); };
function place(el, v, w, h, show) {
  tmp.copy(v).project(camera);
  const ok = show && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
  el.style.display = ok ? '' : 'none';
  if (ok) el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-tmp.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
}

window.__stats = () => ({ fps: meter.fps, n: sim?.n, k: Math.floor(kf), LOW });
setTab(query.get('tab') === 'table' ? 'table' : 'chart');
rebuild(true);
requestAnimationFrame(frame);
