// Shared geometry / lighting spectrum. All distances in metres, time in seconds.
// The second harmonic is an inexpensive Stokes-like crest shape, not a fluid solver.
export const SWELL = Object.freeze([
  [0.12, 0.62, 0.31, 0.0], [0.25, 0.31, 0.86, 2.2],
  [0.52, 0.15, -0.37, 1.1], [1.18, 0.065, 1.6, 3.4],
  [2.8, 0.024, -1.02, 4.9], [6.2, 0.009, 2.1, 0.7],
].map(Object.freeze));

export function sampleSwell(x, z, t, g = 9.81, amp = 1, count = SWELL.length) {
  let h = 0, dx = 0, dz = 0;
  for (const [k, a, angle, offset] of SWELL.slice(0, count)) {
    const d = [Math.cos(angle), Math.sin(angle)];
    const p = k * (x * d[0] + z * d[1]) - Math.sqrt(Math.max(0.001, g) * k) * t + offset;
    h += amp * a * (Math.sin(p) - 0.22 * Math.cos(2 * p));
    const s = amp * a * k * (Math.cos(p) + 0.44 * Math.sin(2 * p));
    dx += s * d[0]; dz += s * d[1];
  }
  return { h, dx, dz };
}

// Analytic derivative of the same height function. Pixel footprint filters the
// unresolved waves only in the fragment shader; vertex displacements use long swells.
const f = n => Number(n).toFixed(8);
export const WAVE_GLSL = /* glsl */`
uniform float uTime, uAmp, uGravity;
uniform vec2 uWaveOrigin;
// height, dH/dx, dH/dz
vec3 swell(vec2 p, float footprint) {
  vec3 v = vec3(0.0);
  ${SWELL.map(([k,a,angle,offset], i) => `
  ${i === 3 ? '#ifndef WATER_LOW' : ''}
  {
    vec2 d = vec2(${f(Math.cos(angle))}, ${f(Math.sin(angle))});
    float k = ${f(k)}, a = ${f(a)} * uAmp;
    float phase = k * dot(p, d) - sqrt(max(uGravity, 0.001) * k) * uTime + ${f(offset)};
    float keep = 1.0 - smoothstep(0.4, 2.0, footprint * k);
    float h = sin(phase) - 0.22 * cos(2.0 * phase);
    float slope = k * (cos(phase) + 0.44 * sin(2.0 * phase));
    v += a * keep * vec3(h, slope * d);
  }
  ${i === SWELL.length-1 ? '#endif' : ''}`).join('\n')}
  return v;
}`;

// The layer of what is drawn after the water: the water itself needs the finished picture of everything behind it (post.js).
export const AFTER = 1;

// What light does in water. ABSORB: how much is lost per metre, red first. caustic(): the net of light that waves cast on
// the bottom, about 1 on average (a pattern that looks right, not refraction traced through the waves).
export const UNDER_GLSL = /* glsl */`
const vec3 ABSORB = vec3(0.42, 0.13, 0.085);
float caustic(vec2 p, float t) {
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    p = mat2(0.8, -0.6, 0.6, 0.8) * p * 1.3 + 1.7;
    vec2 w = p + 0.8 * vec2(sin(p.y * 1.3 + t * (1.0 + 0.2 * float(i))), sin(p.x * 1.2 - t * 0.9));
    float r = 1.0 - abs(sin(w.x + 0.9 * sin(w.y)));
    s += r * r * r * r;
  }
  return 0.55 + 0.62 * s;
}`;
