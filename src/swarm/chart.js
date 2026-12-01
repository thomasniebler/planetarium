// Multi-series line chart on a canvas: one series per algorithm, legend above, crosshair + tooltip listing every
// series at the hovered snapshot, and a vertical marker for the snapshot shown in the 3D view.
const INK = '#f0efec', INK2 = '#c3c2b7', MUTED = '#898781', GRID = '#2c2c2a', AXIS = '#383835';

export function lineChart(root, { onPick } = {}) {
  root.innerHTML = '<div class="ch-legend"></div><div class="ch-plot"><canvas></canvas><div class="ch-tip" role="status"></div></div>';
  const legend = root.querySelector('.ch-legend'), canvas = root.querySelector('canvas'), tip = root.querySelector('.ch-tip');
  const ctx = canvas.getContext('2d');
  const m = { l: 46, r: 12, t: 10, b: 24 };
  let W = 0, H = 0, data = null, hover = null, cursor = 0, highlight = null;

  function resize() {
    const r = root.querySelector('.ch-plot').getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.max(200, r.width); H = Math.max(120, r.height);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = 10 ** Math.floor(Math.log10(v)), f = v / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  const fmt = (v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${(v / 1e3).toFixed(0)}k` : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(v % 1 ? 1 : 0));

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!data) return;
    const { series, n, xLabel, unit } = data;
    let ymax = 0;
    for (const s of series) for (const v of s.values) if (v > ymax) ymax = v;
    ymax = niceMax(ymax * 1.05);
    const X = (k) => m.l + (k / Math.max(1, n - 1)) * (W - m.l - m.r), Y = (v) => H - m.b - (v / ymax) * (H - m.t - m.b);
    ctx.font = '10px system-ui, sans-serif'; ctx.lineWidth = 1;
    for (let q = 0; q <= 4; q++) {
      const v = (ymax * q) / 4;
      ctx.strokeStyle = q === 0 ? AXIS : GRID;
      ctx.beginPath(); ctx.moveTo(m.l, Math.round(Y(v)) + 0.5); ctx.lineTo(W - m.r, Math.round(Y(v)) + 0.5); ctx.stroke();
      ctx.fillStyle = MUTED; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(v), m.l - 6, Y(v));
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const [k, lab] of data.ticks) ctx.fillText(lab, X(k), H - m.b + 6);
    ctx.textAlign = 'left'; ctx.fillText(xLabel, m.l, H - m.b + 6 + 0) ;
    if (unit) { ctx.textBaseline = 'top'; ctx.fillText(unit, 4, 0); }

    // snapshot shown in the 3D view
    ctx.strokeStyle = 'rgba(240,239,236,0.35)'; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(Math.round(X(cursor)) + 0.5, m.t); ctx.lineTo(Math.round(X(cursor)) + 0.5, H - m.b); ctx.stroke();
    ctx.setLineDash([]);

    const ordered = [...series].sort((a, b) => (a.key === highlight) - (b.key === highlight));
    for (const s of ordered) {
      ctx.strokeStyle = s.color; ctx.lineWidth = s.key === highlight ? 2.5 : 1.5; ctx.lineJoin = 'round';
      ctx.globalAlpha = highlight && s.key !== highlight ? 0.75 : 1;
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      s.values.forEach((v, k) => (k ? ctx.lineTo(X(k), Y(v)) : ctx.moveTo(X(k), Y(v))));
      ctx.stroke();
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    if (hover !== null) {
      ctx.strokeStyle = INK2; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(X(hover)) + 0.5, m.t); ctx.lineTo(Math.round(X(hover)) + 0.5, H - m.b); ctx.stroke();
      for (const s of series) {
        ctx.fillStyle = s.color; ctx.strokeStyle = '#101216'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(X(hover), Y(s.values[hover]), 4, 0, 7); ctx.stroke(); ctx.fill();
      }
      tip.replaceChildren();
      const head = document.createElement('b'); head.textContent = data.xFormat(hover); tip.appendChild(head);
      const rows = [...series].sort((a, b) => b.values[hover] - a.values[hover]);
      for (const s of rows) {
        const row = document.createElement('div');
        const key = document.createElement('i'); key.style.background = s.color;
        const val = document.createElement('span'); val.className = 'v'; val.textContent = fmt(s.values[hover]);
        const name = document.createElement('span'); name.textContent = s.label;
        row.append(key, val, name); tip.appendChild(row);
      }
      tip.style.display = 'block';
      const x = X(hover);
      tip.style.left = `${x > W / 2 ? x - tip.offsetWidth - 12 : x + 12}px`;
    } else tip.style.display = 'none';
  }

  function setData(d) {
    data = d;
    legend.replaceChildren();
    for (const s of d.series) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ch-key' + (s.key === highlight ? ' on' : '');
      const k = document.createElement('i'); k.style.borderTop = `2px ${s.dash ? (s.dash[0] > 2 ? 'dashed' : 'dotted') : 'solid'} ${s.color}`;
      const t = document.createElement('span'); t.textContent = s.label;
      b.append(k, t);
      b.addEventListener('click', () => onPick?.(s.key));
      legend.appendChild(b);
    }
    draw();
  }

  const xToK = (e) => {
    const r = canvas.getBoundingClientRect();
    const k = Math.round(((e.clientX - r.left - m.l) / (W - m.l - m.r)) * ((data?.n ?? 1) - 1));
    return data && k >= 0 && k < data.n ? k : null;
  };
  canvas.addEventListener('pointermove', (e) => { hover = xToK(e); draw(); });
  canvas.addEventListener('pointerleave', () => { hover = null; draw(); });
  canvas.addEventListener('click', (e) => { const k = xToK(e); if (k !== null) onPick?.(null, k); });
  new ResizeObserver(resize).observe(root.querySelector('.ch-plot'));

  return {
    setData,
    setCursor(k) { if (k !== cursor) { cursor = k; draw(); } },
    setHighlight(key) { highlight = key; if (data) setData(data); },
  };
}
