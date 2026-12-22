// The gauge "Gravity here": how strong, from what, and which way it pulls. The arrow turns with the view.
import { G_EARTH, gaugeAt, fmtSmall } from './gravity.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function wayWords(v) { // v: direction of the pull in the camera's axes (x right, y up, −z ahead)
  if (v.z < -0.9) return 'ahead';
  if (v.z > 0.9) return 'behind you';
  return Math.abs(v.x) > Math.abs(v.y) ? (v.x > 0 ? 'to the right' : 'to the left') : v.y > 0 ? 'above you' : 'below you';
}
export function createGravityPanel(el) {
  el.innerHTML = `<div class="g-head"><span class="g-title">Gravity here</span><b class="g-value"></b><span class="g-earth"></span><svg class="g-arrow" viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true"><circle r="10.5"/><path d="M0 -8L4.5 1H1.4V8H-1.4V1H-4.5Z"/></svg></div>
    <div class="g-bar" aria-hidden="true"><i></i><u style="left:${100 * gaugeAt(G_EARTH)}%" title="Earth's surface"></u></div>
    <div class="g-from"></div><div class="g-note"></div>`;
  const q = (c) => el.querySelector(`.g-${c}`), value = q('value'), earth = q('earth'), bar = el.querySelector('.g-bar i'), from = q('from'), note = q('note'), arrow = q('arrow');
  return {
    hide() { el.hidden = true; },
    show({ g, sources, hole }, dir, text = '') {
      el.hidden = false;
      value.textContent = g === Infinity ? 'no escape' : `${fmtSmall(g)} m/s²`;
      earth.textContent = g === Infinity ? '' : `${fmtSmall(g / G_EARTH)} × Earth's surface`;
      bar.style.width = `${100 * (g === Infinity ? 1 : gaugeAt(g))}%`;
      const top = sources.filter((s) => s.share > 0.005).slice(0, 3);
      from.innerHTML = top.map((s) => `${esc(s.name)} ${s.share > 0.995 ? '' : `${Math.round(s.share * 100)} %`}`.trim()).join(' · ') + (dir ? ` <span>pulls ${wayWords(dir)}</span>` : '');
      arrow.style.display = dir ? '' : 'none';
      if (dir) { arrow.querySelector('path').setAttribute('transform', `rotate(${(Math.atan2(dir.x, dir.y) * 180 / Math.PI).toFixed(1)}) scale(${Math.max(0.35, Math.hypot(dir.x, dir.y)).toFixed(2)})`); }
      const strong = hole && hole.radii < 3e4;
      note.textContent = g === Infinity ? 'Behind the horizon nothing can hover.'
        : strong ? `What an engine must push to hover here. Feet pulled ${fmtSmall(hole.tide)} m/s² harder than the head, 2 m apart.` : text;
    },
  };
}
