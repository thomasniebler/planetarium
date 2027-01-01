// Meteor showers as a layer of the solar-system scene: every stream of the IMO 2026 visual list is a conic through
// the point of Earth's orbit where the shower peaks, with illustrative particles drifting along it. One shower or all
// 37 at once. A small sky chart shows where the radiants stand for an observer on Earth at the simulated time.
import * as THREE from 'three';
import { showers } from '../meteors/catalog.mjs';
import { DEG, horizontal, isActive, earthDistance, nextPeak, streamOrbit, sunEquatorial, wrap } from '../meteors/model.mjs';

const SEG = 240;                                  // line segments per stream
const noise = (i, j) => { const a = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return a - Math.floor(a); };
const camsUrl = (id) => `https://www.meteorshowers.org/view/iau-${id}`;
const pad3 = (id) => String(id).padStart(3, '0');

export function createMeteorLayer({ scene, gui, labelRoot, U, LOW, query, getDateMs, setDateMs, refreshGui }) {
  const list = [...showers].sort((a, b) => a.name.localeCompare(b.name));
  const byId = new Map(list.map((s) => [s.id, s]));
  const PER = LOW ? 220 : 520;                    // particles per stream
  const startId = Number(query.get('iau'));
  const params = {
    show: ['one', 'all'].includes(query.get('meteors')) ? query.get('meteors') : query.has('iau') ? 'one' : 'none',
    shower: byId.has(startId) ? startId : 7,      // Perseids
    iau: '',
    sky: query.has('sky'),
    latitude: Number(query.get('lat') ?? 49.7878),
    longitude: Number(query.get('lon') ?? 9.9361),
    peak: () => { setDateMs(nextPeak(byId.get(params.shower), getDateMs())); },
  };

  // --- geometry: all streams in two draw calls, heliocentric ecliptic AU -> scene units ---------------
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const streams = list.map((s, k) => {
    const orbit = streamOrbit(s), scale = earthDistance(s.lon + 180);
    const color = new THREE.Color().setHSL((k * 0.618034) % 1, 0.7, 0.66);
    const at = (angle, out, o) => { const p = orbit.at(angle); out[o] = p[0] * scale * U; out[o + 1] = p[2] * scale * U; out[o + 2] = -p[1] * scale * U; };
    const hit = new THREE.Vector3(orbit.r[0] * scale * U, orbit.r[2] * scale * U, -orbit.r[1] * scale * U);
    return { s, k, orbit, scale, color, at, hit, rate: Math.sqrt(orbit.p) * (2 * Math.PI / 365.25), active: false };
  });
  const linePos = new Float32Array(streams.length * SEG * 6), lineCol = new Float32Array(streams.length * SEG * 6);
  const a = [0, 0, 0], b = [0, 0, 0];
  streams.forEach((st, k) => {
    for (let i = 0; i < SEG; i++) {
      st.at((2 * i / SEG - 1) * st.orbit.maxAngle, a, 0); st.at((2 * (i + 1) / SEG - 1) * st.orbit.maxAngle, b, 0);
      const o = (k * SEG + i) * 6;
      linePos.set(a, o); linePos.set(b, o + 3);
      for (let v = 0; v < 2; v++) lineCol.set([st.color.r, st.color.g, st.color.b], o + 3 * v);
    }
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
  // the selected stream again, brighter, so it stands out among all the others
  const selGeo = new THREE.BufferGeometry();
  selGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 6), 3));
  const selLine = new THREE.LineSegments(selGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));

  const N = streams.length * PER;
  const pPos = new Float32Array(N * 3), pCol = new Float32Array(N * 3);
  const phase = new Float32Array(N), jit = new Float32Array(N * 3), speed = new Float32Array(N);
  for (let k = 0; k < streams.length; k++) for (let i = 0; i < PER; i++) {
    const q = k * PER + i, c = streams[k].color, bright = noise(q, 1);
    phase[q] = noise(q, 5); speed[q] = 0.8 + 0.4 * bright;
    jit.set([noise(q, 3) - 0.5, noise(q, 7) - 0.5, noise(q, 9) - 0.5], q * 3);
    const f = 0.35 + 0.65 * bright;
    pCol.set([c.r * f, c.g * f, c.b * f], q * 3);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: LOW ? 2 : 2.4, sizeAttenuation: false, vertexColors: true,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  for (const o of [lines, selLine, points]) { o.frustumCulled = false; group.add(o); }

  // --- labels: one per stream, at the point where it meets Earth's orbit --------------------------------
  streams.forEach((st) => {
    const el = document.createElement('div');
    el.className = 'label meteor';
    el.innerHTML = `<i style="background:#${st.color.getHexString()}"></i>${st.s.name}`;
    el.style.display = 'none';
    el.addEventListener('click', () => select(st.s.id));
    labelRoot.appendChild(el);
    st.label = el;
  });

  // --- cards: facts about the selected shower, and the sky chart ------------------------------------------
  const card = document.getElementById('meteor-card'), skyCard = document.getElementById('sky-card');
  const skyCanvas = skyCard.querySelector('canvas'), skyStatus = document.getElementById('sky-status'), sky = skyCanvas.getContext('2d');
  let activeText = '';
  function renderCard() {
    const s = byId.get(params.shower);
    card.innerHTML = `<h3>${params.show === 'all' ? `All ${list.length} showers · ` : ''}${s.name}</h3>
      <div>IAU ${pad3(s.id)} ${s.code} · active ${s.activity} · ${s.speed} km/s</div>
      <div>Radiant RA ${s.ra}° · Dec ${s.dec > 0 ? '+' : ''}${s.dec}° · peak at solar longitude ${s.lon}°</div>
      <div id="meteor-active">${activeText}</div>
      <p class="note">Illustrative streams from the nominal radiant and speed in the <a href="https://www.imo.net/files/meteor-shower/cal2026.pdf#page=25" target="_blank" rel="noopener">IMO 2026 calendar</a>
      (International Meteor Organization, <a href="https://www.imo.net/" target="_blank" rel="noopener">www.imo.net</a>). Particles are simulated and predict no meteor counts.
      Measured orbits: <a href="${camsUrl(s.id)}" target="_blank" rel="noopener">CAMS viewer ↗</a></p>`;
  }

  function select(id) {
    if (!byId.has(id)) return false;
    params.shower = id;
    if (params.show === 'none') params.show = 'one';
    apply();
    return true;
  }
  let selK = 0, selFilled = -1;
  const details = [], place = [];      // controls that only matter while a shower, or the sky chart, is shown
  const showDetails = () => { const on = params.show !== 'none'; details.forEach((c) => c.show(on)); place.forEach((c) => c.show(on && params.sky)); };
  function apply() {
    selK = streams.findIndex((st) => st.s.id === params.shower);
    group.visible = params.show !== 'none';
    lines.visible = params.show === 'all';
    card.hidden = params.show === 'none';
    skyCard.hidden = params.show === 'none' || !params.sky;
    if (selFilled !== selK) {
      selGeo.attributes.position.array.set(linePos.subarray(selK * SEG * 6, (selK + 1) * SEG * 6));
      selGeo.attributes.position.needsUpdate = true; selFilled = selK;
    }
    if (params.show === 'all') pGeo.setDrawRange(0, N); else pGeo.setDrawRange(selK * PER, PER);
    streams.forEach((st, k) => { st.label.classList.toggle('focus', k === selK); if (params.show === 'none') st.label.style.display = 'none'; });
    renderCard();
    showDetails();
    refreshGui();
    const u = new URL(location.href);
    if (params.show === 'none') { u.searchParams.delete('meteors'); u.searchParams.delete('iau'); }
    else { u.searchParams.set('meteors', params.show); u.searchParams.set('iau', params.shower); }
    if (location.protocol !== 'file:') history.replaceState(null, '', u.href);
    skyTick = 0;
  }

  // --- GUI ------------------------------------------------------------------------------------------------
  const f = gui.addFolder('Meteor showers');
  f.add(params, 'show', { 'Hidden': 'none', 'One shower': 'one', 'All showers at once': 'all' }).name('Show').onChange(apply);
  f.add(params, 'shower', Object.fromEntries(list.map((s) => [`${s.name} · ${s.code}`, s.id]))).name('Shower').onChange((id) => select(id));
  const iauCtrl = f.add(params, 'iau').name('Find IAU number').onFinishChange((v) => {
    const id = Number(String(v).trim());
    if (!v) return;
    if (select(id)) { params.iau = ''; } else { params.iau = `${v} – not in catalog`; }
    iauCtrl.updateDisplay();
  });
  const peakCtl = f.add(params, 'peak').name('Jump to the next peak');
  details.push(peakCtl, f.add(params, 'sky').name('Sky chart from Earth').onChange(apply));
  place.push(f.add(params, 'latitude', -90, 90, 0.01).name('Observer latitude'), f.add(params, 'longitude', -180, 180, 0.01).name('Observer longitude'));
  showDetails();
  if (params.show === 'none') f.close();

  // --- sky chart ------------------------------------------------------------------------------------------
  let skyTick = 0;
  function drawSky(dateMs, sunLon, t) {
    const dpr = Math.min(devicePixelRatio || 1, 2), size = skyCanvas.clientWidth || 240;
    if (skyCanvas.width !== Math.round(size * dpr)) { skyCanvas.width = skyCanvas.height = Math.round(size * dpr); }
    sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.clearRect(0, 0, size, size);
    const c = size / 2, R = size / 2 - 16;
    const polar = (az, alt) => { const r = R * (90 - alt) / 90; return [c + Math.sin(az * DEG) * r, c - Math.cos(az * DEG) * r]; };
    const se = sunEquatorial(sunLon), sun = horizontal(se.ra, se.dec, params.latitude, params.longitude, dateMs);
    const dark = sun.alt < -12 ? 1 : sun.alt < 0 ? 0.6 : 0.25;
    sky.fillStyle = sun.alt >= 0 ? '#16324f' : sun.alt > -12 ? '#0c1830' : '#05070f';
    sky.beginPath(); sky.arc(c, c, R, 0, 7); sky.fill();
    sky.lineWidth = 1; sky.strokeStyle = 'rgba(168,204,236,.26)';
    for (const r of [R, R * 2 / 3, R / 3]) { sky.beginPath(); sky.arc(c, c, r, 0, 7); sky.stroke(); }
    sky.font = '11px system-ui, sans-serif'; sky.textAlign = 'center'; sky.textBaseline = 'middle'; sky.fillStyle = '#9fb0c8';
    for (const [az, mark] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) { const [x, y] = polar(az, -8); sky.fillText(mark, x, y); }
    if (sun.alt > 0) { const [x, y] = polar(sun.az, sun.alt); sky.fillStyle = '#ffd27a'; sky.beginPath(); sky.arc(x, y, 6, 0, 7); sky.fill(); }
    sky.save(); sky.beginPath(); sky.arc(c, c, R, 0, 7); sky.clip();
    const sel = streams[selK], shown = params.show === 'all' ? streams : [sel];
    let selH = null;
    for (const st of shown) {
      const h = horizontal(st.s.ra, st.s.dec, params.latitude, params.longitude, dateMs);
      if (st === sel) selH = h;
      if (h.alt < 0) continue;
      const [x, y] = polar(h.az, h.alt), css = `#${st.color.getHexString()}`;
      if (st === sel || st.active) { // streaks diverge from the radiant; they are not a predicted rate
        const count = st === sel ? 14 : 5;
        for (let i = 0; i < count; i++) {
          const ang = noise(i, 14 + st.k) * Math.PI * 2, ph = wrap(noise(i, 15 + st.k) + t * 0.52, 1);
          const r = R * (0.15 + ph * 1.3), len = R * (0.05 + noise(i, 17) * 0.12), dx = Math.cos(ang), dy = Math.sin(ang);
          const g = sky.createLinearGradient(x + dx * (r - len), y + dy * (r - len), x + dx * r, y + dy * r);
          g.addColorStop(0, 'rgba(226,237,255,0)'); g.addColorStop(1, `rgba(226,237,255,${0.85 * dark})`);
          sky.strokeStyle = g; sky.lineWidth = 1.2;
          sky.beginPath(); sky.moveTo(x + dx * (r - len), y + dy * (r - len)); sky.lineTo(x + dx * r, y + dy * r); sky.stroke();
        }
      }
      sky.fillStyle = css; sky.beginPath(); sky.arc(x, y, st === sel ? 4.5 : 3, 0, 7); sky.fill();
      if (st === sel || (st.active && shown.length > 1)) {
        sky.fillStyle = st === sel ? '#fff' : '#c8c2f2'; sky.textAlign = x > c ? 'right' : 'left';
        sky.fillText(st.s.name, x + (x > c ? -8 : 8), y - 8);
      }
    }
    sky.restore();
    const light = sun.alt >= 0 ? 'daylight' : sun.alt > -12 ? 'twilight' : 'dark sky';
    skyStatus.textContent = `${sel.s.name} radiant ${Math.round(Math.abs(selH.alt))}° ${selH.alt >= 0 ? 'above' : 'below'} the horizon, azimuth ${Math.round(selH.az)}° · Sun ${Math.round(Math.abs(sun.alt))}° ${sun.alt >= 0 ? 'up' : 'down'} (${light})`;
  }

  // --- per frame ------------------------------------------------------------------------------------------
  const v = new THREE.Vector3();
  let activeTick = 0;
  // sunRel: the Sun relative to the scene origin · simDays: simulated time · real: seconds of wall clock
  function update({ sunRel, simDays, real, dateMs, sunLon, camera, labels }) {
    if (params.show === 'none') return;
    group.position.copy(sunRel);
    const from = params.show === 'all' ? 0 : selK, to = params.show === 'all' ? streams.length : selK + 1;
    for (let k = from; k < to; k++) {
      const st = streams[k], span = 2 * st.orbit.maxAngle;
      for (let i = 0; i < PER; i++) {
        const q = k * PER + i;
        const ang = wrap(phase[q] * span + st.rate * speed[q] * simDays, span) - st.orbit.maxAngle;
        st.at(ang, pPos, q * 3);
        const r = Math.hypot(pPos[q * 3], pPos[q * 3 + 1], pPos[q * 3 + 2]), j = 0.012 * (U + r);
        pPos[q * 3] += jit[q * 3] * j; pPos[q * 3 + 1] += jit[q * 3 + 1] * j; pPos[q * 3 + 2] += jit[q * 3 + 2] * j;
      }
    }
    pGeo.attributes.position.needsUpdate = true;

    if (activeTick-- <= 0) {
      activeTick = 30;
      streams.forEach((st) => { st.active = isActive(st.s, dateMs); st.label.classList.toggle('active', st.active); });
      const names = streams.filter((st) => st.active).map((st) => st.s.name);
      const text = names.length ? `Active on this date: ${names.join(', ')}` : 'No listed shower is active on this date';
      if (text !== activeText) { activeText = text; const el = document.getElementById('meteor-active'); if (el) el.textContent = text; }
    }
    const w = innerWidth, h = innerHeight;
    for (let k = 0; k < streams.length; k++) {
      const st = streams[k];
      let show = labels && (params.show === 'all' || k === selK);
      if (show) {
        v.copy(st.hit).add(sunRel).project(camera);
        show = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
        if (show) st.label.style.transform = `translate(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px)`;
      }
      st.label.style.display = show ? '' : 'none';
    }
    if (params.sky && skyTick-- <= 0) { skyTick = 2; drawSky(dateMs, sunLon, real); }
  }

  apply();
  const hideLabels = () => streams.forEach((st) => { st.label.style.display = 'none'; });
  return { params, update, select, hideLabels, hud: () => (params.show === 'none' ? '' : params.show === 'all' ? ` · ${list.length} meteor streams` : ` · ${byId.get(params.shower).name}`) };
}
