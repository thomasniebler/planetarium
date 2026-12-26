// Music: a voice between the stars, and a radio in the rover. Two players, faded into each other; nothing is loaded before
// somebody switches the sound on. The radio stays on when one gets out: heard from outside through the bodywork, further away
// fainter, and not at all without air.
import { SPACE, STATIONS } from './tracks.js';

const LOUD = { space: 0.8, radio: 0.42 };
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';

// How loud each of the two is, 0..1, and how high the sound still gets through (Hz).
// space: among stars, planets, galaxies; quiet: 0..1, something there is to be listened to (a pulsar);
// rover: { driving, dist (m), air (kg/m³) } or null; tuned: the radio has been on in this rover
export function mix({ on, space = false, quiet = 0, rover = null, tuned = false }) {
  if (!on) return { space: 0, radio: 0, cut: 20000 };
  if (rover?.driving) return { space: 0, radio: 1, cut: 20000 };          // inside, the helmet has it even without air
  if (rover && tuned) {
    const near = rover.air > 0.005 ? Math.min(1, Math.sqrt(rover.air)) * Math.max(0, 1 / (1 + (rover.dist / 5) ** 2) - 0.01) : 0;
    return { space: 0, radio: 0.5 * near, cut: 700 };
  }
  return { space: space ? 1 - 0.85 * Math.min(1, Math.max(0, quiet)) : 0, radio: 0, cut: 20000 };
}

// say(track, station): a new piece begins; base: where the files are
export function createMusic({ say = () => {}, base = `${import.meta.env?.BASE_URL ?? '/'}music/`, space = SPACE, stations = STATIONS,
  audio = () => new Audio(), context = () => new (window.AudioContext || window.webkitAudioContext)(), page = globalThis.document } = {}) {
  let ctx = null, failed = false, hiss = null, volume = 1, on = false, tuned = false, station = 0;
  const players = {};

  function player(kind, list) {
    const el = audio(), node = ctx.createMediaElementSource(el), gain = ctx.createGain(), cut = ctx.createBiquadFilter();
    cut.type = 'lowpass'; cut.frequency.value = 20000; gain.gain.value = 0; el.preload = 'none';
    node.connect(cut); cut.connect(gain); gain.connect(ctx.destination);
    const p = { kind, el, gain, cut, list, at: 0, level: 0, playing: false, still: 0, bad: 0, told: null, resume: 0 };
    el.addEventListener('ended', () => { if (p.track) next(p); });
    el.addEventListener('playing', () => { if (p.track) p.bad = 0; });
    el.addEventListener('error', () => { if (p.track && ++p.bad < p.list().length) next(p); });      // (a file that is missing: the next one)
    return p;
  }
  function build() {
    ctx = context();
    players.space = player('space', () => space); players.radio = player('radio', () => stations[station]?.tracks ?? []);
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    hiss = buf;
    // A phone lets a player speak only after a tap has started it once: both get a moment of silence now
    for (const p of Object.values(players)) { p.el.src = SILENCE; p.el.play()?.catch?.(() => {}); }
  }
  function load(p, from = 0) {
    const t = p.list()[p.at]; p.track = t ?? null; if (!t) { p.el.pause(); p.playing = false; return; }
    p.el.src = base + t.file; if (from > 0) p.el.currentTime = from;
    if (p.playing) start(p);
  }
  function start(p) {
    if (!p.track) load(p); if (!p.track) return;
    p.playing = true;
    // (refused, because nobody has tapped yet: the next tap or key tries again. An AbortError only means that another file came in between)
    p.el.play()?.catch?.((e) => { if (e?.name === 'NotAllowedError') { p.playing = false; p.refused = true; } });
    if (p.told !== p.track && p.level > 0.3) tell(p);
  }
  function tell(p) { p.told = p.track; say(p.track, p.kind === 'radio' ? stations[station] : null); }
  function next(p) { const n = p.list().length; if (n) { p.at = (p.at + 1) % n; load(p); } }
  // between two stations
  function rustle() {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = hiss; b.type = 'bandpass'; b.frequency.setValueAtTime(700, t); b.frequency.exponentialRampToValueAtTime(4200, t + 0.4); b.Q.value = 1.5;
    g.gain.setValueAtTime(0.22 * volume, t); g.gain.linearRampToValueAtTime(0, t + 0.45); s.connect(b); b.connect(g); g.connect(ctx.destination); s.start(t); s.stop(t + 0.46);
  }
  page?.addEventListener?.('visibilitychange', () => { if (page.hidden) for (const p of Object.values(players)) { p.el.pause(); p.playing = false; } });

  function wake() {
    if (!on || !ctx) return; if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
    for (const p of Object.values(players)) if (p.refused) { p.refused = false; if (p.level > 0) start(p); }
  }
  for (const t of ['pointerup', 'keydown']) page?.addEventListener?.(t, wake, true);

  const music = {
    // on: the page's switches together. The first call with true has to come from a tap or a key
    set(want) { on = !!want; if (on && !ctx && !failed) try { build(); } catch { failed = true; } if (on) wake(); },
    // once per picture, with what mix() wants to know; now: ms
    update(scene, now) {
      if (!ctx || page?.hidden) return;
      const rover = scene.rover ?? null; if (rover?.driving && on) tuned = true; if (!rover) tuned = false;
      const m = mix({ ...scene, on, rover, tuned });
      for (const p of Object.values(players)) {
        const want = m[p.kind];
        if (want !== p.level || p.vol !== volume) { p.gain.gain.setTargetAtTime(want * LOUD[p.kind] * volume, ctx.currentTime, p.kind === 'space' ? 1.2 : 0.15); p.level = want; p.vol = volume; }
        if (p.kind === 'radio' && p.hz !== m.cut) { p.hz = m.cut; p.cut.frequency.setTargetAtTime(m.cut, ctx.currentTime, 0.1); }
        if (want > 0) { p.still = 0; if (!p.playing) { if (!p.refused) start(p); } else if (p.track && p.told !== p.track && want > 0.3) tell(p); }
        else if (p.playing) { p.still ||= now; if (now - p.still > 5000) { p.el.pause(); p.playing = false; } }      // (faded out by then)
      }
    },
    // id, 'next' or nothing (tells). The radio remembers where each station was
    tune(id) {
      if (!stations.length) return null;
      const i = id === 'next' ? (station + 1) % stations.length : stations.findIndex((s) => s.id === id);
      if (id !== undefined && i < 0) return null;
      if (id !== undefined && i !== station) {
        const p = players.radio, old = stations[station]; if (p) { old.left = { at: p.at, s: p.el.currentTime || 0 }; }
        station = i; const back = stations[i].left;
        if (p) { p.at = back?.at ?? 0; p.told = null; p.bad = 0; load(p, back?.s ?? 0); if (p.level > 0) rustle(); if (!p.track) tell(p); }
      }
      return stations[station].id;
    },
    skip() { const p = players.radio?.level > 0 ? players.radio : players.space; if (!p) return false; next(p); return true; },
    volume(v) { if (Number.isFinite(v)) volume = Math.min(1, Math.max(0, v)); return volume; },
    get state() {
      const p = Object.values(players).find((q) => q.playing && q.level > 0), t = p?.track;
      return { on, volume, station: stations[station]?.id ?? null, stations: stations.map(({ id, name }) => ({ id, name })), playing: t ? { where: p.kind, title: t.title, by: t.by, licence: t.licence } : null };
    },
    _debug: { players, get ctx() { return ctx; } },
  };
  return music;
}
