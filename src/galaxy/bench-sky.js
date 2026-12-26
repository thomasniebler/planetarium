// The sky over the bench: the catalogue's stars, each with the time it goes out, and behind them the Milky Way, Andromeda, what
// becomes of both, the Sun's nebula and, once, a new universe. When a star goes out: last-light.js. All of it hangs on T
// (decades of years), so one can slide back and forth.
import * as THREE from 'three';
import { MILKYWAY_GLSL } from './realsky.js';
import { eqDir, temperatureFromBV } from './skymath.js';
import { T0, T_LAST, eyes, fateOf, goesOut, lot, starOf, unborn } from './last-light.js';

const V = (a) => new THREE.Vector3(...a), RAD = Math.PI / 180;
const M31 = eqDir(10.6847, 41.269), ORION = eqDir(84, 2);
// the sky turns once over the bench: Orion first, Andromeda when it arrives, and on. up: both stand at the same height
const UP = (() => { const o = V(ORION), a = V(M31), mid = o.clone().add(a).normalize(), side = o.clone().cross(a).normalize(), h = Math.sin(24 * RAD), c = h / mid.dot(o); return mid.multiplyScalar(c).addScaledVector(side, Math.sqrt(1 - c * c)).normalize(); })();
const EAST = V(ORION).addScaledVector(UP, -V(ORION).dot(UP)).normalize(), SIDE = new THREE.Vector3().crossVectors(UP, EAST);
const azimuth = (v) => Math.atan2(v.dot(SIDE), v.dot(EAST));
const TURN = azimuth(V(M31)) / (9.45 - 6.2);                      // radians per decade
export const headingAt = (T) => TURN * (Math.min(T, T_LAST) - 6.2);
// a direction in the sky at that azimuth and height
const skyDir = (az, alt) => EAST.clone().multiplyScalar(Math.cos(az)).addScaledVector(SIDE, Math.sin(az)).multiplyScalar(Math.cos(alt)).addScaledVector(UP, Math.sin(alt)).normalize();
// turns the sky (equatorial axes) so that azimuth `az` lies ahead, -z, and UP is up
export function orient(az, out) {
  const f = skyDir(az, 0), r = new THREE.Vector3().crossVectors(f, UP);      // right, up, back
  return out.set(r.x, r.y, r.z, 0, UP.x, UP.y, UP.z, 0, -f.x, -f.y, -f.z, 0, 0, 0, 0, 1);
}
export const SUN_DIR = skyDir(headingAt(9.83) - 0.16, 15 * RAD), LAST_DIR = skyDir(headingAt(T_LAST), 17 * RAD);
const HEART = skyDir(headingAt(10.6), 20 * RAD);                  // the middle of the merged galaxy

// lists: [{ pos, mag, temp, n, names }] in parsecs; absolute magnitudes. → the stars as arrays, and the named ones in order of their end
export function castOf(lists) {
  const late = unborn(1700), total = lists.reduce((s, l) => s + l.n, 0) + late.length + 1;
  const dir = new Float32Array(3 * total), a = new Float32Array(4 * total), b = new Float32Array(2 * total), named = [];
  let k = 0;
  const put = (d, mag, temp, T, end, birth, dist) => { dir.set(d, 3 * k); a.set([mag, temp, T, end], 4 * k); b.set([birth, dist], 2 * k); k++; };
  lists.forEach((l, which) => {
    for (let i = 0; i < l.n; i++) {
      const x = l.pos[3 * i], y = l.pos[3 * i + 1], z = l.pos[3 * i + 2], d = Math.hypot(x, y, z); if (!(d > 1e-6)) continue;       // (the Sun has a place of its own)
      const name = l.names?.get(i), abs = l.mag[i], T = l.temp[i], dice = lot(i + 1000003 * which);
      // the second list has no measured distances: what kind of star it is, is guessed from the colour alone
      const kind = which === 1 ? (T < 5200 ? 0.6 : T < 7500 ? 3.5 : T < 10000 ? 1.2 : -1.5) : abs;
      const f = name ? fateOf(name, abs, T, dice) : { ...starOf(kind, T) }; f.T ??= goesOut(f, dice);
      const mag = abs + 5 * Math.log10(d / 10); f.T = Math.min(f.T, 13.55);
      if (name) named.push({ name, T: f.T, end: f.end, mag, dir: [x / d, y / d, z / d] });
      put([x / d, y / d, z / d], mag, T, f.T, f.end, 0, Math.log10(d));
    }
  });
  const p = new THREE.Vector3(), side = new THREE.Vector3().crossVectors(HEART, UP).normalize(), up = new THREE.Vector3().crossVectors(side, HEART);
  for (const s of late) {
    p.set(0, 0, 0).addScaledVector(side, s.dir[0]).addScaledVector(up, s.dir[1]).addScaledVector(HEART, s.dir[2]);
    if (s.T > 13) p.lerp(skyDir(headingAt(13.3) + 1.5 * (lot(k) - 0.5), (4 + 50 * lot(k + 77)) * RAD), 0.75).normalize();     // the very last ones where one is looking
    put(p.toArray(), eyes(Math.max(s.birth, Math.min(s.T, 12.8) - 0.5)) - 0.4 - s.faint, s.tempK, s.T, s.end, s.birth, Math.log10(s.dist));
  }
  put(LAST_DIR.toArray(), eyes(14) - 7.2, 2900, T_LAST, 2, 12.6, 1);
  named.sort((x, y) => x.T - y.T);
  const seen = (mag, T, birth) => birth > 0 || mag < 13;
  const births = [], deaths = []; for (let i = 0; i < k; i++) if (seen(a[4 * i], 0, b[2 * i])) { births.push(b[2 * i]); deaths.push(a[4 * i + 2]); }
  births.sort((x, y) => x - y); deaths.sort((x, y) => x - y);
  const below = (list, T) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] <= T) lo = m + 1; else hi = m; } return lo; };
  return { n: k, dir: dir.subarray(0, 3 * k), a: a.subarray(0, 4 * k), b: b.subarray(0, 2 * k), named, shining: (T) => below(births, T) - below(deaths, T) };
}

const add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };
// (pow() of a negative number is not defined, also not to the power of two: on some graphics chips it is no number at all, and that eats the picture)
export const SQ = 'float sq(float x) { return x * x; }';
const NOISE = /* glsl */`
  float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float s = 0.0, w = 0.5; for (int i = 0; i < OCT; i++) { s += w * n3(p); p = p * 2.03 + 7.1; w *= 0.5; } return s; }`;

export function createSky({ cast, hdr, octaves, milkyway, cmb }) {
  const scene = new THREE.Scene(), world = new THREE.Group(); world.matrixAutoUpdate = false; scene.add(world);
  // uOut: how far the dark has come after the switch (log10 parsecs), uBack: the light
  const u = { uT: { value: T0 }, uLimit: { value: 6.3 }, uPx: { value: 1 }, uHdr: hdr, uOut: { value: -2 }, uBack: { value: 9 }, uTime: { value: 0 }, uK: { value: 1 } };

  // ---- the stars
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(cast.dir, 3)); g.setAttribute('aA', new THREE.BufferAttribute(cast.a, 4)); g.setAttribute('aB', new THREE.BufferAttribute(cast.b, 2));
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, ...add,
    vertexShader: /* glsl */`
      attribute vec4 aA; attribute vec2 aB;       // magnitude, temperature, T of its end, kind of end; T of its birth, log distance
      uniform float uT, uLimit, uPx, uHdr, uOut, uBack, uTime, uK; varying vec3 vCol; varying float vA, vCore, vHot, vPuff;
      vec3 body(float T) { float t = clamp(T, 1500.0, 30000.0) / 100.0; vec3 c;
        c.r = t <= 66.0 ? 1.0 : 1.293 * pow(t - 60.0, -0.1332); c.g = t <= 66.0 ? 0.3901 * log(t) - 0.6318 : 1.1299 * pow(t - 60.0, -0.0755); c.b = t >= 66.0 ? 1.0 : t <= 19.0 ? 0.0 : 0.5432 * log(t - 10.0) - 1.1963; return clamp(c, 0.0, 1.0); }
      void main() {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec3(0.0); vA = vCore = vHot = vPuff = 0.0;
        float left = aA.z - uT, gone = -left, kind = aA.w, m = aA.x, temp = aA.y; bool puff = false;
        if (uT < aB.x || gone > 0.35) return;
        if (left > 0.0) {
          m += 2.0 * exp(-(uT - aB.x) * 14.0) * step(0.1, aB.x);
          if (kind < 1.5) { float swell = smoothstep(0.10, 0.0, left); if (temp < 9000.0 || kind > 0.5) temp = mix(temp, 3300.0, swell); m -= 1.6 * swell; }       // a giant first
          else if (kind < 2.5) { float blue = smoothstep(0.16, 0.02, left); temp = mix(temp, 7600.0, blue); m -= 1.2 * blue; }          // red dwarfs end blue
          else m += 6.0 * smoothstep(1.2, 0.0, left);
        } else if (kind < 0.5) { float f = gone / 0.05; m = min(m, uLimit) - 7.0 * exp(-f * 1.6) + 3.0 * f; temp = mix(14000.0, 5000.0, clamp(f, 0.0, 1.0)); puff = f > 0.35; if (f > 7.0) return; }
        else if (kind < 1.5) { float f = gone / 0.05; m += 1.0 + 3.5 * f; temp = 30000.0; puff = m - uLimit < 4.0 + 2.0 * f && aA.x < 3.6; if (f > 6.0) return; }
        else { m += 60.0 * gone; }
        if (uOut > aB.y && uBack < aB.y) return;
        float dm = uLimit - m; vec4 p = modelViewMatrix * vec4(position, 0.0);
        if (dm < -0.3 && !puff || p.z > 0.0) return;
        gl_Position = projectionMatrix * vec4(p.xyz, 1.0);
        vCol = mix(vec3(1.0), body(temp), 0.85); vA = clamp(0.2 + 0.8 * dm, 0.0, 1.0) * uK; vCore = clamp(dm * 0.22, 0.0, 1.0);
        vHot = uHdr * (0.5 * clamp(dm * 0.5, 0.0, 1.0) + clamp(dm - 1.5, 0.0, 10.0));
        gl_PointSize = (uHdr > 0.5 ? clamp(2.1 + 0.48 * dm, 2.1, 9.0) : clamp(1.8 + 0.95 * dm, 1.8, 20.0)) * uPx;
        if (puff) { float f = gone / 0.05; float big = kind < 0.5 ? 13.0 * sqrt(f) : 6.0 + 2.2 * f; vPuff = kind < 0.5 ? 1.0 : 2.0; vA = uK * exp(-f * 0.75) * (kind < 0.5 ? 0.75 : 0.5) * clamp(1.6 - aA.x * 0.2, 0.15, 1.0); gl_PointSize = big * uPx * 2.0; }
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCol; varying float vA, vCore, vHot, vPuff; ${SQ}
      void main() {
        vec2 c = gl_PointCoord - 0.5; float d2 = dot(c, c) * 4.0; if (d2 > 1.0) discard; float r = sqrt(d2);
        if (vPuff > 0.5) {      // what is left of it: a thin shell
          float a = atan(c.y, c.x), wob = 0.06 * sin(a * 5.0 + 1.0) + 0.04 * sin(a * 9.0), shell = exp(-sq((r - 0.68 - wob) / 0.16)) + 0.25 * smoothstep(0.7, 0.0, r), dot_ = exp(-d2 * 90.0);
          vec3 k = vPuff < 1.5 ? mix(vec3(0.25, 0.55, 1.0), vec3(1.0, 0.28, 0.2), smoothstep(0.45, 0.8, r)) : mix(vec3(0.15, 0.95, 0.8), vec3(1.0, 0.25, 0.35), smoothstep(0.5, 0.85, r));
          gl_FragColor = vec4((k * shell * smoothstep(1.0, 0.85, r) + dot_) * vA, 1.0); return;
        }
        float g = exp(-d2 * 5.0) * (1.0 - d2); vec3 col = mix(vCol, vec3(1.0), vCore * exp(-d2 * 14.0) * (vHot > 0.0 ? 0.3 : 1.0));
        gl_FragColor = vec4(col * (vA * g * (1.0 + 1.5 * vCore + vHot)), 1.0);
      }` }));
  stars.frustumCulled = false; stars.renderOrder = 2; world.add(stars);

  // ---- everything that is not a point, on one sphere
  const m31 = V(M31), pole = new THREE.Vector3(0, 0, 1), east = pole.clone().cross(m31).normalize(), north = m31.clone().cross(east);
  const pa = 35 * RAD, along = north.clone().multiplyScalar(Math.cos(pa)).addScaledVector(east, Math.sin(pa)), across = new THREE.Vector3().crossVectors(m31, along);
  const s = { ...u, map: { value: milkyway }, tCmb: { value: cmb }, uM31: { value: new THREE.Matrix3().set(...along.toArray(), ...across.toArray(), ...m31.toArray()) }, uHeart: { value: HEART }, uUp: { value: UP },
    uSun: { value: SUN_DIR }, uSunR: { value: 0 }, uSunCol: { value: new THREE.Color() }, uSunI: { value: 0 }, uShell: { value: -1 }, uBang: { value: -1 }, uAll: { value: 1 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ uniforms: s, side: THREE.BackSide, depthTest: false, depthWrite: false, defines: { OCT: octaves },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4((modelViewMatrix * vec4(position, 0.0)).xyz, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D map, tCmb; uniform mat3 uM31; uniform vec3 uHeart, uUp, uSun, uSunCol; uniform float uT, uTime, uOut, uBack, uSunR, uSunI, uShell, uBang, uK, uAll; varying vec3 vD;
      ${MILKYWAY_GLSL} ${NOISE} ${SQ}
      float ss(float a, float b, float x) { return smoothstep(a, b, x); }
      // (away from the seam at 12h the derivative is the true one; the textures have no smaller copies)
      vec2 ll(vec3 d) { return vec2(0.5 - atan(d.y, d.x) / 6.28318530718, 0.5 + asin(clamp(d.z, -1.0, 1.0)) / 3.14159265359); }
      void main() {
        vec3 d = normalize(vD), c = vec3(0.0);
        float lights = (1.0 - ss(3.0, 3.8, uOut)) + ss(3.0, 3.8, uBack); lights = clamp(lights, 0.0, 1.0) * uAll;      // the switch reaches the far ones last
        if (lights > 0.0 && uT < 13.4) {
          // the Milky Way. Its blue stars go first, then the band dissolves into the glow of the merged galaxy
          float old = ss(7.0, 9.3, uT), merge = ss(9.32, 9.72, uT), stir = 0.35 * merge;
          if (merge < 1.0) {
            vec3 q = d; if (stir > 0.0) q = normalize(d + stir * (vec3(n3(d * 3.0), n3(d * 3.0 + 9.0), n3(d * 3.0 + 21.0)) - 0.5));
            vec3 mw = milkyWay(textureLod(map, ll(q), 0.0).rgb) * 1.25; float l = dot(mw, vec3(0.3, 0.5, 0.2));
            c += mix(mw, l * vec3(1.25, 0.92, 0.62), 0.75 * old) * (1.0 - merge) * (1.0 + 0.8 * ss(9.0, 9.4, uT));
          }
          // Andromeda, at its true place, size and tilt; it grows as it comes closer
          float near = ss(8.6, 9.5, uT), size = 0.028 * pow(26.0, near) * (1.0 + 0.5 * ss(9.5, 9.7, uT)), seen = (0.35 + 0.65 * near) * (1.0 - ss(9.5, 9.75, uT));
          if (seen > 0.0) {
            vec3 e = uM31 * d; if (e.z > 0.05) {
              vec2 p = e.xy / e.z / size; float tilt = mix(0.23, 0.42, near); p.y /= tilt; p += 0.18 * merge * vec2(n3(vec3(p, 1.0)) - 0.5, n3(vec3(p, 5.0)) - 0.5);
              float r = length(p), a = atan(p.y, p.x);
              if (r < 2.4) {
                float n = near > 0.3 ? fbm(vec3(p * 5.0, 3.0)) : 0.5, arms = pow(0.5 + 0.5 * cos(2.0 * a + 7.5 * log(r + 0.06) + 1.6 * n), 1.6), dust = ss(0.42, 0.66, fbm(vec3(p * 3.4 + 4.0, 8.0) + 0.6 * arms));
                float disc = exp(-r * 2.6), core = exp(-pow(length(vec2(p.x, p.y * tilt * 1.6)) * 5.2, 0.9));
                vec3 blue = mix(vec3(0.55, 0.7, 1.0), vec3(1.0, 0.82, 0.62), 0.6 * old), pink = vec3(1.0, 0.35, 0.5) * ss(0.62, 0.8, n) * arms * (1.0 - 0.8 * ss(9.3, 9.6, uT));
                c += seen * ss(2.4, 1.6, r) * (disc * (0.25 + 1.5 * arms * (0.4 + n)) * blue * (1.0 - 0.65 * dust * ss(0.1, 0.35, r)) + pink * disc * 0.9 + core * vec3(1.0, 0.86, 0.66) * 1.5) * 0.85;
              } }
          }
          // both together: one large, old, golden ellipse; first with a last burst of young stars, at the end a dying red
          float whole = ss(9.38, 9.75, uT) * (1.0 - ss(11.2, 13.2, uT));
          if (whole > 0.0) {
            float h = dot(d, uUp), k = clamp(dot(d, uHeart), -1.0, 1.0), ang = acos(k), r = sqrt(ang * ang + 1.6 * h * h * ss(1.8, 0.2, ang)), n = fbm(d * 2.6 + 2.0);
            float shells = 0.5 + 0.5 * sin(15.0 * ang + 5.0 * n), burst = ss(9.4, 9.55, uT) * (1.0 - ss(9.75, 10.0, uT));
            vec3 tone = mix(vec3(1.0, 0.80, 0.55), vec3(0.95, 0.38, 0.18), ss(10.2, 12.2, uT));
            c += whole * (tone * (0.55 * exp(-r * 2.1) + 0.10 * exp(-r * 0.7) + 0.05 * shells * exp(-r * 1.1) * (1.0 - ss(10.0, 10.8, uT))) * (0.75 + 0.5 * n)
              + burst * exp(-r * 1.2) * (vec3(0.35, 0.55, 1.0) * pow(n, 3.0) * 2.2 + vec3(1.0, 0.25, 0.5) * pow(fbm(d * 8.0 + 0.7 * n), 4.0) * pow(fbm(d * 27.0), 1.5) * 8.0)) * mix(1.0, 0.45, ss(10.0, 12.0, uT));
          }
          c *= lights;
        }
        // the Sun: a point of light today, a disc as a giant (its true size from forty astronomical units away)
        float ang = acos(clamp(dot(d, uSun), -1.0, 1.0));
        if (uSunI > 0.0) {
          float edge = max(fwidth(ang), 1e-5), disc = ss(uSunR + edge, uSunR - edge, ang), mu = sqrt(max(0.0, 1.0 - sq(ang / max(uSunR, 1e-5))));
          vec3 grain = uSunR > 0.004 ? vec3(0.8 + 0.4 * fbm(d * 160.0 + uTime * 0.05)) : vec3(1.0);
          c = mix(c, uSunCol * (0.5 + 0.9 * mu) * grain * 1.7, disc * min(1.0, uSunI));
          c += uSunCol * uSunI * (0.9 * exp(-max(0.0, ang - uSunR) * 42.0) + 0.22 * exp(-max(0.0, ang - uSunR) * 9.0)) * (1.0 - disc);
        }
        if (uShell >= 0.0) {      // the nebula it leaves, blown past the bench: oxygen green-blue inside, hydrogen red outside
          float R = 0.02 + 0.62 * (1.0 - exp(-uShell * 0.55)), n = fbm(d * 7.0 + 1.0), n2 = fbm(d * 19.0 + 5.0), r = ang / R * (0.88 + 0.28 * n);
          vec3 t1 = normalize(cross(uSun, uUp)); float a = atan(dot(d, cross(uSun, t1)), dot(d, t1)), rays = 0.7 + 0.5 * pow(abs(sin(a * 9.0 + 9.0 * n)), 3.0);
          float shell = exp(-sq((r - 0.86) / 0.10)), inner = ss(0.95, 0.25, r) * (0.35 + 0.8 * n2), halo = ss(1.75, 0.95, r) * ss(0.8, 1.0, r) * pow(n2, 1.5) * rays;
          float fade = ss(0.0, 0.6, uShell) * (1.0 - ss(5.0, 11.0, uShell));
          c += fade * (vec3(0.10, 0.85, 0.80) * inner * 0.55 + vec3(0.35, 1.0, 0.75) * shell * n2 * 0.7 + vec3(1.0, 0.22, 0.20) * (shell * n * 1.0 + halo * 1.0) + vec3(0.55, 0.25, 0.9) * halo * n * 0.8);
          c += vec3(0.75, 0.88, 1.0) * exp(-ang * 420.0) * 6.0 * (1.0 - ss(6.0, 14.0, uShell));      // the white dwarf
        }
        if (uBang >= 0.0) {       // everything again: white, gold, red, the first light there is (the measured background, much exaggerated), and dark
          float t = uBang, cool = ss(0.2, 4.2, t); vec3 hot = mix(mix(vec3(1.0, 0.98, 1.0), vec3(1.0, 0.72, 0.30), ss(0.0, 0.45, cool)), mix(vec3(1.0, 0.33, 0.08), vec3(0.28, 0.03, 0.02), ss(0.7, 1.0, cool)), ss(0.35, 0.8, cool));
          vec3 spots = textureLod(tCmb, ll(d), 0.0).rgb; float n = fbm(d * 4.0 + vec3(0.0, t * 0.25, 0.0)), v = 0.6 + 0.8 * n;
          float power = ss(0.0, 0.5, t) * (1.9 * exp(-t * 1.4) + 0.85) * (1.0 - ss(3.2, 6.0, t));
          vec3 sky = mix(hot * v, spots * vec3(0.95, 0.55, 0.5), 0.6 * ss(1.4, 2.6, t) * (1.0 - ss(3.8, 5.0, t)));
          c += sky * power;
          float web = pow(max(0.0, 1.0 - abs(2.0 * fbm(d * 3.0 + 11.0) - 0.95) * 2.0), 3.0) * ss(4.8, 7.0, t) * (1.0 - ss(8.5, 11.5, t)); c += web * vec3(0.20, 0.13, 0.42) * (0.3 + 1.6 * n * n);       // gas falls together before it shines
        }
        gl_FragColor = vec4(c * uK, 1.0);
      }` }));
  dome.frustumCulled = false; dome.renderOrder = 0; world.add(dome);
  const color = new THREE.Color();
  return {
    scene, world, uniforms: s,
    // sun: { radius: radians, tempK, light } or null; shell: seconds of the nebula, or -1; bang: seconds, or -1
    set({ T, heading, px, out, back, time, sun, shell, bang, all }) {
      s.uT.value = T; s.uLimit.value = eyes(T); s.uPx.value = px; s.uOut.value = out; s.uBack.value = back; s.uTime.value = time; s.uShell.value = shell; s.uBang.value = bang; s.uAll.value = all;
      s.uSunI.value = sun ? sun.light : 0; if (sun) { s.uSunR.value = sun.radius; const k = (sun.tempK - 2800) / 3000; color.setRGB(1, Math.min(1, 0.42 + 0.5 * k), Math.min(1, 0.13 + 0.68 * k)); s.uSunCol.value.copy(color); }
      orient(heading, world.matrix); world.matrixWorldNeedsUpdate = true;
    },
    dispose() { g.dispose(); stars.material.dispose(); dome.geometry.dispose(); dome.material.dispose(); },
  };
}

// The catalogue as the page has it, or, where the page thinned it out for a weak machine, still the nearby red dwarfs: without
// them the end would come 90 trillion years early
export async function loadCast(sky, base) {
  const lists = sky.drawnStars();
  if (lists.length < 3) {
    try {
      const buf = await (await fetch(`${base}sky/gaia.bin`)).arrayBuffer(), n = Math.floor(buf.byteLength / 15), gm = new Int16Array(buf, 12 * n, n), gc = new Uint8Array(buf, 14 * n, n);
      lists.push({ n, pos: new Float32Array(buf, 0, 3 * n), mag: Float32Array.from(gm, (m) => m / 100), temp: Float32Array.from(gc, (c) => temperatureFromBV(c / 80 - 0.5)) });
    } catch (e) { console.warn('bench: no red dwarfs', e); }
  }
  return castOf(lists);
}
