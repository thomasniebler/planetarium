// The gauge while driving: speed, booster, load, air time, and which way the ship lies. One small canvas over the picture.
export function createGauge() {
  const W = 250, H = 190; let el = null, x = null, wait = 0, shown = 0, placeT = 0;
  // beside the page's menu, not under it
  function place() { const m = document.querySelector('.lil-gui.root, .lil-gui.lil-root, .lil-gui'), r = m?.getBoundingClientRect(); el.style.right = `${r && r.bottom > innerHeight - H - 44 && r.right > innerWidth - W ? Math.round(innerWidth - r.left + 12) : 18}px`; }
  function make() {
    el = document.createElement('canvas'); const k = 2; el.width = W * k; el.height = H * k; el.id = 'car-gauge'; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Speedometer');
    el.style.cssText = `position:fixed;right:18px;bottom:44px;width:${W}px;height:${H}px;z-index:3;pointer-events:none;display:none`;
    document.body.append(el); x = el.getContext('2d'); x.scale(k, k);
  }
  const A0 = Math.PI * 0.78, A1 = Math.PI * 2.22, F = (s, w = 600) => `${w} ${s}px system-ui, "Segoe UI", sans-serif`;
  return {
    show(on) { if (on && !el) make(); if (el) { el.style.display = on ? 'block' : 'none'; placeT = 0; } },
    draw(dt, s) {
      if (!el || (wait -= dt) > 0) return; wait = 0.033;
      if ((placeT -= 0.033) <= 0) { placeT = 0.5; place(); }
      shown += (s.kmh - shown) * 0.5;
      const max = Math.max(60, Math.ceil(s.top * 1.12 / 40) * 40), cx = 150, cy = 98, r = 78, at = (v) => A0 + (A1 - A0) * Math.min(1, v / max);
      x.clearRect(0, 0, W, H);
      const bg = x.createRadialGradient(cx, cy, 20, cx, cy, r + 14); bg.addColorStop(0, 'rgba(6,10,16,.78)'); bg.addColorStop(0.85, 'rgba(6,10,16,.6)'); bg.addColorStop(1, 'rgba(6,10,16,0)');
      x.fillStyle = bg; x.beginPath(); x.arc(cx, cy, r + 14, 0, 7); x.fill();
      x.lineCap = 'butt'; x.lineWidth = 7; x.strokeStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.arc(cx, cy, r, A0, A1); x.stroke();
      const hot = s.boost > 0.3; x.strokeStyle = hot ? '#ff7a2a' : '#eaf2fb'; x.beginPath(); x.arc(cx, cy, r, A0, Math.max(A0 + 0.001, at(shown))); x.stroke();
      const step = max > 240 ? 80 : max > 120 ? 40 : 20; x.fillStyle = 'rgba(223,230,240,.75)'; x.font = F(10.5, 500); x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let v = 0; v <= max; v += step / 2) {
        const a = at(v), big = v % step === 0, r0 = r - (big ? 13 : 9); x.strokeStyle = 'rgba(223,230,240,.55)'; x.lineWidth = big ? 1.6 : 1;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5)); x.stroke();
        if (big) x.fillText(String(v), cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24));
      }
      x.fillStyle = '#fff'; x.font = F(42, 700); x.fillText(String(Math.round(shown)), cx, cy + 2);
      x.fillStyle = 'rgba(223,230,240,.75)'; x.font = F(11, 500); x.fillText('km/h', cx, cy + 27);
      // booster under the dial
      x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(cx - 34, cy + 45, 68, 5); x.fillStyle = s.fuel < 0.25 ? '#ff5a3a' : '#ff9a3c'; x.fillRect(cx - 34, cy + 45, 68 * s.fuel, 5);
      x.fillStyle = 'rgba(223,230,240,.7)'; x.font = F(9.5, 500); x.fillText('booster', cx, cy + 58);
      // to the left: way back to the ship, load, air time
      x.save(); x.translate(34, 48); x.rotate(-s.bearing); x.fillStyle = '#ffb648'; x.beginPath(); x.moveTo(0, -13); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.fill(); x.restore();
      x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 4; x.fillStyle = '#fff'; x.font = F(12, 600);
      x.fillText(s.far < 1000 ? `${Math.round(s.far)} m` : `${(s.far / 1000).toFixed(1)} km`, 34, 74); x.font = F(9.5, 500); x.fillText('to the ship', 34, 87);
      x.font = F(12, 600); x.fillText(`${s.g.toFixed(1)} g`, 34, 108);
      if (s.air > 0.4) { x.fillStyle = '#ffd27a'; x.font = F(15, 700); x.fillText(`${s.air.toFixed(1)} s in the air · ${s.height.toFixed(s.height < 10 ? 1 : 0)} m`, W / 2, H - 9); }
      x.shadowBlur = 0;
    },
  };
}
