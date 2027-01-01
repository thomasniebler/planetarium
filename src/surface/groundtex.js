// Tileable close-up textures for the ground and the rocks: scans (tools/surface/build-ground.py), and until they are
// loaded, painted ones. The latter are painted once by the graphics card and then shared by all
// worlds (normal quality only; LOW keeps its per-pixel noise). Compared with noise evaluated per pixel they can hold
// far more detail – single stones, grains, blades, fractures – and they are filtered properly (mipmaps, anisotropy),
// so the ground stays crisp at grazing angles instead of smearing or crawling.
//
// Each texel: r = brightness (0.5 = unchanged), g, b = slope dh/du, dh/dv (0.5 = flat, +-2 at the ends; the height is
// measured in tile widths, so the slope is right at every scale), a = openness (dark in the gaps between the stones).
// A second, smaller picture of each scan (<name>-c) holds what makes it a material: r, g = red and blue of its hue
// against its own mean (0.5 = the same; the world's colour is multiplied in), b = height, a = roughness. Until it is there: no change, and quite rough.
import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';
import { LEAN, handOver } from '../common/gfx.js';

// Everything below repeats exactly after one tile: lattice coordinates are taken modulo the number of cells per tile.
const TILE_NOISE = /* glsl */`
float ph(vec2 i, float per, float s) { return sh21(mod(i, per) + s * 17.31 + 0.5); }
float pvn(vec2 uv, float per, float s) {
  vec2 p = uv * per, i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(ph(i, per, s), ph(i + vec2(1, 0), per, s), u.x), mix(ph(i + vec2(0, 1), per, s), ph(i + vec2(1, 1), per, s), u.x), u.y) * 2.0 - 1.0;
}
float pfbm(vec2 uv, float per, int oct, float s) {
  float a = 0.5, h = 0.0;
  for (int k = 0; k < 9; k++) { if (k >= oct) break; h += a * pvn(uv, per, s + float(k)); per *= 2.0; a *= 0.5; }
  return h;
}
// Stones: one per cell (where the dice say so), flattened domes with an uneven outline. Returns height in cell widths
// and the stone's own random number.
vec2 pstones(vec2 uv, float per, float dens, float s) {
  vec2 p = uv * per, i = floor(p), f = p - i, best = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    float r0 = ph(i + g, per, s);
    if (r0 > dens) continue;
    float r1 = ph(i + g, per, s + 1.0), r2 = ph(i + g, per, s + 2.0), r3 = ph(i + g, per, s + 3.0);
    vec2 d = g + 0.2 + 0.6 * vec2(r1, r2) - f;
    float an = r3 * 6.283, ca = cos(an), sa = sin(an);
    d = vec2(ca * d.x + sa * d.y, (ca * d.y - sa * d.x) * (1.1 + 0.7 * r1));
    float rad = 0.14 + 0.36 * r2 * r2;
    // a superellipse with a few flats reads as a broken stone, a circle as a bubble
    float a2 = atan(d.y, d.x), q = length(d) / (rad * (1.0 + 0.13 * cos(a2 * 3.0 + r1 * 40.0) + 0.08 * cos(a2 * 5.0 + r2 * 60.0)));
    float h = rad * 0.75 * (1.0 - pow(min(q, 1.0), 3.5)) * (1.0 + 0.25 * dot(d, vec2(r1 - 0.5, r3 - 0.5)) / rad);
    if (h > best.x) best = vec2(h, fract(r0 * 91.7));
  }
  return best;
}
// distance to the nearest cell border, and the cell's random number (fractures)
vec2 pcrack(vec2 uv, vec2 per2, float s) {
  vec2 p = uv * per2, i = floor(p), f = p - i; float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per2);
    vec2 r = g + vec2(sh21(c + s), sh21(c + s + 19.7)) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = sh21(c + s + 7.3); } else if (d < d2) d2 = d;
  }
  return vec2(sqrt(d2) - sqrt(d1), id);
}`;

// vec2 surf(uv) = (height in tile widths, brightness around 1)
const PAINT = {
  // loose ground: dust, grit, and stones of four sizes half sunk in it
  stones: `vec2 surf(vec2 uv) {
    vec2 w = uv + 0.006 * vec2(pvn(uv, 9.0, 40.0), pvn(uv, 9.0, 41.0));
    float base = 0.022 * pfbm(uv, 5.0, 7, 1.0), grit = pfbm(uv, 90.0, 3, 9.0);
    float h = base, c = 0.93 + 0.12 * pfbm(uv, 7.0, 4, 20.0) + 0.16 * grit;
    float per = 9.0, dens = 0.32;
    for (int k = 0; k < 4; k++) {
      vec2 st = pstones(w, per, dens, 50.0 + float(k) * 7.0);
      float sh = st.x / per * 0.8 - 0.012 / per * 9.0 * 0.12;
      if (st.x > 0.01 && base + sh > h) { h = base + sh + 0.0011 * pfbm(uv, 60.0, 3, 3.0); c = 0.72 + 0.5 * st.y + 0.18 * grit; }
      per *= 2.3; dens += 0.09;
    }
    return vec2(h + 0.0007 * grit, c);
  }`,
  // fine ground: sand and dust, single grains, shallow dimples
  sand: `vec2 surf(vec2 uv) {
    float a = pfbm(uv, 6.0, 8, 2.0), g = pvn(uv, 256.0, 4.0), g2 = pvn(uv, 170.0, 5.0);
    float d = pfbm(uv, 24.0, 4, 12.0);
    vec2 st = pstones(uv, 40.0, 0.16, 80.0);
    float h = 0.016 * a - 0.004 * max(d, 0.0) + 0.00045 * g + 0.0005 * g2 + st.x / 40.0 * 0.4;
    return vec2(h, 0.97 + 0.12 * a + 0.09 * g + 0.07 * g2 + (st.x > 0.02 ? 0.25 * (st.y - 0.6) : 0.0));
  }`,
  // bare rock, u along the bedding and v up: layers of uneven hardness, fractures, spalled faces
  rock: `vec2 surf(vec2 uv) {
    vec2 q = uv + 0.035 * vec2(pfbm(uv, 4.0, 4, 60.0), pfbm(uv, 4.0, 4, 61.0));
    vec2 big = pcrack(q, vec2(4.0, 6.0), 3.0), mid = pcrack(q + 0.01 * pvn(uv, 30.0, 8.0), vec2(9.0, 15.0), 5.0), fine = pcrack(q, vec2(24.0, 34.0), 11.0);
    float lay = pvn(vec2(q.x * 0.25, q.y), 28.0, 21.0) * 0.6 + pvn(vec2(0.0, q.y), 64.0, 22.0) * 0.4;
    float h = 0.055 * big.y + 0.02 * mid.y + 0.004 * fine.y + 0.008 * lay + 0.03 * pfbm(uv, 6.0, 8, 30.0);
    float ck = smoothstep(0.07, 0.0, big.x) * 0.014 + smoothstep(0.08, 0.0, mid.x) * 0.006 * step(0.35, mid.y);
    float c = 0.86 + 0.18 * big.y + 0.12 * mid.y + 0.14 * lay + 0.2 * pfbm(uv, 12.0, 7, 33.0);
    return vec2(h - ck, c * (1.0 - 22.0 * ck));
  }`,
  // short turf seen from above: layers of crossing blades over dark soil
  turf: `vec2 surf(vec2 uv) {
    float h = 0.012 * pfbm(uv, 6.0, 5, 70.0), c = 0.42 + 0.1 * pfbm(uv, 60.0, 3, 71.0), base = h;
    float per = 26.0;
    for (int k = 0; k < 5; k++) {
      vec2 p = uv * per, i = floor(p), f = p - i;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        float s = 100.0 + float(k) * 5.0, r1 = ph(i + g, per, s), r2 = ph(i + g, per, s + 1.0), r3 = ph(i + g, per, s + 2.0);
        vec2 d = f - g - vec2(r1, r2); float an = r3 * 6.283, ca = cos(an), sa = sin(an);
        d = vec2(ca * d.x + sa * d.y, ca * d.y - sa * d.x);
        float t = clamp(d.x / 0.95 + 0.5, 0.0, 1.0), w = 0.075 * (1.0 - t * 0.8);
        float e = abs(d.y - 0.18 * (t - 0.5) * (t - 0.5) * (r1 - 0.5) * 6.0);
        if (e < w && abs(d.x) < 0.475) {
          float bh = base + (0.006 + 0.011 * t + 0.003 * float(k)) * (1.0 - 0.35 * e / w);
          if (bh > h) { h = bh; c = 0.62 + 0.42 * t + 0.35 * (r2 - 0.5) + 0.05 * float(k); }
        }
      }
      per += 9.0;
    }
    return vec2(h, c * 1.42);
  }`,
};

// Which scans are kept at 2K: the n asked for last. want(name): is it to be loaded now, and which ones have to go for it?
export const SHARP = 12;         // (one world asks for up to 9, some of them the smaller pictures of hue and height)
export function sharpList(n) {
  const list = [];
  return {
    has: (name) => list.includes(name), lost(name) { const i = list.indexOf(name); if (i >= 0) list.splice(i, 1); },
    want(name) { const i = list.indexOf(name), now = i < 0; if (!now) list.splice(i, 1); list.push(name); return { now, drop: list.splice(0, Math.max(0, list.length - n)) }; },
  };
}

const cache = new WeakMap();   // renderer -> { name: texture }

// size: texels per side
export function groundTextures(renderer, size = 1024) {
  let set = cache.get(renderer);
  if (set) return set;
  set = {};
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const prev = renderer.getRenderTarget(), auto = renderer.autoClear;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const name of Object.keys(PAINT)) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uE: { value: 1 / size } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `${GLSL_NOISE.replace(/\/\/ Bump the[\s\S]*$/, '')}${TILE_NOISE}
        ${PAINT[name]}
        uniform float uE; varying vec2 vUv;
        void main() {
          vec2 a = surf(vUv), b = surf(vUv + vec2(uE, 0.0)), c = surf(vUv + vec2(0.0, uE));
          vec2 sl = vec2(b.x - a.x, c.x - a.x) / uE;
          // openness: how far the point lies below its surroundings
          float ring = 0.0;
          for (int k = 0; k < 6; k++) { float t = float(k) * 1.0472; ring += surf(vUv + vec2(cos(t), sin(t)) * 0.011).x; }
          float open = clamp(1.0 - (ring / 6.0 - a.x) * 65.0, 0.25, 1.0);
          gl_FragColor = vec4(clamp(a.y * 0.5, 0.0, 1.0), clamp(sl * 0.25 + 0.5, 0.0, 1.0), open);
        }`,
      depthTest: false, depthWrite: false,
    });
    const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso });
    quad.material = mat;
    renderer.setRenderTarget(rt); renderer.autoClear = true; renderer.render(scene, cam);
    mat.dispose();
    set[name] = rt.texture;
  }
  renderer.setRenderTarget(prev); renderer.autoClear = auto;
  quad.geometry.dispose();
  // The painted textures are what a world starts with (and keeps, should a picture not load); scans of real ground
  // take their place as they arrive. Hence uniforms: { value: texture }, shared by all materials.
  const plain = new THREE.DataTexture(new Uint8Array([128, 128, 255, 217]), 1, 1); plain.needsUpdate = true;
  const u = Object.fromEntries(Object.entries({ ...set, regolith: set.stones, scree: set.stones, snow: set.sand, strata: set.rock, basalt: set.rock, granite: set.rock, leaves: set.turf, needles: set.turf, straw: set.turf, lichen: set.rock, clay: set.sand })
    .flatMap(([k, value]) => [[k, { value }], [`${k}-c`, { value: plain }]])), asked = new Set();
  // First the scan at 1K, so that there is soon something to see, then the same at 2K. Telephones on Standard stay with the first (gfx.js, LEAN); but a 2K scan
  // takes 22 MB on the graphics card, so only the latest SHARP of them stay, and worlds left behind go back to 1K.
  const load = (file) => new Promise((done, fail) => new THREE.ImageLoader().load(`${import.meta.env.BASE_URL}surface/${file}.avif`, (img) => {
    const t = handOver(new THREE.Texture(img));
    Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: aniso, needsUpdate: true });
    (img.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => done(t));       // (unpacked beside the page, not in the middle of a frame)
  }, undefined, fail));
  const plan = sharpList(SHARP), small = {};
  const sharpen = (name) => {
    if (LEAN) return;            // (nine of them are 200 MB)
    const { now, drop } = plan.want(name);
    for (const old of drop) if (u[old].value !== small[old] && small[old]) { const t = u[old].value; u[old].value = small[old]; t.dispose(); }
    if (now) load(`${name}-2k`).then((t) => { if (plan.has(name) && u[name].value === small[name]) u[name].value = t; else t.dispose(); }, () => plan.lost(name));      // (no longer wanted, or another request was quicker)
  };
  const lib = {
    use(name) {
      if (!asked.has(name)) { asked.add(name); load(name).then((t) => { small[name] = u[name].value = t; sharpen(name); }, () => {}); }
      else if (small[name]) sharpen(name);
      return u[name];
    },
  };
  cache.set(renderer, lib);
  return lib;
}

// their hue (a factor on the colour) and roughness, at two sizes
export const HUE_GLSL = /* glsl */`
vec3 grgb(vec2 rb) { rb *= 2.0; return vec3(rb.x, (1.0 - 0.3 * rb.x - 0.11 * rb.y) / 0.59, rb.y); }
vec4 gtint(vec4 a, vec4 b) { return vec4(grgb(a.rg) * mix(vec3(1.0), grgb(b.rg), 0.7), a.a); }
vec4 ghue(sampler2D t, vec2 p, float size) { return gtint(texture2D(t, p / size), texture2D(t, (GR1 * p) / (size * 5.3) + 0.37)); }
vec4 gcliffhue(sampler2D t, vec3 p, vec3 n, float size) {
  vec2 bw = abs(n.xz); bw = pow(bw, vec2(3.0)); bw /= max(bw.x + bw.y, 1e-4);
  return gtint(mix(texture2D(t, p.xy / size + 0.5), texture2D(t, p.zy / size), bw.x), mix(texture2D(t, p.xy / (size * 6.7) + 0.8), texture2D(t, p.zy / (size * 6.7) + 0.3), bw.x));
}
// Relief within an arm's reach of the camera: where the line of sight first meets the scanned heights. p: the place on a
// flat ground, k: how much of the second scan lies there, V: towards the eye, deep: metres from the lowest to the highest
// of each, fw: metres per pixel. Returns the place seen; h: its height, m (0: the top).
float gheight(sampler2D a, sampler2D b, vec2 p, vec2 size, float k, vec2 deep, vec2 lod) {
  return mix((textureLod(a, p / size.x, lod.x).b - 1.0) * deep.x, (textureLod(b, (p + 3.7) / size.y, lod.y).b - 1.0) * deep.y, k);
}
vec2 grelief(sampler2D a, sampler2D b, vec2 p, vec2 size, float k, vec3 V, vec2 deep, float fw, out float h) {
  const float N = 9.0;
  vec2 lod = max(vec2(0.0), log2(fw * vec2(textureSize(a, 0).x, textureSize(b, 0).x) / size)), way = -V.xz / max(V.y, 0.22); float D = mix(deep.x, deep.y, k), y = 0.0, was = 0.0;
  h = gheight(a, b, p, size, k, deep, lod);
  for (float i = 1.0; i <= N; i++) {
    if (h >= y) break;
    was = h - y; y = -D * i / N; h = gheight(a, b, p - way * y, size, k, deep, lod);
  }
  float t = was < 0.0 ? clamp((h - y) / max(h - y - was, 1e-5), 0.0, 1.0) : 0.0;     // between the last two steps
  y += t * D / N; h = min(h, 0.0); return p - way * y;
}
// share of the sun that the stones next to it leave to a place at height h
float gshade(sampler2D a, sampler2D b, vec2 p, vec2 size, float k, vec3 S, vec2 deep, float fw, float h) {
  vec2 lod = max(vec2(0.0), log2(fw * vec2(textureSize(a, 0).x, textureSize(b, 0).x) / size)), way = S.xz / max(S.y, 0.12); float D = mix(deep.x, deep.y, k), over = 0.0;
  for (float i = 1.0; i <= 5.0; i++) { float up = -h * i / 5.5; over = max(over, (gheight(a, b, p + way * up, size, k, deep, lod) - h - up) * (1.2 - i * 0.14)); }
  return 1.0 - smoothstep(0.02, 0.22, over / D);
}`;

// Reading them: three sizes at once, turned against each other so that no repetition shows. The result is
// (slope x, slope z, brightness factor, openness) for ground seen from above ...
export const GROUND_GLSL = /* glsl */`
const mat2 GR1 = mat2(0.7986, 0.6018, -0.6018, 0.7986), GR2 = mat2(0.2675, -0.9636, 0.9636, 0.2675);
vec4 gtap(sampler2D t, vec2 p) { vec4 s = texture2D(t, p); s.gb = (s.gb - 0.5) * 4.0; return s; }
vec4 gfrom(vec4 a, vec4 b, vec4 c, vec3 w) {
  vec2 sl = a.gb * w.x + (b.gb * GR1) * w.y + (c.gb * GR2) * w.z;
  float br = (1.0 + (a.r * 2.0 - 1.0) * w.x) * (1.0 + (b.r * 2.0 - 1.0) * w.y) * (1.0 + (c.r * 2.0 - 1.0) * w.z);
  return vec4(sl, br, mix(1.0, a.a, w.x) * mix(1.0, b.a, w.y * 0.8));
}
// The largest size grows with the distance, so that a tile never covers less than some 400 pixels: from afar or from the
// air it would show as a weave otherwise. Each size is turned and shifted, and fades into the next. fw: metres per pixel.
vec4 gfar(sampler2D t, vec2 p, float period, float fw) {
  float o = log2(max(1.0, fw * 400.0 / period)), i = floor(o), f = smoothstep(0.25, 0.75, o - i);
  if (o < 0.25) return gtap(t, p / period);
  vec2 dx = dFdx(p), dy = dFdy(p); vec4 s = vec4(0.0);
  for (float k = 0.0; k < 2.0; k++) {
    float w = k == 0.0 ? 1.0 - f : f; if (w <= 0.0) continue;
    float n = i + k, z = 1.0 / (period * exp2(n)), c = cos(n * 2.1), q = sin(n * 2.1); mat2 R = mat2(c, q, -q, c);
    vec4 a = textureGrad(t, (R * p) * z + n * 0.37, (R * dx) * z, (R * dy) * z); a.gb = ((a.gb - 0.5) * 4.0) * R; s += a * w;
  }
  return s;
}
// the smaller ones go before one could count their tiles
float gseen(float period, float fw) { return 1.0 - smoothstep(period / 160.0, period / 40.0, fw); }
vec4 gdetail(sampler2D t, vec2 p, float size, vec3 w, float fw) {
  w.xy *= vec2(gseen(size, fw), gseen(size * 5.3, fw)); vec4 no = vec4(0.5, 0.0, 0.0, 1.0);
  return gfrom(w.x > 0.0 ? gtap(t, p / size) : no, w.y > 0.0 ? gtap(t, (GR1 * p) / (size * 5.3) + 0.37) : no, gfar(t, GR2 * p + size * 4.0, size * 37.0, fw), w);
}
// ... and for steep faces, seen from the side (projected along x and along z, so that nothing is smeared downhill).
// Returns the change of the world normal in xyz; br, open as above.
vec3 gcliff(sampler2D t, vec3 p, vec3 n, float size, float fw, out float br, out float open) {
  vec2 bw = abs(n.xz); bw = pow(bw, vec2(3.0)); bw /= max(bw.x + bw.y, 1e-4);
  // (only what is there is looked up: a face turned well away has no share, and small tiles none far off)
  const vec4 no = vec4(0.5, 0.0, 0.0, 1.0); vec4 x1 = no, x2 = no, x3 = no, z1 = no, z2 = no, z3 = no; float k1 = gseen(size, fw), k2 = gseen(size * 6.7, fw);
  if (bw.x > 0.004) { if (k1 > 0.0) x1 = mix(no, gtap(t, p.zy / size), k1); if (k2 > 0.0) x2 = mix(no, gtap(t, p.zy / (size * 6.7) + 0.3), k2); x3 = gfar(t, p.zy, size * 41.0, fw); }
  if (bw.y > 0.004) { if (k1 > 0.0) z1 = mix(no, gtap(t, p.xy / size + 0.5), k1); if (k2 > 0.0) z2 = mix(no, gtap(t, p.xy / (size * 6.7) + 0.8), k2); z3 = gfar(t, p.xy + size * 16.0, size * 41.0, fw); }
  vec2 sx = x1.gb * 0.6 + x2.gb * 0.8 + x3.gb * 0.9, sz = z1.gb * 0.6 + z2.gb * 0.8 + z3.gb * 0.9;
  br = mix(z1.r * z2.r * z3.r, x1.r * x2.r * x3.r, bw.x) * 8.0;
  open = mix(z1.a * z2.a, x1.a * x2.a, bw.x);
  return -(vec3(0.0, sx.y, sx.x) * bw.x + vec3(sz.x, sz.y, 0.0) * bw.y);
}
`;
