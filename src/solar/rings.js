// Rings: a flat swarm of grains, as deep at every radius as a table says. Seen from the sunlit side they are bright where they
// are deep; from behind the light comes through where they are thin. Saturn's table is measured (tools/worlds/build-giants.py),
// the others are made here. The globe asks the same table how much of the Sun gets through to it (giants.js).
import * as THREE from 'three';

// uRing: first and last radius of the table, is there one, share of made-up fine ringlets
export const RING_GLSL = /* glsl */`
uniform sampler2D tRing; uniform vec4 uRing;
// optical depth straight through at radius r, over a width w
float ringDepth(float r, float w) {
  float t = (r - uRing.x) / (uRing.y - uRing.x), e = w / (uRing.y - uRing.x), d = 0.0; if (t < 0.0 || t > 1.0) return 0.0;
  for (int i = -2; i <= 2; i++) d += textureLod(tRing, vec2(t + 0.22 * e * float(i), 0.75), 0.0).r;
  return d * 0.5;
}`;
const FRAG = /* glsl */`
${RING_GLSL}
varying vec3 vP, vEye, vSun; uniform float uLight;
float dice(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float ripple(float x) { float i = floor(x), f = fract(x); return mix(dice(i), dice(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vP.xz), px = max(fwidth(r), 1e-6), t = (r - uRing.x) / (uRing.y - uRing.x); if (t < 0.0 || t > 1.0) discard;
  vec3 eye = normalize(vEye - vP), sun = normalize(vSun);
  float tau = ringDepth(r, px), fine = 0.0;
  // ringlets finer than the telescope could see: made up. The deep rings are full of them
  for (int k = 0; k < 4; k++) { float f = 260.0 * pow(3.1, float(k)), see = smoothstep(0.7, 0.25, f * px); if (see <= 0.0) break; fine += see * (ripple(r * f + 40.0 * float(k)) - 0.5) * (k == 0 ? 0.8 : 0.55); }
  tau *= exp(uRing.w * fine * 1.5);
  if (tau < 0.002) discard;
  float mu = max(abs(eye.y), 0.06), mu0 = max(abs(sun.y), 0.14), cosine = dot(eye, sun);
  vec3 grain = texture2D(tRing, vec2(t, 0.25)).rgb * (1.0 + 0.28 * uRing.w * fine); float cover = 1.0 - exp(-tau / mu);
  float back = 1.0 - exp(-tau * (1.0 / mu + 1.0 / mu0)), through = 0.55 * exp(-0.5 * tau / max(mu0, 0.28)) * cover;
  // (fine dust shines when the Sun stands behind it; at full light the grains hide their own shadows)
  float light = (eye.y * sun.y > 0.0 ? back : through) * (1.0 + 2.2 * pow(max(-cosine, 0.0), 6.0) * exp(-tau) + 0.25 * smoothstep(0.985, 1.0, cosine));
  float along = -dot(vP, sun), lit = 1.0;
  if (along > 0.0) lit = smoothstep(0.985, 1.012, sqrt(max(dot(vP, vP) - along * along, 0.0)));       // the globe's shadow
  vec3 c = grain * 1.05 * light * lit * uLight + grain * 0.03 * cover * (r < 2.0 ? 1.0 : 4.0 / (r * r));       // (and a little light from the globe)
  gl_FragColor = vec4(c / max(cover, 1e-3), 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = cover;
}`;
// All in the space of the unit globe: a flattened planet is a ball there, and so is its shadow
export function ringMesh(table, { LOG_V, LOG_F }) {
  const geo = new THREE.RingGeometry(table.inner, table.outer, 256, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { tRing: { value: table.map }, uRing: { value: new THREE.Vector4(table.inner, table.outer, 1, table.fine ?? 0) }, uSunPos: { value: new THREE.Vector3() }, uLight: { value: 1 } },
    vertexShader: `${LOG_V} varying vec3 vP, vEye, vSun; uniform vec3 uSunPos;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); mat4 back = inverse(modelMatrix); vP = position; vEye = (back * vec4(cameraPosition, 1.0)).xyz; vSun = mat3(back) * normalize(uSunPos - modelMatrix[3].xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `${LOG_F} ${FRAG}`, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 4; m.userData.table = table;
  table.wait?.then((map) => { mat.uniforms.tRing.value = map; });
  return m;
}
const texture = (px, n) => Object.assign(new THREE.DataTexture(px, n, 2, THREE.RGBAFormat), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
// a table from a function: depth(t) 0 to 2.5 and grain(t) [r, g, b] linear, t from 0 at the inner edge to 1
export function ringTable({ inner, outer, fine }, depth, grain, n = 512) {
  const px = new Uint8Array(8 * n);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, g = grain(t); for (let c = 0; c < 3; c++) px[4 * i + c] = 255 * Math.min(1, Math.max(0, g[c])); px[4 * (n + i)] = 255 * Math.min(1, Math.max(0, depth(t) / 2.5)); }
  return { inner, outer, fine, map: texture(px, n) };
}
// Saturn's: from the picture, whose radii count in radii of the equator; the page's globe is as large as the mean radius
export function saturnTable(radiusKm) {
  const k = 60268 / radiusKm, t = { inner: 1.11 * k, outer: 2.35 * k, fine: 1, map: texture(new Uint8Array(8), 1) };
  t.wait = (async () => {
    const r = await fetch(`${import.meta.env?.BASE_URL ?? '/'}worlds/saturn-rings.png`); if (!r.ok) throw new Error(r.status);
    const i = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(i.width, 2), x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, i.width, 2).data, px = new Uint8Array(d), lin = (v) => { v /= 255; return 255 * (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); };
    for (let k = 0; k < 4 * i.width; k++) if (k % 4 < 3) px[k] = lin(d[k]) + 0.5;
    return (t.map = texture(px, i.width));
  })().catch((e) => { console.warn('The rings of Saturn are made up:', e); return (t.map = ringTable(t, (u) => (u > 0.12 && u < 0.33 ? 0.1 : u < 0.68 && u >= 0.33 ? 1.6 : u > 0.74 && u < 0.935 ? 0.5 : 0), () => [0.5, 0.46, 0.4]).map); });
  return t;
}
// Uranus': thin, dark, nearly all of the light in the outermost one (epsilon)
export const uranusTable = (r) => ringTable({ inner: r.inner - 0.4, outer: r.outer, fine: 0 }, (t) => { const at = r.inner - 0.4 + t * (r.outer - r.inner + 0.4), line = (c, w, d) => d * Math.exp(-(((at - c) / w) ** 2)); return line(2.017, 0.0032, 1.6) + line(1.904, 0.0016, 0.5) + line(1.878, 0.0016, 0.5) + line(1.860, 0.0016, 0.4) + line(1.800, 0.0016, 0.6) + line(1.763, 0.0016, 0.6) + line(1.679, 0.0013, 0.4) + line(1.665, 0.0013, 0.4) + line(1.650, 0.0013, 0.4); }, () => [0.06, 0.06, 0.062], 2048);
// Rings of invented planets: a few broad ones with gaps, by the number seed. style 0: ice like Saturn's, 1: dark and dusty
export function madeTable(r, seed, tint) {
  let s = (Math.abs(seed) * 7919) % 2147483647 | 0 || 1; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, n = 3 + Math.floor(3 * rnd()), cut = [0]; for (let i = 0; i < n; i++) cut.push(cut[i] + 0.4 + rnd());
  const bands = Array.from({ length: n }, (_, i) => ({ a: cut[i] / cut[n], b: (cut[i + 1] - 0.04 - 0.14 * rnd()) / cut[n], d: (r.style ? 0.5 : 1.5) * (0.12 + rnd() ** 1.5) })), wave = Array.from({ length: 6 }, () => [20 + 160 * rnd(), 6.28 * rnd()]);
  const white = r.style ? 0.16 : 0.5, step = (x) => Math.min(1, Math.max(0, x));
  return ringTable({ inner: r.inner, outer: r.outer, fine: 0.8 }, (t) => bands.reduce((v, b) => v + b.d * step((t - b.a) / 0.012) * step((b.b - t) / 0.012), 0) * (1 + 0.12 * wave.reduce((v, [f, p]) => v + Math.sin(f * t + p), 0)), (t) => tint.map((c) => white * (0.65 + 0.35 * c) * (0.85 + 0.15 * Math.sin(7 * t + seed))));
}
