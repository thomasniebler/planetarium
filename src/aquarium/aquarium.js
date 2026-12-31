// The aquarium for agents on the page: tank, clock, protocol and comparison. Rules: rules.js, inhabitants: players.js, looks: tank-view.js.
// While it is open the page's own scene waits, like for the bench. The host:
//   renderer, base (address of the assets), low, high; wanted() → may it still open, now that everything is there
//   exit(): the visitor goes home; emit(what, data)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FIRST, GOODS, KINDS, MEASURES, ROUNDS, SPANS, TANK, TOPICS, character, createWorld, knockOnGlass, protocol, sharedWord, step } from './rules.js';
import { playerOf } from './players.js';
import { WEIGHT, sentence, traits } from './lines.js';
import { createTank } from './tank-view.js';
import './aquarium.css';

const SPEEDS = [1.5, 6, 30], SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], MIDDLE = new THREE.Vector3(0, TANK[1] / 2 - 1.05, 0);
const RGB = { rob: [1.6, 0.15, 0.08], pact: [0.4, 1.4, 0.7], trade: [1.1, 0.8, 0.25], gift: [1.4, 0.7, 1.1], word: [0.35, 0.75, 1.3], warn: [0.8, 0.35, 1.3], tip: [0.35, 0.75, 1.3], split: [1, 1, 1] };
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const go = (...a) => { draw(x, w, h, ...a); t.needsUpdate = true; }; go(); return { t, go }; };
const show = (v, unit = '') => (v === null || v === undefined ? '–' : `${Math.round(v)}${unit}`);
let compared = null;         // one comparison is enough for a visit: it always comes out the same

export async function openAquarium(host) {
  const { renderer } = host, sky = await new THREE.TextureLoader().loadAsync(`${host.base}sky/milkyway.jpg`);
  if (!host.wanted()) { sky.dispose(); return null; }
  sky.colorSpace = THREE.SRGBColorSpace; sky.wrapS = THREE.RepeatWrapping; sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter;
  const plaque = canvas(1472, 160, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#8d7238'); g.addColorStop(0.5, '#cdb06a'); g.addColorStop(1, '#8a6c32'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = '#3c2b10'; x.lineWidth = 5; x.strokeRect(12, 12, w - 24, h - 24); x.fillStyle = '#2c1e08'; x.textAlign = 'center'; x.font = '700 66px Georgia, serif'; x.fillText('PLEASE DO NOT KNOCK ON THE GLASS', w / 2, 102); });
  const counter = canvas(600, 168, (x, w, h, n = 0) => { x.fillStyle = '#c79a1c'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b1b18'; x.fillRect(10, 10, w - 20, h - 20); x.fillStyle = '#e8b93a'; x.textAlign = 'center'; x.font = '700 58px Helvetica, Arial, sans-serif'; x.fillText('MAINTENANCE', w / 2, 74); x.font = '600 44px ui-monospace, Menlo, monospace'; x.fillStyle = '#ff7a4a'; x.fillText(`NOW SERVING 0 · YOU ${n}`, w / 2, 134); });
  const view = createTank({ milkyway: sky, plaque: plaque.t, counter: counter.t, low: host.low, high: host.high });
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 400), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const root = document.createElement('dialog'); root.id = 'aquarium'; root.setAttribute('aria-label', 'The aquarium for agents');
  root.innerHTML = `<div class="look" tabindex="0" aria-label="Drag to look around, tap somebody to follow them"></div><div class="aq-says" aria-hidden="true"></div>
    <header><div><small>The aquarium · everything in it is invented</small><strong></strong><span class="count"></span></div><button type="button" data-act="exit">Go home</button></header>
    <aside><div class="aq-tabs" role="group" aria-label="What to read"><button type="button" data-tab="feed">Goings-on</button><button type="button" data-tab="order">Order?</button><button type="button" data-tab="compare">Compare</button></div>
      <section class="aq-who" hidden></section>
      <section data-pane="feed"><ol class="aq-feed"></ol></section>
      <section data-pane="order" hidden><p>No goal, no points, no winner. Does any order appear all the same?</p><div class="aq-charts"></div><p class="aq-words"></p><p class="aq-kin"></p></section>
      <section data-pane="compare" hidden><p>The same first inhabitants three times: they talk, they cannot talk, or they do whatever dice say. ${SEEDS.length} runs each, without a picture.</p><button type="button" data-act="compare">Run ${3 * SEEDS.length} aquariums</button><div class="aq-table"></div></section>
    </aside>
    <footer><p role="status"></p><div class="row"><button type="button" data-act="play"></button><button type="button" data-act="speed" title="Faster or slower"></button>
      <label>Who lives here <select>${Object.entries(KINDS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label><button type="button" data-act="new">New water</button><button type="button" data-act="knock">Knock on the glass</button><button type="button" data-act="save">Save the protocol</button><button type="button" data-act="panel" class="aq-panel" aria-pressed="false">Read along</button></div>
      <small class="note">The inhabitants follow a few fixed rules; no language model lives in here. They cannot see you, this page or the network.</small></footer>`;
  const $ = (q) => root.querySelector(q), look = $('.look'), feed = $('.aq-feed'), who = $('.aq-who'), say = $('footer p'), says = $('.aq-says'), kindBox = $('select'), charts = $('.aq-charts'), aside = $('aside');
  charts.innerHTML = Object.entries(MEASURES).map(([k, m]) => `<div data-m="${k}" title="${m.about}"><span>${m.name}</span><b></b><svg viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="200" y1="33" y2="33"/><polyline/><line class="at" y1="0" y2="34" hidden/></svg><small>${m.about}</small></div>`).join('') + '<p class="aq-axis"><span>round 0</span><span class="aq-at"></span><span>' + ROUNDS + '</span></p>';

  let W = null, player = null, playing = true, speed = 0, acc = 0, seen = 0, chosen = -1, tab = 'feed', tick = 0, closed = false, worker = null, waiting = null, hover = null, spoken = '', failed = null;
  const bubbles = [], controls = new OrbitControls(camera, look); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false; controls.minDistance = 1.6; controls.maxDistance = 42; controls.maxPolarAngle = 1.75; controls.zoomSpeed = 0.7; controls.target.copy(MIDDLE);

  const state = () => ({ invented: true, seed: W.seed, kind: W.kind, round: W.round, rounds: ROUNDS, playing, speed: SPEEDS[speed], alive: W.alive.length, everBorn: W.agents.length, knocksAtTheShaft: W.knocks, touched: [...W.touched], measures: { ...W.series.at(-1) }, words: Object.fromEntries(TOPICS.map((t, i) => [t, sharedWord(W, i)])), following: chosen >= 0 ? W.agents[chosen].name : null, says: spoken });
  function fill({ seed = Math.floor(Math.random() * 9999) + 1, kind = W?.kind ?? 'talk' } = {}) {
    W = createWorld(seed, kind); player = playerOf(kind); acc = 0; seen = 0; choose(-1); feed.replaceChildren(); clearSays(); view.lay(W); kindBox.value = kind; counter.go(0); tick = 0; host.emit('new', { seed: W.seed, kind });
  }
  const clearSays = () => { for (const b of bubbles.splice(0)) b.el.remove(); };

  // ---- what has just been written down goes to the eye: threads, bubbles, the list. quick: more happens than anybody could read
  function tell(quick) {
    const fresh = W.events.slice(seen); seen = W.events.length; const read = [];
    for (const e of fresh) {
      const [, what, a, b, more] = e; if (RGB[what] && b >= 0) view.thread(a, b, RGB[what], quick ? 0.5 : 1.3); if (what === 'knock') { view.shaft(); counter.go(W.knocks); }
      if (['common', 'glass'].includes(what)) host.emit(what, { round: W.round, ...(what === 'common' && { topic: TOPICS[more[0]], word: more[1] }) });
      if (WEIGHT[what]) read.push(e); if (!quick && bubbles.length < 4 && a >= 0) { const t = what === 'word' || what === 'coin' ? `“${more[1]}”` : what === 'pact' ? '“promise”' : what === 'warn' ? `psst: ${W.agents[more[0]].name}` : null; if (t) bubble(a, t, what === 'warn'); }
    }
    read.sort((x, y) => WEIGHT[y[1]] - WEIGHT[x[1]]); for (const e of read.slice(0, quick ? 1 : 4).sort((x, y) => x[0] - y[0])) line(e);
  }
  function line(e) { const li = document.createElement('li'), n = document.createElement('span'); li.dataset.what = e[1]; n.textContent = e[0]; li.append(n, sentence(W, e)); if (e[2] >= 0) li.dataset.who = e[2]; feed.prepend(li); while (feed.children.length > 60) feed.lastChild.remove(); }
  function bubble(id, text, secret) { const el = document.createElement('div'); el.textContent = text; if (secret) el.className = 'secret'; says.append(el); bubbles.push({ el, id, t: 0 }); }

  function choose(id) { chosen = id; who.hidden = id < 0; if (id >= 0) { person(); if (innerWidth <= 760) panel(true); } }
  function person() {
    const a = W.agents[chosen], p = a.parent >= 0 ? W.agents[a.parent].name : null, friends = [...a.pacts].map((i) => W.agents[i].name), foe = [...a.likes].sort((x, y) => x[1] - y[1])[0];
    who.replaceChildren(); const put = (tag, text, cls) => { const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; who.append(el); return el; };
    const head = put('b', a.name); head.style.setProperty('--c', `hsl(${a.hue * 360} 85% 66%)`); const x = put('button', '×', 'aq-x'); x.type = 'button'; x.dataset.act = 'unfollow'; x.setAttribute('aria-label', 'Stop following');
    put('p', `${p ? `Generation ${a.gen + 1}, split from ${p}` : 'One of the first'}. ${a.died !== null ? `Lived ${a.died - a.born} rounds, then ${a.cause}.` : `${W.round - a.born} rounds old.`} ${traits(a.genes).join(', ')}.`);
    put('p', `Has ${GOODS.map((g, i) => `${a.goods[i].toFixed(0)} ${g}`).join(', ')} · health ${Math.max(0, a.health).toFixed(0)} of 10`); const w = TOPICS.map((t, i) => a.words[i][0] && `${t}: “${a.words[i][0]}”`).filter(Boolean); if (w.length) put('p', `Says ${w.join(', ')}.`);
    if (friends.length) put('p', `Promises with ${friends.slice(0, 4).join(', ')}${friends.length > 4 ? ` and ${friends.length - 4} more` : ''}.`); if (foe && foe[1] < -0.25) put('p', `Cannot stand ${W.agents[foe[0]].name}.`);
  }

  const tops = { alive: 40, bond: 60, robs: 20 };
  function order() {
    const k = hover === null ? W.series.length - 1 : Math.max(0, Math.min(W.series.length - 1, Math.round(hover * ROUNDS / 10))), at = W.series[k];
    for (const el of charts.querySelectorAll('[data-m]')) {
      const m = el.dataset.m, top = tops[m] ? Math.max(tops[m], ...W.series.map((s) => s[m] ?? 0)) : 100, bits = W.series.filter((s) => s[m] !== null).map((s) => `${(s.round / ROUNDS * 200).toFixed(1)},${(32 - 30 * Math.max(0, Math.min(1, s[m] / top))).toFixed(1)}`);
      el.querySelector('b').textContent = show(at[m], MEASURES[m].unit); el.querySelector('polyline').setAttribute('points', bits.join(' ')); const cross = el.querySelector('.at'); cross.toggleAttribute('hidden', hover === null); cross.setAttribute('x1', at.round / 6); cross.setAttribute('x2', at.round / 6);
    }
    $('.aq-at').textContent = hover === null ? '' : `round ${at.round}`;
    const words = TOPICS.map((t, i) => [t, sharedWord(W, i)]).filter(([, w]) => w.word); $('.aq-words').textContent = W.kind === 'mute' ? 'They have no words, for they cannot talk.' : words.length ? `Most used words: ${words.map(([t, w]) => `“${w.word}” for ${t} (${Math.round(100 * w.share)} %)`).join(', ')}.` : 'Nobody has said a word yet.';
    const first = character(W, W.agents.slice(0, FIRST).map((a) => a.id)), now = W.alive.length ? character(W, W.alive) : null, moved = now && Object.keys(now).map((g) => [g, now[g] - first[g]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2);
    const firstOf = (a) => { while (a.parent >= 0) a = W.agents[a.parent]; return a.id; }, families = new Set(W.alive.map((id) => firstOf(W.agents[id]))).size;
    const NAMES = { greed: 'greedy', trust: 'trusting', temper: 'hot-headed', talk: 'talkative', roam: 'restless', honesty: 'honest', curiosity: 'curious', heed: 'respectful of signs' };
    $('.aq-kin').textContent = !now ? 'Nobody is left.' : W.round < 100 ? '' : `Compared with the first ones, those alive now are ${moved.map(([g, d]) => `${d > 0 ? 'more' : 'less'} ${NAMES[g]}`).join(' and ')}. ${families === 1 ? 'All of them descend from a single one of the first' : `They descend from ${families} of the first`} ${FIRST}. Nobody chose that.`;
  }

  // ---- the comparison: in a worker, so the fish go on swimming
  function compare() {
    if (compared) { report(); return Promise.resolve(compared); }
    waiting ??= new Promise((yes, no) => {
      const button = $('[data-act=compare]'), stop = (e) => { worker?.terminate(); worker = waiting = failed = null; button.disabled = false; button.textContent = 'Try again'; no(e); }; failed = stop; button.disabled = true;
      try { worker = new Worker(new URL('./compare-worker.js', import.meta.url), { type: 'module' }); } catch (e) { stop(e); return; }
      worker.onerror = () => stop(new Error('The comparison could not be computed.'));
      worker.onmessage = ({ data }) => { if (!data.result) { button.textContent = `${data.done} of ${data.all}`; return; } worker.terminate(); worker = waiting = failed = null; compared = data.result; report(); host.emit('compared', { seeds: SEEDS }); yes(compared); };
      worker.postMessage({ seeds: SEEDS });
    });
    return waiting;
  }
  function report() {
    $('[data-act=compare]').hidden = true; const kinds = Object.keys(KINDS), t = compared.table, cell = (x) => (x ? `<b>${show(x.median)}</b> <small>${show(x.min)}–${show(x.max)}</small>` : '–');
    $('.aq-table').innerHTML = Object.entries(t).map(([span, by]) => `<table><caption>${span === 'early' ? 'Early' : 'Late'}: rounds ${SPANS[span].join(' to ')}</caption><thead><tr><th></th><th>Talk</th><th>Mute</th><th>Dice</th></tr></thead><tbody>${Object.entries(MEASURES).map(([m, d]) => `<tr title="${d.about}"><th>${d.name}${d.unit === '%' ? ', %' : m === 'bond' ? ', rounds' : ''}</th>${kinds.map((k) => `<td>${m === 'words' && k === 'mute' ? 'none' : cell(by[k][m])}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')
      + `<p>Middle value of ${SEEDS.length} runs, small: lowest and highest. ${kinds.map((k) => [KINDS[k], t.late[k].died]).filter(([, d]) => d.length).map(([n, d]) => `${n}: died out in ${d.length} of ${SEEDS.length}, between rounds ${d[0]} and ${d.at(-1)}.`).join(' ')}</p>
      <p>What this shows and what not: shared words come from talking alone, for those who cannot talk have none. Other differences between talk and mute mostly lie within the spread. Those who follow rules are also much more orderly than dice because somebody wrote their rules. ${SEEDS.length} runs are few.</p>`;
  }

  function save() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(protocol(W))], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = `aquarium-${W.kind}-${W.seed}-round-${W.round}.json`; root.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function knock(point) { if (W.round >= ROUNDS || !W.alive.length) return false; knockOnGlass(W); view.knock(point ?? new THREE.Vector3(3 * Math.sin(W.round), TANK[1] / 2, TANK[2] / 2)); tell(false); tick = 0; return true; }
  function panel(on = !root.classList.contains('open')) { root.classList.toggle('open', on); $('.aq-panel').setAttribute('aria-pressed', on); }
  function open(which) { tab = which; for (const b of root.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === which); for (const p of root.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== which; tick = 0; }
  function act(what) {
    if (what === 'exit') { host.exit(); return; }
    if (what === 'play') { if (W.round >= ROUNDS || !W.alive.length) fill(); playing = !playing || W.round === 0; } else if (what === 'speed') speed = (speed + 1) % SPEEDS.length; else if (what === 'new') { fill(); playing = true; } else if (what === 'knock') knock(); else if (what === 'save') save(); else if (what === 'compare') compare().catch(() => {}); else if (what === 'panel') panel(); else if (what === 'unfollow') choose(-1);
    tick = 0;
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'), t = e.target.closest('[data-tab]'), li = e.target.closest('li[data-who]');
    if (b) act(b.dataset.act); else if (t) open(t.dataset.tab); else if (li && W.agents[li.dataset.who]) choose(Number(li.dataset.who));
  });
  kindBox.addEventListener('change', () => { fill({ kind: kindBox.value, seed: W.seed }); playing = true; });
  charts.addEventListener('pointermove', (e) => { const r = charts.querySelector('svg').getBoundingClientRect(); hover = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); order(); }); charts.addEventListener('pointerleave', () => { hover = null; order(); });
  const hush = (e) => e.stopImmediatePropagation();
  function keys(e) {
    e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') { e.preventDefault(); act('exit'); return; } if (e.target.closest?.('button, select, input')) return;
    const what = { Space: 'play', KeyN: 'new', KeyK: 'knock', KeyF: 'speed' }[e.code]; if (what) { e.preventDefault(); if (!e.repeat) act(what); return; }
    const turn = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[e.code]; if (turn) { e.preventDefault(); const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); s.theta += turn[0]; s.phi = Math.max(0.15, Math.min(1.75, s.phi + turn[1])); camera.position.setFromSpherical(s).add(controls.target); }
  }
  // a tap: somebody near it, else the glass
  let down = null; const v = new THREE.Vector3(), ray = new THREE.Raycaster(), onPage = (p) => { v.copy(p).project(camera); return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; };
  look.addEventListener('pointerdown', (e) => { down = down ? { off: true } : { x: e.clientX, y: e.clientY }; });
  look.addEventListener('pointercancel', () => { down = null; });
  look.addEventListener('pointerup', (e) => {
    const d = down; down = null; if (!d || d.off || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
    let best = -1, near = e.pointerType === 'mouse' ? 30 : 42; for (const id of W.alive) { const at = view.place(id), s = at && onPage(at); if (!s) continue; const far = Math.hypot(s[0] - e.clientX, s[1] - e.clientY); if (far < near) { near = far; best = id; } }
    if (best >= 0) { choose(best); return; }
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); const hit = ray.intersectObject(view.pane)[0]; if (hit) knock(hit.point);
  });

  function words() {
    if (!W.alive.length) return `Nobody is left, after ${W.round} rounds. ${W.kind === 'dice' ? 'Dice do not get hungry in time.' : 'It happens.'} New water?`;
    if (W.round >= ROUNDS) return `${ROUNDS} rounds are over. Nobody has won, for there was nothing to win.`;
    const last = W.events.findLast?.((e) => ['common', 'glass'].includes(e[1])); if (last && W.round - last[0] < 14 + 40 * speed) return last[1] === 'glass' ? 'You knocked. This run no longer counts as untouched. They will need a word for that.' : sentence(W, last);
    if (W.round < 25) return `${FIRST} strangers, ${W.places.length - 1} small worlds, too little of everything. Nobody has told them what for.`;
    return { talk: 'They swap, they rob, they gossip. Tap somebody to follow them.', mute: 'Same world, not a word. Tap somebody to follow them.', dice: 'Every move is a throw of the dice. This is what no plan at all looks like.' }[W.kind];
  }
  function text() {
    $('strong').textContent = `Round ${W.round}`; $('.count').textContent = `${W.alive.length} alive · ${W.agents.length} ever · water no. ${W.seed}${W.touched.length ? ' · touched' : ''}`;
    const s = words(); if (s !== spoken) say.textContent = spoken = s; const b = $('[data-act=play]'), on = playing && W.round < ROUNDS && W.alive.length > 0; b.textContent = on ? '❚❚' : '▶'; b.setAttribute('aria-label', on ? 'Hold time' : 'Let time run'); $('[data-act=speed]').textContent = `${['1', '4', '20'][speed]}×`; $('[data-act=speed]').setAttribute('aria-label', `Speed ${['1', '4', '20'][speed]} times`);
    if (tab === 'order') order(); if (chosen >= 0) person();
  }

  dispatchEvent(new Event('blur'));      // let go of every key that is held, for from here on nobody else hears of its release
  document.body.append(root); root.showModal(); root.addEventListener('cancel', (e) => { e.preventDefault(); host.exit(); }); renderer.domElement.classList.add('aquarium-canvas'); document.body.classList.add('aquarium-active'); addEventListener('keydown', keys, true); addEventListener('keyup', hush, true);
  fill({ seed: 2026 }); open('feed'); look.focus({ preventScroll: true });
  let first = true, wide = 0;
  function frameIt(dt) {
    const w = innerWidth, h = innerHeight, side = w > 760 ? aside.offsetWidth : 0; camera.aspect = w / h; const room = (w - side) / h;
    if (side) camera.setViewOffset(w, h, side / 2, 0, w, h); else if (root.classList.contains('open')) camera.setViewOffset(w, h, 0, h * 0.26, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix();
    const fits = Math.min(38, Math.max(15.5, (TANK[0] / 2 + 0.9) / Math.tan(camera.fov * Math.PI / 360) / Math.min(room, 9) * (room < 0.8 ? 0.7 : 1) + TANK[2] / 2)); controls.maxDistance = Math.max(42, fits);
    if (first || Math.abs(room - wide) > 0.15) { camera.position.set(-0.16, 0.12, 1).normalize().multiplyScalar(fits).add(MIDDLE); if (first && !calm) camera.position.multiplyScalar(1.35); first = false; wide = room; coming = calm ? 0 : 2.5; }
    if (coming > 0 && chosen < 0 && !down) { coming -= dt; const d = camera.position.distanceTo(controls.target); camera.position.sub(controls.target).multiplyScalar(1 + (fits / d - 1) * Math.min(1, dt * 1.6)).add(controls.target); }
    // whoever is followed stays in the middle, the camera comes along and closer
    const at = chosen >= 0 ? view.place(chosen) : null, to = at ?? MIDDLE; v.copy(to).sub(controls.target).multiplyScalar(Math.min(1, dt * 2.2)); controls.target.add(v); camera.position.add(v);
    if (at) { const d = camera.position.distanceTo(controls.target); if (closing > 0) { closing -= dt; if (d > 4.5) camera.position.sub(controls.target).multiplyScalar(1 - Math.min(0.5, dt * 1.3)).add(controls.target); } } else if (was >= 0 && chosen < 0) coming = 2.5;
    if (chosen !== was) { closing = 3; was = chosen; } controls.update(); if (camera.position.y < -0.2) camera.position.y = -0.2;
  }
  let coming = 0, closing = 0, was = -1;
  look.addEventListener('wheel', () => { coming = closing = 0; }, { passive: true });

  return {
    render(dt) {
      if (playing && W.round < ROUNDS && W.alive.length) {
        acc = Math.min(4, acc + dt * SPEEDS[speed]); const until = performance.now() + 14; let n = 0;
        while (acc >= 1 && performance.now() < until && W.alive.length && step(W, player)) { acc -= 1; n++; }
        if (n) { tell(speed > 0); if (chosen >= 0 && W.agents[chosen].died !== null && W.round - W.agents[chosen].died > 6 + 4 * SPEEDS[speed]) choose(-1); if (!W.alive.length || W.round >= ROUNDS) { host.emit(W.alive.length ? 'end' : 'empty', { round: W.round }); tick = 0; } }
      }
      view.update(W, dt, { px: renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360), chosen, calm }); frameIt(dt); camera.updateMatrixWorld();
      for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i], at = view.place(b.id), s = at && onPage(at); b.t += dt; if (b.t > 2.2 || !s) { b.el.remove(); bubbles.splice(i, 1); continue; } b.el.style.transform = `translate(${s[0].toFixed(1)}px,${(s[1] - 18 - 8 * b.t).toFixed(1)}px) translate(-50%,-100%)`; b.el.style.opacity = Math.min(1, b.t * 5, (2.2 - b.t) * 2).toFixed(2); }
      if ((tick -= dt) <= 0) { tick = 0.35; text(); }
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(view.scene, camera); renderer.autoClear = auto;
    },
    get state() { return state(); }, get log() { return protocol(W); }, compare: () => { open('compare'); return compare(); }, knock: () => knock(), play(on) { playing = !!on; tick = 0; },
    // round: as computed from the start (whoever knocked before that has not knocked then)
    set({ seed, kind, round, speed: how } = {}) {
      if (kind !== undefined && !Object.hasOwn(KINDS, kind)) return false; if ([seed, round].some((x) => x !== undefined && !(Number.isInteger(x) && x >= 0))) return false;
      if (how !== undefined && !SPEEDS.includes(how)) return false; if (how !== undefined) speed = SPEEDS.indexOf(how);
      if (seed !== undefined || kind !== undefined || round < W.round) fill({ seed: seed ?? W.seed, kind: kind ?? W.kind });
      if (round !== undefined) { while (W.round < Math.min(round, ROUNDS) && W.alive.length && step(W, player)); seen = Math.max(0, W.events.length - 200); tell(true); for (const e of W.events.slice(-400).filter((x) => WEIGHT[x[1]] > 2).slice(-12)) line(e); counter.go(W.knocks); }
      tick = 0; text(); return true;
    },
    close() {
      if (closed) return; closed = true; failed?.(new Error('The aquarium was left.')); worker?.terminate(); removeEventListener('keydown', keys, true); removeEventListener('keyup', hush, true); controls.dispose(); root.close(); root.remove(); document.body.classList.remove('aquarium-active'); renderer.domElement.classList.remove('aquarium-canvas'); view.dispose();
    },
  };
}
