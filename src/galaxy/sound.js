// Sound. Space is silent, so everything here is a translation: the ship's engine as you would hear it on board,
// and pulsars as a radio telescope plays them, one click per turn of the star, at their true rates.
// Nothing sounds until switched on (browsers only allow sound after a click or key press anyway).

// Real pulsars: [name, RA, Dec, distance in parsecs, seconds per turn, note]. Periods from the ATNF pulsar catalogue.
export const PULSARS = [
  ['Crab Pulsar', 83.6331, 22.0145, 2000, 0.0334, 'The remains of the star seen exploding in 1054, inside the Crab Nebula. It turns 30 times a second: a low hum.'],
  ['Vela Pulsar', 128.836, -45.1764, 287, 0.0893, 'Left by a supernova some 11,000 years ago. It turns 11 times a second.'],
  ['Geminga', 98.4756, 17.7703, 250, 0.2371, 'One of the nearest pulsars, found by its gamma rays. Four turns a second.'],
  ['PSR J0437−4715', 69.3162, -47.2525, 156.8, 0.005757, 'The nearest of the fast ones: 174 turns a second, steady enough to rival atomic clocks. It sounds like a note, close to the F below middle C.'],
  ['PSR B1919+21 (the first pulsar)', 289.87, 21.88, 700, 1.3373, 'Found by Jocelyn Bell in 1967. A tick every 1.34 seconds, so regular that it was jokingly labelled LGM-1, for little green men. Its distance is only roughly known.'],
];

export function createSound() {
  let ctx = null, master = null, engine = null, noise = null;
  const voices = new Map();   // pulsar name -> voice
  const state = { on: false };

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // engine: two slightly detuned saws and a sub, through a filter that opens as the ship goes faster
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 120; filter.Q.value = 4;
    const gain = ctx.createGain(); gain.gain.value = 0;
    const osc = [['sawtooth', 1], ['sawtooth', 1.007], ['sine', 0.5]].map(([type, ratio]) => { const o = ctx.createOscillator(); o.type = type; o.connect(filter); o.start(); return { o, ratio }; });
    filter.connect(gain); gain.connect(master);
    // warp: filtered noise, a wind that is not there
    const len = 2 * ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 600; band.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0;
    src.connect(band); band.connect(ng); ng.connect(master); src.start();
    engine = { osc, filter, gain }; noise = { band, gain: ng };
  }
  // one click of a pulsar: a very short burst, as a radio receiver renders the sweep of the beam
  let clickBuf = null;
  function click() {
    if (!clickBuf) {
      const n = Math.floor(0.012 * ctx.sampleRate); clickBuf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = clickBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (0.002 * ctx.sampleRate));
    }
    return clickBuf;
  }
  function voice(name, period) {
    let v = voices.get(name);
    if (v) return v;
    const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(master);
    v = { gain, period, next: 0, osc: null };
    if (period < 0.12) { // too fast to hear single clicks: a train of narrow pulses is a buzzing tone
      const n = 24, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) re[k] = Math.exp(-k / 14);
      v.osc = ctx.createOscillator(); v.osc.setPeriodicWave(ctx.createPeriodicWave(re, im)); v.osc.frequency.value = 1 / period;
      v.osc.connect(gain); v.osc.start();
    }
    voices.set(name, v);
    return v;
  }

  return {
    state,
    set(on) {
      state.on = on;
      if (on && !ctx) build();
      if (ctx) { if (on) ctx.resume().catch(() => {}); master.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.08); }
    },
    // ship: { on, phi (rapidity), thrust (-1..1 or g), warp (0..1) } or null; pulsars: [{ name, period, volume 0..1, rate }]
    // rate: how much faster (>1) or slower the ticks arrive because the ship is moving (Doppler), 1 at rest
    update({ ship = null, pulsars = [] }) {
      if (!ctx || !state.on) return;
      const t = ctx.currentTime;
      const phi = ship?.on ? Math.abs(ship.phi) : 0, push = ship?.on ? Math.min(1, Math.abs(ship.thrust)) : 0, warp = ship?.on ? ship.warp : 0;
      const f = 38 * (1 + 0.55 * Math.min(phi, 9)) * (1 + 0.15 * push);           // the pitch climbs with the rapidity
      for (const { o, ratio } of engine.osc) o.frequency.setTargetAtTime(f * ratio, t, 0.15);
      engine.filter.frequency.setTargetAtTime(90 + 260 * Math.min(phi, 9) + 500 * push, t, 0.2);
      engine.gain.gain.setTargetAtTime(ship?.on ? Math.min(0.5, 0.05 + 0.12 * Math.min(phi, 3) + 0.3 * push) * (warp ? 0.5 : 1) : 0, t, 0.25);
      noise.gain.gain.setTargetAtTime(warp ? 0.25 * Math.min(1, warp) : 0, t, 0.3);
      noise.band.frequency.setTargetAtTime(400 + 1800 * Math.min(1, warp), t, 0.3);
      const heard = new Set();
      for (const p of pulsars) {
        if (!(p.volume > 0.003)) continue;
        heard.add(p.name);
        const v = voice(p.name, p.period), rate = Math.min(8, Math.max(0.05, p.rate ?? 1));
        v.gain.gain.setTargetAtTime(Math.min(1, p.volume) * (v.osc ? 0.16 : 0.9), t, 0.1);
        if (v.osc) v.osc.frequency.setTargetAtTime(rate / p.period, t, 0.1);
        else { // schedule the clicks of the next quarter second
          if (v.next < t) v.next = t + 0.02;
          while (v.next < t + 0.25) { const s = ctx.createBufferSource(); s.buffer = click(); s.connect(v.gain); s.start(v.next); v.next += p.period / rate; }
        }
      }
      for (const [name, v] of voices) if (!heard.has(name)) v.gain.gain.setTargetAtTime(0, t, 0.1);
    },
  };
}
