// Atmosphere model shared by the sky dome, the aerial perspective (post pass / fog), the water reflections and the
// lights. It is an analytic single-scattering model of a plane-parallel, exponentially thinning atmosphere:
//
//   L(view) = E_sun * T_sun * (tauR * P_R(mu) + tauM * P_M(mu)) / tau * (1 - exp(-tau))      (+ a multiple-scatter term)
//
// where tau = tauR + tauM is the optical depth along the view ray (zenith optical depth x air mass), T_sun the
// transmittance towards the sun, P_R the Rayleigh phase function and P_M a Henyey-Greenstein lobe for dust/haze.
// The trick that makes it work for every world: the per-channel "Rayleigh" optical depth uses the world's sky colour
// as its spectrum (blue air on Earth, butterscotch dust-plus-gas on Mars, orange tholin haze on Titan), and the
// dust/haze term uses the haze colour as single-scattering albedo. Extinction then automatically reddens (or blues)
// the low sun: on Mars, where red is scattered more strongly, the sunset turns blue, as the rovers have photographed.
import * as THREE from 'three';
import { UMBRA_GLSL } from './eclipse-sky.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Kasten & Young (1989) relative air mass: ~1 at the zenith, ~38 at the horizon.
export function airmass(cosz) {
  const c = clamp(cosz, 0, 1), zDeg = Math.acos(c) * 180 / Math.PI;
  return 1 / (c + 0.50572 * Math.pow(Math.max(1e-3, 96.07995 - zDeg), -1.6364));
}

// Derive the per-world optical parameters from the landing spec (pressure, gravity, temperature, colours).
export function atmosphereParams(spec) {
  const c = spec.colors || {};
  const p = spec.pressureBar || 0, g = Math.max(0.05, spec.g || 9.81);
  const on = !!c.sky && p > 0.001;
  const kind = spec.airKind ?? spec.kind;   // the air is the planet's, whatever the ground at the site (site.js)
  // column mass relative to Earth's (p / g): what sets the optical depth of a well-mixed gas
  const column = (p / g) / (1.013 / 9.81);
  // scale height H = R T / (M g) with a rough molar mass (hydrogen for giants, CO2 for desert worlds, N2 otherwise)
  const M = kind === 'gas' ? 0.0023 : kind === 'desert' ? 0.044 : 0.029;
  const Hs = clamp(8.314 * (spec.tempK || 250) / (M * g), 2500, 60000);
  const sky = c.sky || [0, 0, 0], haze = c.haze || sky;
  // "Rayleigh" spectrum from the sky colour, sharpened (real Rayleigh goes as lambda^-4, a colour swatch is softer)
  const mx = Math.max(1e-3, ...sky);
  let spec3 = sky.map((v) => Math.pow(v / mx, 1.6));
  // Nitrogen-oxygen air (Earth-like, ocean and city worlds) is pulled halfway to a true lambda^-4 spectrum, so red is
  // scattered clearly less than green. With a swatch where red ~ green the low sun turns khaki instead of orange and
  // the whole sky goes sepia.
  if (['terran', 'ocean', 'city'].includes(kind)) spec3 = spec3.map((v, i) => 0.5 * v + 0.5 * [0.14, 0.36, 1][i]);
  const tauR0 = on ? clamp(0.27 * Math.pow(column, 0.7), 0.02, 4.5) : 0;
  // Mie / dust: a little everywhere there is air, a lot on desert worlds and in thick hazy atmospheres
  let tauM = on ? 0.05 * Math.sqrt(column) : 0;
  if (on && kind === 'desert') tauM += 0.3;
  if (on && kind === 'city') tauM += 0.03;
  if (on && kind === 'lava') tauM += 0.25;
  tauM = Math.min(tauM, 3);
  // fine dust scatters the light many times over: a dusty sky is about as bright as the ground under it (rover images)
  const dusty = on && kind === 'desert' ? 1 : 0;
  const hmx = Math.max(1e-3, ...haze);
  const albedo = haze.map((v) => clamp(0.35 + 0.65 * v / hmx, 0, 1));
  // dust grains much larger than the wavelength: strongly forward-scattering, more so at short wavelengths
  const gM = kind === 'desert' ? [0.62, 0.7, 0.84] : [0.72, 0.74, 0.76];
  // Thin, clean air scatters without absorbing (Rayleigh: extinction = scattering, so the low sun reddens). A thick
  // hazy atmosphere like Titan's mostly absorbs the colours it does not scatter (tholins eat the blue), so its
  // extinction is closer to grey and the sky stays the colour of its haze instead of turning complementary.
  const grey = clamp((tauR0 - 0.7) / 0.8, 0, 0.9);
  // Ozone takes a little orange and green out of long paths through Earth-like air: without it a low sun turns the sky
  // olive instead of orange and pink.
  const ozone = on && ['terran', 'ocean', 'city'].includes(kind) ? tauR0 / 0.27 : 0;
  const tauRx = spec3.map((v, i) => tauR0 * (v + (1 - v) * grey) + ozone * [0.012, 0.04, 0.002][i]);
  return {
    on, column, Hs, dusty,
    tauR: new THREE.Vector3(spec3[0] * tauR0, spec3[1] * tauR0, spec3[2] * tauR0),
    tauRx: new THREE.Vector3(...tauRx),
    tauMsca: new THREE.Vector3(albedo[0] * tauM, albedo[1] * tauM, albedo[2] * tauM),
    tauMext: tauM,
    gM: new THREE.Vector3(...gM),
    // thin haze ring at the limb for tenuous atmospheres (Pluto): no real sky colour but a haze colour
    thin: !c.sky && c.haze ? 1 : 0,
    hazeCol: new THREE.Color().fromArray(haze),
  };
}

// The air on its way from one state (a) to another (b), k: 0..1
export function mixAtmosphere(a, b, k) {
  const out = { ...(k < 0.5 ? a : b), on: a.on || b.on };
  for (const n in out) if (typeof a[n] === 'number' && typeof b[n] === 'number') out[n] = a[n] + (b[n] - a[n]) * k; else if (a[n]?.isVector3) out[n] = a[n].clone().lerp(b[n], k);
  return out;
}

// Shared uniforms (one object, referenced by every material that needs the atmosphere).
export function atmosphereUniforms() {
  return {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunE: { value: new THREE.Vector3(1, 1, 1) },        // sun colour x brightness, outside the atmosphere
    uTauR: { value: new THREE.Vector3() },
    uTauRx: { value: new THREE.Vector3() },
    uTauMs: { value: new THREE.Vector3() },
    uTauMx: { value: 0 },
    uMieG: { value: new THREE.Vector3(0.75, 0.75, 0.75) },
    uEye: { value: new THREE.Vector4(0, 1, 0, 0) },      // straight up where the eye is, and how high it is (m)
    uRp: { value: 6.4e6 },                               // radius of the globe, m
    uHs: { value: 8000 }, uDusty: { value: 0 },
    uUmb: { value: new THREE.Vector4() }, uUmbAx: { value: new THREE.Vector4(1, 0, 1, 0) }, uUmbHere: { value: 0 },   // an eclipse (eclipse-sky.js); 0: none
    uAtmOn: { value: 0 },
    uNightSky: { value: new THREE.Vector3(0.002, 0.0025, 0.004) },
    uSunG: { value: new THREE.Color(1, 1, 1) },          // direct sunlight at the ground (set by the surface each frame)
    uSkyAmb: { value: new THREE.Color(0.2, 0.2, 0.2) },  // average sky light (ambient)
    uSkyZen: { value: new THREE.Color(0.2, 0.3, 0.5) },  // sky radiance at the zenith and at the horizon (cheap reflections)
    uSkyHor: { value: new THREE.Color(0.4, 0.4, 0.4) },
  };
}

export function applyAtmosphere(u, prm, sunDir, sunCol, alive) {
  u.uSunDir.value.copy(sunDir);
  u.uSunE.value.set(sunCol[0], sunCol[1], sunCol[2]).multiplyScalar(SKY_E * alive);
  u.uTauR.value.copy(prm.tauR);
  u.uTauRx.value.copy(prm.tauRx);
  u.uTauMs.value.copy(prm.tauMsca);
  u.uTauMx.value = prm.tauMext;
  u.uMieG.value.copy(prm.gM);
  u.uHs.value = prm.Hs;
  u.uDusty.value = prm.dusty;
  u.uAtmOn.value = prm.on ? 1 : 0;
}

// how much brighter one sees under a sky so thick that little light gets through it (Venus): eyes adapt
export const gloom = (sun, sky) => clamp((0.5 / Math.max(1e-6, sun / Math.PI + sky)) ** 0.75, 1, 12);

export const SKY_E = 1.7;   // sky radiance per unit sun colour (sun-lit white ground reads ~1.0 by comparison)

// GLSL twin of the model. atmoScatter(dir, mR, mM, out T) returns the in-scattered radiance along a path whose
// Rayleigh / Mie optical lengths are mR / mM zenith-units; T receives the path transmittance.
export const ATMO_GLSL = /* glsl */`
${UMBRA_GLSL}
uniform vec3 uSunDir, uSunE, uTauR, uTauRx, uTauMs, uMieG, uNightSky, uSunG, uSkyAmb, uSkyZen, uSkyHor; uniform float uTauMx, uHs, uAtmOn, uDusty, uRp; uniform vec4 uEye;
float atmoSunAt = -9.0;   // height of the sun (sine) where the light is scattered, if that is not where the eye is
float atmoAirmass(float c) {
  c = clamp(c, 0.0, 1.0);
  float zd = degrees(acos(c));
  return 1.0 / (c + 0.50572 * pow(max(96.07995 - zd, 1e-3), -1.6364));
}
float atmoSunY() { return atmoSunAt > -8.0 ? atmoSunAt : dot(uSunDir, uEye.xyz); }
vec3 atmoSunT() {   // transmittance of the sunlight down to the scattering layer (with the planet's shadow at night)
  float s = atmoSunY();
  // light reaching the air a few km up still arrives when the sun has just set at the ground
  float m = atmoAirmass(s + 0.06) * 0.8;
  return exp(-(uTauRx + vec3(uTauMx)) * m) * smoothstep(-0.16, 0.02, s);
}
vec3 atmoHG(float mu, vec3 g) {     // Henyey-Greenstein, normalised so that the sphere average is 1
  vec3 g2 = g * g;
  return (1.0 - g2) / pow(max(vec3(1e-4), 1.0 + g2 - 2.0 * g * mu), vec3(1.5));
}
vec3 atmoScatter(vec3 d, float mR, float mM, out vec3 T) {
  vec3 tR = uTauR * mR, tMs = uTauMs * mM, tau = uTauRx * mR + vec3(uTauMx * mM);
  T = exp(-tau);
  float mu = dot(d, uSunDir);
  vec3 ph = tR * 0.75 * (1.0 + mu * mu) + tMs * atmoHG(mu, uMieG);
  vec3 sunT = atmoSunT();
  vec3 one = (1.0 - T) / max(tau, vec3(1e-5));
  vec3 L = uSunE * sunT * ph * one;
  // multiple scattering (very rough): an isotropic share of the scattered light, stronger in thick atmospheres
  float thick = clamp(dot(uTauR + uTauMs, vec3(0.333)), 0.0, 3.0);
  vec3 sunTz = exp(-(uTauRx + vec3(uTauMx)) * 1.2) * smoothstep(-0.2, 0.05, atmoSunY());
  L += uSunE * sunTz * (tR + (0.4 + 0.5 * uDusty) * tMs) * one * (0.12 + 0.18 * thick + 0.6 * uDusty) * clamp(atmoSunY() + 0.15, 0.15, 1.2 - 0.65 * uDusty);
  L += uNightSky * (1.0 - T) * 3.0;
  return L * uAtmOn;
}
// Air along a line of sight that leaves the atmosphere, in zenith units: looking up from height h, or down past the globe's
// edge and out again on the other side (scale height H).
float atmoPath(float mu, float h, float H) {
  float here = exp(-h / H);
  if (mu >= 0.0) return atmoAirmass(mu) * here;
  float low = (uRp + h) * sqrt(max(0.0, 1.0 - mu * mu)) - uRp;
  return max(0.0, 2.0 * atmoAirmass(0.0) * exp(-max(low, 0.0) / H) - atmoAirmass(-mu) * here);
}
// Sky radiance seen along direction d (looking out of the atmosphere).
vec3 atmoSky(vec3 d, out vec3 T) {
  float mu = dot(d, uEye.xyz), h = uEye.w;
  if (h < 1.0) { float m = atmoAirmass(mu); return atmoScatter(d, m, m, T); }
  if (mu < 0.0) atmoSunAt = dot(uSunDir, normalize(uEye.xyz - d * mu));   // where the line of sight is lowest
  vec3 L = atmoScatter(d, atmoPath(mu, h, uHs), atmoPath(mu, h, uHs * 0.3), T);
  atmoSunAt = -9.0;
  return L;
}
// Aerial perspective for a surface point at distance dist (m) seen along d from height y0 to height y1.
vec3 atmoAerial(vec3 d, float dist, float yAvg, out vec3 T) {
  float dens = exp(-clamp(yAvg, -2000.0, 40000.0) / uHs);
  float mR = dist / uHs * dens;
  // aerosols hug the ground: shorter scale height
  float mM = dist / (uHs * 0.3) * exp(-clamp(yAvg, -2000.0, 40000.0) / (uHs * 0.3));
  float h = uEye.w, k = smoothstep(800.0, 3000.0, h);
  if (k > 0.0) {      // from up high: the air above the lower end, less what is above the higher end
    vec3 q = uEye.xyz * (uRp + h) + d * dist; float l = length(q), h1 = max(l - uRp, 0.0); q /= l;
    float m1 = -dot(d, q), m0 = -dot(d, uEye.xyz); bool up = h1 > h;
    float a = up ? h : h1, b = up ? h1 : h, ma = atmoAirmass(max(up ? -m0 : m1, 0.0)), mb = atmoAirmass(max(up ? -m1 : m0, 0.0)), HM = uHs * 0.3;
    mR = mix(mR, max(0.0, exp(-a / uHs) * ma - exp(-b / uHs) * mb), k);
    mM = mix(mM, max(0.0, exp(-a / HM) * ma - exp(-b / HM) * mb), k);
    atmoSunAt = mix(dot(uSunDir, uEye.xyz), dot(uSunDir, q), k);
  }
  vec3 L = atmoScatter(d, mR, mM, T);
  atmoSunAt = -9.0;
  return L;
}
`;

// ---- CPU twin (for light colours, fog colour in LOW mode, sky-body tint) -----------------------------------------------
// Returns [radiance rgb, transmittance rgb] for direction d (array [x, y, z], unit length).
// noAureole: for samples that stand for a whole patch of sky (ambient light, reflections, fog colour) the Mie phase is
// capped at its value 25 degrees from the sun. Otherwise a sample that happens to sit in the sun's bright forward-
// scattering halo (the zenith at noon on dusty Mars) is taken as the colour of the whole sky and floods the scene.
export function skyRadianceJS(prm, sunDir, sunCol, alive, d, noAureole = false) {
  const out = [0, 0, 0], T = [1, 1, 1];
  if (!prm.on) return [out, T];
  const m = airmass(d[1]);
  const mu = d[0] * sunDir.x + d[1] * sunDir.y + d[2] * sunDir.z;
  const tr = prm.tauR.toArray(), tx = prm.tauRx.toArray(), tm = prm.tauMsca.toArray(), g = prm.gM.toArray();
  const sm = airmass(sunDir.y + 0.06) * 0.8, sunVis = smoothstepJS(-0.16, 0.02, sunDir.y);
  const smz = smoothstepJS(-0.2, 0.05, sunDir.y);
  let thick = (tr[0] + tr[1] + tr[2] + tm[0] + tm[1] + tm[2]) / 3; thick = clamp(thick, 0, 3);
  for (let c = 0; c < 3; c++) {
    const tR = tr[c] * m, tMs = tm[c] * m, tau = tx[c] * m + prm.tauMext * m;
    const Tc = Math.exp(-tau);
    T[c] = Tc;
    const muM = noAureole ? Math.min(mu, 0.906) : mu;
    const hg = (1 - g[c] * g[c]) / Math.pow(Math.max(1e-4, 1 + g[c] * g[c] - 2 * g[c] * muM), 1.5);
    const ph = tR * 0.75 * (1 + mu * mu) + tMs * hg;
    const sunT = Math.exp(-(tx[c] + prm.tauMext) * sm) * sunVis;
    const one = (1 - Tc) / Math.max(tau, 1e-5);
    const E = sunCol[c] * SKY_E * alive;
    let L = E * sunT * ph * one;
    const sunTz = Math.exp(-(tx[c] + prm.tauMext) * 1.2) * smz;
    L += E * sunTz * (tR + (0.4 + 0.5 * prm.dusty) * tMs) * one * (0.12 + 0.18 * thick + 0.6 * prm.dusty) * clamp(sunDir.y + 0.15, 0.15, 1.2 - 0.65 * prm.dusty);
    out[c] = L;
  }
  return [out, T];
}

// Colour of the direct sunlight at the ground (after extinction along the sun's air mass).
export function sunAtGroundJS(prm, sunDir, sunCol, thin = 1) {   // thin: share of the air that is above
  if (!prm.on) return sunCol.slice();
  const m = airmass(sunDir.y);
  const tx = prm.tauRx.toArray();
  return sunCol.map((v, c) => v * Math.exp(-(tx[c] + prm.tauMext) * m * thin));
}

function smoothstepJS(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// three.js' ACES filmic curve (same constants as tonemapping_pars_fragment) + sRGB encoding, for colours that are
// applied after tone mapping (the fog colour in LOW mode).
export function acesToSRGB(rgb, exposure, cheap = false) {
  const c = rgb.map((v) => v * exposure / 0.6);
  if (cheap) return c.map((v) => srgb(clamp(rrtOdt(v), 0, 1)));
  const i = [0.59719 * c[0] + 0.35458 * c[1] + 0.04823 * c[2], 0.07600 * c[0] + 0.90834 * c[1] + 0.01566 * c[2],
    0.02840 * c[0] + 0.13383 * c[1] + 0.83777 * c[2]];
  const f = i.map(rrtOdt);
  const o = [1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2], -0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2],
    -0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2]];
  return o.map((v) => srgb(clamp(v, 0, 1)));
}
const rrtOdt = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

// LOW mode tone curve: the same ACES RRT+ODT fit as three.js, but applied per channel without the two colour-space
// matrices around it. For greys it is identical (both matrices' rows sum to 1); saturated colours come out a touch
// more saturated. It saves two 3x3 matrix products per pixel, which is ~8% of the frame on a software renderer.
// three.js only calls CustomToneMapping when a renderer selects THREE.CustomToneMapping, so overriding it here
// changes nothing else.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/,
  'vec3 CustomToneMapping( vec3 color ) { return saturate( RRTAndODTFit( color * ( toneMappingExposure / 0.6 ) ) ); }');
export const CHEAP_ACES_OK = THREE.ShaderChunk.tonemapping_pars_fragment.includes('RRTAndODTFit( color * ( toneMappingExposure');
