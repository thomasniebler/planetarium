// The car's sound: an electric motor, tyres, wind, booster and knocks, made on the spot (no recordings). Without air nothing
// reaches the ear but what comes up through the seat: then only the low part is left. Silent until the page's sound is on.
export function createCarSound() {
  let ctx = null, n = null, failed = false;
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(), air = ctx.createBiquadFilter(); master.gain.value = 0; air.type = 'lowpass'; air.connect(master); master.connect(ctx.destination);
    const buf = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(air); s.start(); return { b, g }; };
    const tone = (type, k) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = 0; o.connect(g); g.connect(air); o.start(); return { o, g, k }; };
    n = { master, air, buf, tones: [tone('sawtooth', 1), tone('triangle', 2.01), tone('sine', 7.03)], road: hiss('lowpass', 300, 0.7), wind: hiss('bandpass', 900, 0.6), skid: hiss('bandpass', 1500, 2.5), jet: hiss('lowpass', 700, 0.8) };
  }
  return {
    // on: the page's switch; s: { speed m/s, throttle, slip 0..1, touching 0..4, boost 0..1, air kg/m³ } or null when nobody drives
    update(on, s) {
      if (!on || !s) { if (ctx) n.master.gain.setTargetAtTime(0, ctx.currentTime, 0.12); return; }
      if (failed) return;
      try { if (!ctx) build(); } catch { failed = true; return; }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const t = ctx.currentTime, v = Math.abs(s.speed), set = (p, x, k = 0.06) => p.setTargetAtTime(x, t, k), load = Math.abs(s.throttle);
      set(n.master.gain, 0.4, 0.15);
      set(n.air.frequency, s.air > 0.005 ? Math.min(14000, 2500 + 9000 * Math.sqrt(s.air)) : 260, 0.2);
      const f = 46 + v * 7.5;
      n.tones.forEach((x, i) => { set(x.o.frequency, f * x.k); set(x.g.gain, [0.1, 0.12, 0.028][i] * (0.25 + 0.75 * load) * Math.min(1, 0.25 + v / 12)); });
      set(n.road.g.gain, s.touching / 4 * Math.min(0.5, v * 0.014)); set(n.road.b.frequency, 160 + v * 14);
      set(n.wind.g.gain, Math.min(0.5, Math.sqrt(s.air) * v * v * 0.00012)); set(n.wind.b.frequency, 400 + v * 18);
      set(n.skid.g.gain, s.touching ? 0.14 * Math.max(0, s.slip - 0.25) * Math.min(1, v / 8) : 0);
      set(n.jet.g.gain, 0.8 * s.boost, 0.08);
    },
    knock(strength) {
      if (!ctx || ctx.state !== 'running') return;
      const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
      s.buffer = n.buf; b.type = 'lowpass'; b.frequency.value = 180 + 500 * strength; g.gain.setValueAtTime(0.9 * strength, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      s.connect(b); b.connect(g); g.connect(n.air); s.start(t, Math.random()); s.stop(t + 0.3);
    },
  };
}
