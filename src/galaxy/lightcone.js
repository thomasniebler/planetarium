// Local inertial coordinates: lengths in light-years, times in Julian years,
// c = 1. No cosmological expansion, gravitational delay or moving emitter.
export const LIGHT_RANGE_LY = 1000;
export const emissionTime = (observerYear, distanceLy) => observerYear - distanceLy;
const norm = v => Math.hypot(...v);
const dot = (a,b) => a.reduce((s,x,i) => s + x*b[i], 0);

// Solve |p + f(q-p)|² = (t + f*dt)² for each sampled linear flight segment.
// Stable quadratic roots, half-open interval (0, 1], so events on a frame
// boundary aren't duplicated. Superluminal fictional paths can hit twice.
export function lightCrossings(p, q, t, dt) {
  if (!(dt > 0) || t < 0) return [];
  const d = q.map((x,i) => x-p[i]);
  const a = dot(d,d)-dt*dt, b = 2*(dot(p,d)-t*dt), c = dot(p,p)-t*t;
  const tolerance = 1e-12 * Math.max(Math.abs(a),Math.abs(b),Math.abs(c),1e-24);
  let roots = [];
  if (Math.abs(a) <= tolerance) {
    if (Math.abs(b) > tolerance) roots = [-c/b];
  } else {
    const disc = b*b-4*a*c;
    if (disc >= 0) {
      const s = -0.5*(b + (b < 0 ? -1 : 1)*Math.sqrt(disc));
      roots = s ? [s/a,c/s] : [-b/(2*a)];
    }
  }
  return roots.filter(f => f > 1e-10 && f <= 1+1e-10).map(f => Math.min(1,f)).sort((x,y) => x-y)
    .filter((f,i,r) => !i || f-r[i-1] > 1e-9)
    .map(f => {
      const time = t+f*dt, pos = p.map((v,i) => v+f*d[i]);
      const slope = 2*a*f+b;
      return { time, distanceLy: norm(pos), pos, kind: Math.abs(slope) <= tolerance ? 'touch' : slope < 0 ? 'receive' : 'overtake' };
    });
}
export function createLightClock(initialPosition) {
  let prev = initialPosition.slice(), age = 0, events = [];
  if (norm(prev) < 1e-12) events.push({ time: 0, distanceLy: 0, pos: prev.slice(), kind: 'receive' });
  return {
    get age() { return age; },
    get events() { return events.slice(); },
    advance(position, dt) {
      if (!(dt > 0)) return [];
      const hits = lightCrossings(prev,position,age,dt);
      age += dt;
      prev = position.slice();
      events.push(...hits);
      events = events.slice(-64); // bounded event history
      return hits;
    },
  };
}
