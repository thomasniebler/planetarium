// The sounds of flying by hand, made on the spot (no recordings): the engine, the ground, warnings, and how it went. Without
// air only the low part reaches the ear, through the seat. Silent until the page's sound is on.
export function createSfx({ on = () => false } = {}) {
  let ctx = null, n = null, failed = false, warned = 0;
  function ready() {
    if (failed || !on()) return false;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        const master = ctx.createGain(), squash = ctx.createDynamicsCompressor(), air = ctx.createBiquadFilter();
        master.gain.value = 0.55; air.type = 'lowpass'; air.frequency.value = 12000; air.connect(squash); squash.connect(master); master.connect(ctx.destination);
        const buf = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const jet = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(air); s.start(); return { b, g }; };
        n = { master, air, buf, low: jet('lowpass', 90, 1.2), roar: jet('bandpass', 420, 0.5), hiss: jet('highpass', 2600, 0.4), wind: jet('bandpass', 500, 0.9) };
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    } catch { failed = true; return false; }
  }
  function burst(type, f0, f1, gain, s) {
    const t = ctx.currentTime, a = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); a.buffer = n.buf; b.type = type;
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + s); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + s);
    a.connect(b); b.connect(g); g.connect(n.air); a.start(t, Math.random()); a.stop(t + s);
  }
  function note(f, at, s, gain = 0.2, type = 'triangle', to = f) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + s);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + s); o.connect(g); g.connect(n.master); o.start(t); o.stop(t + s);
  }
  return {
    // thrust 0..1, air: kg/m³
    engine(thrust, air) {
      if (!ready()) { this.quiet(); return; }
      const t = ctx.currentTime, set = (p, x, k = 0.05) => p.setTargetAtTime(x, t, k);
      set(n.air.frequency, air > 0.005 ? Math.min(14000, 2500 + 9000 * Math.sqrt(air)) : 240, 0.2);
      set(n.low.g.gain, 1.1 * thrust); set(n.roar.g.gain, 0.5 * thrust); set(n.hiss.g.gain, 0.09 * thrust); set(n.roar.b.frequency, 260 + 380 * thrust);
    },
    // flying low: the engine behind, and the wind that rises with the speed (none without air)
    flight(thrust, speed, air) {
      if (!ready()) { this.quiet(); return; }
      const t = ctx.currentTime, w = Math.min(1, speed / 320) ** 1.4 * Math.min(1, Math.sqrt(air)), set = (p, x) => p.setTargetAtTime(x, t, 0.15);
      set(n.air.frequency, air > 0.005 ? Math.min(14000, 2500 + 9000 * Math.sqrt(air)) : 240);
      set(n.low.g.gain, 0.55 * thrust); set(n.roar.g.gain, 0.14 * thrust); set(n.hiss.g.gain, 0.02 * thrust); set(n.wind.g.gain, 0.5 * w); set(n.wind.b.frequency, 380 + 900 * w);
    },
    quiet() { if (ctx) for (const j of [n.low, n.roar, n.hiss, n.wind]) j.g.gain.setTargetAtTime(0, ctx.currentTime, 0.12); },
    warn(now) { if (now - warned < 0.45 || !ready()) return; warned = now; note(880, 0, 0.09, 0.1, 'square'); note(660, 0.11, 0.09, 0.1, 'square'); },
    // expeditions: the scanner, something found, the last air
    scan() { if (!ready()) return; note(1400, 0, 0.7, 0.16, 'sine', 320); note(2100, 0.08, 0.9, 0.05, 'sine', 500); },
    found(rare) { if (!ready()) return; (rare ? [587, 740, 880, 1175, 1480] : [660, 990]).forEach((f, i) => note(f, 0.08 * i, 0.45, 0.14)); },
    // a race: every gate rings a little higher, a missed one does not ring at all
    gate({ what, hit, gate }) { if (!ready()) return; if (!hit) { note(160, 0, 0.3, 0.16, 'sawtooth', 90); return; } const f = 520 * 2 ** ((gate % 13) / 12); note(f, 0, 0.35, 0.16); note(1.5 * f, 0.07, 0.45, 0.11); if (what === 'end') [1, 1.25, 1.5, 2].forEach((k, i) => note(523 * k, 0.25 + 0.12 * i, 0.7, 0.15)); },
    shutter() { if (!ready()) return; burst('highpass', 3000, 6000, 0.5, 0.07); burst('bandpass', 1800, 900, 0.4, 0.12); },
    gasp() { if (!ready()) return; burst('bandpass', 700, 1500, 0.35, 0.9); note(440, 0, 0.12, 0.08, 'square'); },
    bump() { if (!ready()) return; burst('lowpass', 500, 60, 1.1, 0.5); note(90, 0, 0.35, 0.5, 'sine', 40); },
    // how: feather, good, rough, crash
    landed(how) {
      if (!ready()) return; this.quiet();
      if (how === 'crash') { burst('lowpass', 2400, 40, 1.8, 2.4); burst('bandpass', 1500, 200, 0.7, 0.8); note(70, 0, 1.4, 0.8, 'sine', 24); return; }
      burst('lowpass', how === 'rough' ? 900 : 320, 50, how === 'rough' ? 1.3 : 0.7, how === 'rough' ? 0.7 : 0.4); note(78, 0, 0.3, 0.4, 'sine', 38);
      if (how !== 'rough') [523, 659, 784, ...(how === 'feather' ? [1047, 1319] : [])].forEach((f, i) => note(f, 0.35 + 0.09 * i, 0.5, 0.13));
    },
  };
}
