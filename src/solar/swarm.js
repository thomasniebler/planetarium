// Picosatellite swarm as a layer of the solar-system scene: re-implementation of the clustering experiments from
// T. Niebler's diploma thesis "Clusteralgorithmen für Multisatellitensysteme" (Würzburg, 2011), plus a contact-plan
// aware algorithm and a no-clustering baseline. The satellites fly around the scene's Earth; while the layer is on,
// the Earth is drawn as a schematic globe with real coastlines and the simulated date runs through the test period.
// This module is loaded on demand (it pulls in SGP4 and the coastline data).
import * as THREE from 'three';
import { feature } from 'topojson-client';
import land from 'world-atlas/land-110m.json';
import { gstime } from 'satellite.js';
import { GROUND_STATIONS, GROUPS, PERIODS, START } from '../swarm/scenarios.js';
import { RE, Constellation, groundStationsEcf, lineOfSight } from '../swarm/orbits.js';
import { SwarmSim, summarize } from '../swarm/simulate.js';
import { lineChart } from '../swarm/chart.js';

const EARTH_KM = 6371;                                // the scene's Earth has this radius = 1 unit in the frame below
const K = 1 / EARTH_KM;
const OBLIQUITY = 23.43928 * Math.PI / 180;
const toFrame = (x, y, z, v) => v.set(x * K, z * K, -y * K); // ECI/ECF (z north) -> equatorial frame (y north)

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
  sessions: { label: 'Ground sessions used (cumulative)', get: (m) => m.sessions },
  delivered: { label: 'Data delivered to the ground, store & forward (kbit, cum.)', get: (m) => m.delivered },
  tpCum: { label: 'Throughput, thesis estimate (kbit, cumulative)', get: (m) => m.tpCum },
  tpMean: { label: 'Throughput, thesis estimate (kbit, running mean)', get: (m) => m.tpMean },
  links: { label: 'Ground links per snapshot', get: (m) => m.links },
  facs0: { label: 'Gap to optimal cluster count over Europe', get: (m) => m.facs[0] },
  facs1: { label: 'Gap to optimal cluster count over the USA', get: (m) => m.facs[1] },
  facs2: { label: 'Gap to optimal cluster count over East Asia', get: (m) => m.facs[2] },
  clusters: { label: 'Number of clusters', get: (m) => m.clusters },
  meanSize: { label: 'Mean cluster size', get: (m) => m.meanSize },
  sdSize: { label: 'Standard deviation of cluster sizes', get: (m) => m.sdSize },
  recl: { label: 'Reclusterings (cumulative)', get: (m) => m.recl },
  reass: { label: 'Reassignments (cumulative)', get: (m) => m.reass },
  unassigned: { label: 'Satellites without a cluster', get: (m) => m.unassigned },
  backlog: { label: 'Data still on board (kbit)', get: (m) => m.backlog },
};

// host: { scene, folder, labelRoot, query, getDateMs, setDateMs, setSpeedExp, setPaused, refreshGui, status }
export function createSwarmLayer(host) {
  const { scene, folder, labelRoot, query } = host;
  const params = {
    scenario: Number(query.get('scenario') ?? 3),
    period: query.get('period') === 'long' ? 'long' : 'short',
    link: query.get('range') ? 'range' : 'los',
    range: Number(query.get('range') ?? 1000),
    clusters: 5, genRate: 5, seed: 2011,
    algo: ALGO_KEYS.includes(query.get('algo')) ? query.get('algo') : 'NH',
    metric: query.get('metric') in METRICS ? query.get('metric') : 'sessions',
    orbits: true, follow: false,
    reroll: () => { params.seed = Math.floor(Math.random() * 1e6); rebuild(true); },
  };

  // --- everything lives in an equatorial frame centred on the Earth, one unit = one Earth radius ------------
  const frameGroup = new THREE.Group();
  frameGroup.rotation.x = -OBLIQUITY;                 // equatorial -> ecliptic (the scene's y axis is ecliptic north)
  frameGroup.visible = false;
  scene.add(frameGroup);
  const earth = new THREE.Group();                    // rotates with Greenwich sidereal time
  frameGroup.add(earth);
  const GLOBE = RE * K * 1.0005;
  earth.add(new THREE.Mesh(new THREE.SphereGeometry(GLOBE, 96, 48),
    new THREE.MeshStandardMaterial({ color: 0x1d4170, emissive: 0x0b1a30, roughness: 0.9, metalness: 0 })));
  const ecfPoint = (latDeg, lonDeg, r) => {
    const la = (latDeg * Math.PI) / 180, lo = (lonDeg * Math.PI) / 180;
    return new THREE.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
  };
  {
    const pts = [], r1 = GLOBE * 1.003, r0 = GLOBE * 1.0015;
    const rings = feature(land, land.objects.land).features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)).flat();
    for (const ring of rings) for (let i = 1; i < ring.length; i++) pts.push(ecfPoint(ring[i - 1][1], ring[i - 1][0], r1), ecfPoint(ring[i][1], ring[i][0], r1));
    earth.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x7fa6cf, transparent: true, opacity: 0.85 })));
    const grat = [];
    for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 3) grat.push(ecfPoint(lat, lon, r0), ecfPoint(lat, lon + 3, r0));
    for (let lon = -180; lon < 180; lon += 30) for (let lat = -87; lat < 87; lat += 3) grat.push(ecfPoint(lat, lon, r0), ecfPoint(lat + 3, lon, r0));
    earth.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(grat), new THREE.LineBasicMaterial({ color: 0x2b4a70, transparent: true, opacity: 0.35 })));
  }
  const gsPos = groundStationsEcf.map((g) => new THREE.Vector3(g.x * K, g.z * K, -g.y * K).multiplyScalar(1.006));
  earth.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(gsPos),
    new THREE.PointsMaterial({ color: 0xffe9a8, size: 7, sizeAttenuation: false, depthWrite: false })));

  // --- satellites, links, orbits ------------------------------------------------------------------------
  const disc = (stroke) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.beginPath(); x.arc(32, 32, 26, 0, 7);
    if (stroke) { x.strokeStyle = '#fff'; x.lineWidth = 7; x.stroke(); } else { x.fillStyle = '#fff'; x.fill(); }
    return new THREE.CanvasTexture(c);
  };
  const dot = disc(false), ring = disc(true);
  let satPts, headPts, memberLines, groundLines, orbitLines;
  const linkMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false });
  const groundMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9, depthWrite: false });
  const orbitMat = new THREE.LineBasicMaterial({ color: 0x5f7ea6, transparent: true, opacity: 0.22, depthWrite: false });
  function buildSatelliteObjects(n) {
    for (const o of [satPts, headPts, memberLines, groundLines, orbitLines]) if (o) { frameGroup.remove(o); o.geometry.dispose(); }
    const attr = (len) => new THREE.BufferAttribute(new Float32Array(len), 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(3 * n)); g.setAttribute('color', attr(3 * n));
    satPts = new THREE.Points(g, new THREE.PointsMaterial({ size: n > 20 ? 9 : 11, sizeAttenuation: false, vertexColors: true, map: dot, alphaTest: 0.5 }));
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', attr(3 * n));
    headPts = new THREE.Points(hg, new THREE.PointsMaterial({ size: 22, sizeAttenuation: false, color: 0xffffff, map: ring, transparent: true, depthWrite: false }));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', attr(6 * n)); lg.setAttribute('color', attr(6 * n));
    memberLines = new THREE.LineSegments(lg, linkMat);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', attr(6 * n * 4));
    groundLines = new THREE.LineSegments(gg, groundMat);
    const og = new THREE.BufferGeometry(); og.setAttribute('position', attr(n * 2 * 3 * 64));
    orbitLines = new THREE.LineSegments(og, orbitMat);
    for (const o of [orbitLines, memberLines, groundLines, satPts, headPts]) { o.frustumCulled = false; frameGroup.add(o); }
    satPts.renderOrder = 3; headPts.renderOrder = 4;
  }
  // cluster colours: golden-angle hues keyed by the head's index, so a cluster keeps its colour while it lives
  const clusterColor = (h, c) => c.setHSL(((h * 0.618034) % 1), 0.75, 0.62);

  // --- labels ----------------------------------------------------------------------------------------------
  const gsLabels = GROUND_STATIONS.map((s) => {
    const el = document.createElement('div'); el.className = 'label gs'; el.textContent = s.name; el.style.display = 'none';
    labelRoot.appendChild(el); return el;
  });
  let satLabels = [];
  function buildSatLabels(names) {
    satLabels.forEach((e) => e.remove());
    satLabels = names.map((nm) => { const el = document.createElement('div'); el.className = 'label sat'; el.textContent = nm; el.style.display = 'none'; labelRoot.appendChild(el); return el; });
  }
  const hideLabels = () => [...gsLabels, ...satLabels].forEach((el) => { el.style.display = 'none'; });

  // --- simulation state --------------------------------------------------------------------------------------
  let sim = null, results = { los: null, range: null }, active = false, firstView = true, saved = null;
  let k = 0, orbitsFor = -1, spread = 0;
  const per = () => PERIODS[params.period];
  const stepMs = () => per().stepMin * 60000;
  const cruise = () => Math.log10((3 * per().stepMin) / 1440);  // 3 snapshots per second, in days per second
  const jumpTo = (snap) => host.setDateMs(START + Math.max(0, Math.min(per().steps - 1, snap)) * stepMs());

  async function rebuild(newSim) {
    host.status('Computing orbits and clusters…');
    await new Promise((r) => setTimeout(r, 30));
    if (newSim || !sim) {
      sim = new SwarmSim({ scenario: params.scenario, period: params.period, seed: params.seed });
      buildSatelliteObjects(sim.n);
      buildSatLabels(sim.scenario.sats.map((s) => s.name));
      const start = query.has('k') && firstView ? Number(query.get('k')) : 0;
      jumpTo(start);
      host.setSpeedExp(cruise()); host.setPaused(false);
      // a compact swarm gets a close-up that follows it; a spread-out one is shown with the whole Earth
      const p = sim.con.positions(sim.times[Math.floor(start)]), c = new THREE.Vector3();
      for (let i = 0; i < sim.n; i++) c.add(toFrame(p[3 * i], p[3 * i + 1], p[3 * i + 2], tmp));
      c.divideScalar(sim.n);
      spread = 0;
      for (let i = 0; i < sim.n; i++) spread = Math.max(spread, toFrame(p[3 * i], p[3 * i + 1], p[3 * i + 2], tmp).distanceTo(c));
      if (firstView) params.follow = spread < 2000 * K;
      firstView = false;
      host.lookAtEarth(params.follow ? Math.max(0.12, spread * 3.5) : 4.2);
      host.refreshGui();
    }
    const opts = { nhClusters: params.clusters, genRate: params.genRate };
    results.los = sim.run({ ...opts, maxRange: null });
    results.range = sim.run({ ...opts, maxRange: params.range });
    orbitsFor = -1;
    updateChart(); updateTable();
    host.status('');
  }
  const current = () => results[params.link];

  // --- results card: chart + table ----------------------------------------------------------------------------
  const card = document.getElementById('results'), factsEl = document.getElementById('swarm-facts');
  const chartTitle = document.getElementById('chart-title'), tableEl = document.getElementById('table');
  const chart = lineChart(document.getElementById('chart'), {
    onPick: (key, snap) => {
      if (key) { params.algo = key; chart.setHighlight(key); updateTable(); }
      if (snap != null) { jumpTo(snap); host.setPaused(true); }
      host.refreshGui();
    },
  });
  const timeLabel = (snap) => {
    const min = snap * per().stepMin;
    return params.period === 'short' ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `day ${(min / 1440).toFixed(1)}`;
  };
  function updateChart() {
    const res = current(); if (!res) return;
    const M = METRICS[params.metric], n = per().steps, ticks = [];
    chartTitle.textContent = `${M.label} · per algorithm`;
    if (params.period === 'short') for (let h = 0; h <= 24; h += 4) ticks.push([Math.min(n - 1, (h * 60) / per().stepMin), `${h} h`]);
    else for (let d = 0; d <= 60; d += 10) ticks.push([Math.min(n - 1, (d * 24 * 60) / per().stepMin), `${d} d`]);
    chart.setData({
      n, ticks, xLabel: '', unit: '', xFormat: timeLabel,
      series: ALGO_KEYS.map((key) => ({ key, label: ALGO_STYLE[key].name, color: ALGO_STYLE[key].color, dash: ALGO_STYLE[key].dash, values: Array.from(M.get(res[key].metrics)) })),
    });
    chart.setHighlight(params.algo);
  }
  function updateTable() {
    if (!results.los) return;
    const a = summarize(results.los), b = summarize(results.range);
    const f0 = (x) => Math.round(x).toLocaleString('en');
    // a column's best value among the clustering algorithms; "kbit per session" only counts for algorithms that
    // deliver (nearly) all the data – fewer, fuller sessions are no merit if data is left behind
    const eligible = (rows, key) => {
      const top = Math.max(...rows.filter((r) => r.key !== 'NONE').map((r) => r.delivered));
      return rows.filter((r) => r.key !== 'NONE' && (key !== 'perSession' || r.delivered >= 0.95 * top));
    };
    const cols = [
      ['tpCum', 'Thesis through­put Σ (Mbit)', (x) => (x / 1000).toFixed(1), true],
      ['delivered', 'Delivered, S&amp;F (Mbit)', (x) => (x / 1000).toFixed(1), true],
      ['sessions', 'Ground sessions', f0, null],
      ['perSession', 'kbit per session', f0, true],
    ];
    const head = `<tr><th rowspan="2">Algorithm</th><th colspan="${cols.length}">Line of sight (as in 2011)</th><th colspan="${cols.length}">Range ≤ ${params.range} km</th></tr>
      <tr>${[...cols, ...cols].map((c) => `<th>${c[1]}</th>`).join('')}</tr>`;
    const body = a.map((r, i) => {
      const cell = (row, rows, [key, , f, mark]) => {
        const el = eligible(rows, key), top = Math.max(...el.map((x) => x[key]));
        return `<td class="${mark && el.includes(row) && f(row[key]) === f(top) ? 'best' : ''}">${f(row[key])}</td>`;
      };
      return `<tr class="${r.key === params.algo ? 'sel' : ''}"><th><i style="border-top:2px ${ALGO_STYLE[r.key].dash ? 'dashed' : 'solid'} ${ALGO_STYLE[r.key].color}"></i>${ALGO_STYLE[r.key].name}</th>
        ${cols.map((c) => cell(r, a, c)).join('')}${cols.map((c) => cell(b[i], b, c)).join('')}</tr>`;
    }).join('');
    tableEl.innerHTML = `<table><thead>${head}</thead><tbody>${body}</tbody></table>
      <p class="note">Bold: best clustering algorithm per column (baseline excluded). Fewer ground sessions for the same delivered data means less expensive ground contact. Store &amp; forward: every satellite produces ${params.genRate} bit/s, members hand their data to the head over the inter-satellite link, heads downlink 1200 bit/s for up to 10 min per snapshot.${params.period === 'long' ? ' With one snapshot every 8 h most passes are not sampled, so store-and-forward numbers are only indicative here.' : ''}</p>`;
  }
  function setTab(t) {
    document.getElementById('chart-wrap').hidden = t !== 'chart';
    tableEl.hidden = t !== 'table';
    document.getElementById('tab-chart').setAttribute('aria-selected', t === 'chart');
    document.getElementById('tab-table').setAttribute('aria-selected', t === 'table');
  }
  document.getElementById('tab-chart').addEventListener('click', () => setTab('chart'));
  document.getElementById('tab-table').addEventListener('click', () => setTab('table'));
  setTab(query.get('tab') === 'table' ? 'table' : 'chart');

  // --- GUI ---------------------------------------------------------------------------------------------------
  folder.add(params, 'scenario', { '1 – 13 real CubeSats, similar orbits': 1, '2 – 7 satellites, one launch': 2, '3 – 50 sats right after deployment': 3, '4 – 50 sats strung out': 4 })
    .name('Scenario').onChange(() => rebuild(true));
  folder.add(params, 'period', { 'Short: 1 day, every 8 min': 'short', 'Long: 2 months, every 8 h': 'long' }).name('Test period').onChange(() => rebuild(true));
  folder.add(params, 'reroll').name('New random orbits (3, 4)');
  folder.add(params, 'link', { 'Line of sight only (2011)': 'los', 'Limited range': 'range' }).name('Inter-satellite links').onChange(() => { updateChart(); updateTable(); });
  folder.add(params, 'range', 100, 5000, 50).name('Range (km)').onFinishChange(() => rebuild(false));
  folder.add(params, 'clusters', 2, 12, 1).name('NH / KP: clusters n').onFinishChange(() => rebuild(false));
  folder.add(params, 'genRate', 1, 100, 1).name('Data per satellite (bit/s)').onFinishChange(() => rebuild(false));
  folder.add(params, 'algo', Object.fromEntries(ALGO_KEYS.map((key) => [ALGO_STYLE[key].name, key]))).name('Show algorithm').onChange(() => { chart.setHighlight(params.algo); updateTable(); });
  folder.add(params, 'metric', Object.fromEntries(Object.entries(METRICS).map(([key, m]) => [m.label, key]))).name('Chart').onChange(updateChart);
  folder.add(params, 'orbits').name('Orbit tracks');
  folder.add(params, 'follow').name('Follow the swarm').onChange((v) => host.lookAtEarth(v ? Math.max(0.12, spread * 3.5) : 4.2));

  // --- per frame ---------------------------------------------------------------------------------------------
  let eciNow = null, pos = null, ng = 0, over = null, head = null, tick = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), col = new THREE.Color(), centre = new THREE.Vector3();
  function drawOrbits(t) { // one revolution ahead for every satellite, recomputed once per snapshot
    const n = sim.n, arr = orbitLines.geometry.attributes.position.array;
    const buf = new Float64Array(3 * n), prev = new Float32Array(3 * n);
    let o = 0;
    for (let s = 0; s < 64; s++) {
      sim.con.positions(t + (s / 63) * 98 * 60000, buf);
      for (let i = 0; i < n; i++) {
        toFrame(buf[3 * i], buf[3 * i + 1], buf[3 * i + 2], tmp);
        if (s > 0) { arr.set([prev[3 * i], prev[3 * i + 1], prev[3 * i + 2], tmp.x, tmp.y, tmp.z], o); o += 6; }
        prev[3 * i] = tmp.x; prev[3 * i + 1] = tmp.y; prev[3 * i + 2] = tmp.z;
      }
    }
    orbitLines.geometry.setDrawRange(0, o / 3);
    orbitLines.geometry.attributes.position.needsUpdate = true;
  }

  // Called before the scene is laid out: keeps the date inside the test period and moves the satellites.
  function step() {
    if (!active || !sim || !results.los) return false;
    const span = (per().steps - 1) * stepMs();
    let date = host.getDateMs();
    if (date < START - 1 || date > START + span + 1) { date = date < START ? START + span : START; host.setDateMs(date); }
    const kf = Math.max(0, Math.min(per().steps - 1, (date - START) / stepMs()));
    k = Math.floor(kf + 1e-6);
    // short period: positions move smoothly between snapshots; long period: positions at the snapshot time
    const t = params.period === 'short' ? date : sim.times[k];
    head = current()[params.algo].heads[k];
    const n = sim.n;
    earth.rotation.y = gstime(new Date(t));
    if (!eciNow || eciNow.length !== 3 * n) eciNow = new Float64Array(3 * n);
    const eci = sim.con.positions(t, eciNow);
    pos = satPts.geometry.attributes.position.array;
    const cols = satPts.geometry.attributes.color.array, hp = headPts.geometry.attributes.position.array;
    let nh = 0;
    centre.set(0, 0, 0);
    for (let i = 0; i < n; i++) {
      toFrame(eci[3 * i], eci[3 * i + 1], eci[3 * i + 2], tmp);
      pos.set([tmp.x, tmp.y, tmp.z], 3 * i); centre.add(tmp);
      if (head[i] >= 0) clusterColor(head[i], col); else col.set('#6b6b6b');
      cols.set([col.r, col.g, col.b], 3 * i);
      if (head[i] === i) { hp.set([tmp.x, tmp.y, tmp.z], 3 * nh); nh++; }
    }
    centre.divideScalar(n);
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

    const ecf = Constellation.toEcf(t, eci), ga = groundLines.geometry.attributes.position.array;
    ng = 0; over = [new Set(), new Set(), new Set()];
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
    return true;
  }

  // Where the camera should look, relative to the Earth's centre, in scene units (R = displayed Earth radius).
  function followOffset(R, out) {
    if (!active || !params.follow || !pos) return null;
    return out.copy(centre).applyEuler(frameGroup.rotation).multiplyScalar(R);
  }

  // Called after the scene is laid out: put the frame on the Earth, place labels, refresh the text.
  function place(earthPos, R, camera, labels, hasData) {
    frameGroup.visible = active;
    if (!active) return;
    frameGroup.position.copy(earthPos); frameGroup.scale.setScalar(R);
    frameGroup.updateMatrixWorld(true);
    if (!hasData) { hideLabels(); return; }
    const w = innerWidth, h = innerHeight, n = sim.n;
    const toCam = tmp2.copy(camera.position).sub(earthPos), camDist = toCam.length() / R;
    toCam.normalize();
    const put = (el, local, show) => {
      tmp.copy(local).applyMatrix4(frameGroup.matrixWorld);
      const facing = tmp.clone().sub(earthPos).normalize().dot(toCam);
      tmp.project(camera);
      const ok = show(facing) && tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
      el.style.display = ok ? '' : 'none';
      if (ok) el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-tmp.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
    };
    const local = new THREE.Vector3();
    gsLabels.forEach((el, s) => {
      local.copy(gsPos[s]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, earth.rotation.y);
      put(el, local, (facing) => labels && facing > 0.15 && camDist < 9);
    });
    satLabels.forEach((el, i) => {
      local.set(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
      put(el, local, (facing) => labels && n <= 13 && !(facing < -0.2 && local.length() < camDist));
    });
    if (tick-- <= 0) {
      tick = 8;
      chart.setCursor(k);
      const sizes = new Map(); let un = 0;
      for (let i = 0; i < n; i++) if (head[i] >= 0) sizes.set(head[i], (sizes.get(head[i]) || 0) + 1); else un++;
      const list = [...sizes.values()].sort((x, y) => y - x);
      factsEl.innerHTML = `<h2>${ALGO_STYLE[params.algo].name}</h2><table>
        <tr><td>Satellites</td><td>${n}${un ? ` (${un} without cluster)` : ''}</td></tr>
        <tr><td>Clusters</td><td>${sizes.size} · sizes ${list.length > 12 ? `${list.slice(0, 12).join(', ')}, …` : list.join(', ')}</td></tr>
        <tr><td>Heads over ${GROUPS.join(' / ')}</td><td>${over.map((s) => s.size).join(' / ')} (ideal 3 / 4 / 5)</td></tr>
        <tr><td>Ground links now</td><td>${ng}</td></tr>
      </table>`;
    }
  }

  return {
    params, step, followOffset, place, hideLabels,
    get active() { return active; },
    // the satellites, to pick one and fly to it: place k in Earth radii (the layer's axes), as they stand in this picture
    get count() { return active && pos && sim ? sim.n : 0; }, nameOf: (k) => sim?.scenario.sats[k]?.name ?? `Satellite ${k + 1}`,
    satAt: (k, out) => out.set(pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]).applyQuaternion(frameGroup.quaternion),
    get following() { return active && params.follow; },
    hud: () => (active && sim ? ` · snapshot ${k + 1} / ${per().steps} · ${timeLabel(k)} after start` : ''),
    stepSnapshot(d) { jumpTo(k + d); host.setPaused(true); },
    async enable() {
      if (active) return;
      active = true;
      saved = host.saveTime();
      card.hidden = false; factsEl.hidden = false;
      await rebuild(true);
    },
    disable() {
      if (!active) return;
      active = false;
      frameGroup.visible = false; card.hidden = true; factsEl.hidden = true;
      hideLabels();
      sim = null; results = { los: null, range: null }; pos = null;
      host.restoreTime(saved);
    },
  };
}
