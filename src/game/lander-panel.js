// What a pilot has to know on the last metres: height, how fast it goes down and sideways, fuel. Next to it: too fast?
export function createLanderPanel(root) {
  root.innerHTML = `<div class="ld-row"><span>Height</span><b class="h"></b></div><div class="ld-row"><span>Sinking</span><b class="v"></b></div><div class="ld-row"><span>Drifting</span><b class="u"></b></div>
    <div class="ld-fuel"><span>Fuel</span><u><s></s></u></div><p></p>`;
  const $ = (q) => root.querySelector(q), h = $('.h'), v = $('.v'), u = $('.u'), bar = $('s'), p = $('p'); let shown = false, was = '';
  const put = (e, text, cls) => { if (e.textContent !== text) e.textContent = text; if (e.dataset.is !== cls) e.dataset.is = cls; };
  return {
    // s: state of hand.js or null; keys: is there a keyboard to talk about?
    update(s, keys) {
      if (!!s !== shown) { shown = !!s; root.hidden = !shown; document.body.classList.toggle('landing', shown); was = ''; } if (!s) return;
      put(h, `${s.heightM < 10 ? s.heightM.toFixed(1) : Math.round(s.heightM)} m`, ''); put(v, `${Math.abs(s.sinkMs).toFixed(1)} m/s${s.sinkMs < -0.05 ? ' up' : ''}`, s.sinkMs > 5 ? 'bad' : s.sinkMs > 2.4 ? 'mind' : 'good');
      put(u, `${s.driftMs.toFixed(1)} m/s`, s.driftMs > 3.6 ? 'bad' : s.driftMs > 1.8 ? 'mind' : 'good'); bar.style.width = `${Math.round(100 * s.fuel)}%`; bar.dataset.is = s.fuel < 0.15 ? 'bad' : s.fuel < 0.35 ? 'mind' : 'good';
      const text = s.fuel <= 0 ? 'Out of fuel. It was nice knowing you.' : s.offM > 14 ? 'Fly over the blue ring.' : keys ? 'Space: engine · W A S D: lean · Q / E: turn · G: autopilot' : 'Hold Thrust to brake, lean with the stick.'; if (text !== was) p.textContent = was = text;
    },
  };
}
