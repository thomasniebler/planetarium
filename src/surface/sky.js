// Sky for the surface worlds: a camera-centred dome (Rayleigh-ish gradient, sun disc + glow, thin haze ring for
// tenuous atmospheres, nebula after the star is destroyed), procedural stars, and the other bodies in the sky as real
// little spheres lit by the sun direction (so their phase is right), optionally ringed.
import * as THREE from 'three';
import { rng, GLSL_NOISE } from './noise.js';
import { ATMO_GLSL, SKY_E } from './atmosphere.js';
import { CLOUD_SKY_GLSL } from './clouds.js';
import { CORONA_GLSL } from './eclipse-sky.js';

export const SKY_R = 3.0e5;        // dome radius (m); camera far plane is beyond it
const BODY_D = 2.6e5;              // distance at which sky bodies are drawn
const STAR_D = 2.8e5;
const MIN_ANG = 0.15;              // deg: tiny bodies are enlarged to at least this so you can see (and shoot) them

const LOGDEPTH_V = ['#include <common>\n#include <logdepthbuf_pars_vertex>\n', '\n#include <logdepthbuf_vertex>\n'];
const LOGDEPTH_F = ['#include <common>\n#include <logdepthbuf_pars_fragment>\n', '\n#include <logdepthbuf_fragment>\n'];

// The dome shows the single-scattering sky of atmosphere.js. In LOW mode the scattering is evaluated per vertex of
// the (coarse) dome and only the sun's disc and corona per pixel.
// Whatever is up there – stars, moons, the sun – is seen through the clouds (clouds.js; none in LOW).
function domeMaterial(atmoU, low, cloudU) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...atmoU, ...cloudU,
      uSunAng: { value: 0.003 }, uThin: { value: 0 }, uHaze: { value: new THREE.Color() },
      uAlive: { value: 1 }, uNebula: { value: 0 }, uTime: { value: 0 }, uGround: { value: new THREE.Color() },
      uMoonAt: { value: new THREE.Vector4(0, 1, 0, 0.005) }, uCorona: { value: new THREE.Vector4() }, uDisc: { value: 1 }, uAsLight: { value: 0 },
    },
    defines: low ? { SKY_LOW: 1 } : {},
    vertexShader: `${LOGDEPTH_V[0]}
      ${ATMO_GLSL}
      varying vec3 vDir;
      #ifdef SKY_LOW
        varying vec3 vSky; varying vec3 vT;
      #endif
      void main() {
        vDir = position;
        #ifdef SKY_LOW
          vec3 d = normalize(position); if (uEye.w < 1.0) { d.y = max(d.y, 0.0); d = normalize(d); }
          vSky = atmoSky(d, vT);
        #endif
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        // Put the dome at the very back of the depth range (just in front of the cleared 1.0) from the vertex shader,
        // instead of writing a logarithmic gl_FragDepth per pixel. A shader that doesn't write depth lets the GPU
        // (and software renderers) reject hidden sky pixels before shading them; the dome is drawn after all opaque
        // objects (renderOrder), so only the visible sky is shaded.
        gl_Position.z = gl_Position.w * 0.9999995;
      }`,
    fragmentShader: `#include <common>
      ${GLSL_NOISE}
      ${ATMO_GLSL}
      ${low ? '' : CLOUD_SKY_GLSL}
      ${CORONA_GLSL}
      uniform vec3 uGround, uHaze; uniform float uSunAng, uThin, uAlive, uNebula, uTime, uAsLight;
      varying vec3 vDir;
      #ifdef SKY_LOW
        varying vec3 vSky; varying vec3 vT;
      #endif
      void main() {
        vec3 d = normalize(vDir);
        float lift = dot(d, uEye.xyz) + sqrt(2.0 * uEye.w / uRp);        // above the horizon, which sinks as one rises
        vec3 dh = uEye.w < 1.0 ? normalize(vec3(d.x, max(d.y, 0.0), d.z)) : d;
        #ifdef SKY_LOW
          vec3 T = vT; vec3 col = vSky;
        #else
          vec3 T; vec3 col = atmoSky(dh, T);
        #endif
        col = dusk(col, d, lift);
        float cs = dot(d, uSunDir);
        // angle from the sun's centre: 2 asin(|d - s| / 2) ~ |d - s| near the sun, where it matters (no acos per pixel)
        float ang = length(d - uSunDir);
        vec3 sunC = uSunE / ${SKY_E.toFixed(3)};
        // the sun's disc (limb darkened), dimmed and reddened by the air in front of it; HDR-bright so it blooms
        float disc = 1.0 - smoothstep(uSunAng * 0.85, uSunAng * 1.05, ang);
        float limb = sqrt(max(0.0, 1.0 - pow(ang / uSunAng, 2.0)));
        col += sunC * T * uDisc * (1.0 - uAsLight) * disc * (18.0 * (0.4 + 0.6 * limb));
        // a small corona even in vacuum (scattering in your eye and visor)
        col += sunC * T * (0.5 * exp(-ang / (uSunAng * 2.5)) + 0.03 * exp(-ang * 12.0)) * (1.0 - uAsLight);
        if (uCorona.x > 0.0) col += (corona(d, uSunDir, uSunAng) + bead(d, uSunDir, uSunAng)) * T;
        // tenuous atmosphere (e.g. Pluto): black sky with a thin blue haze ring at the limb
        float sunUp = 0.25 + 0.75 * smoothstep(-0.3, 0.1, uSunDir.y);
        if (uThin > 0.0) col += uHaze * uThin * (exp(-abs(lift) * 60.0) * 0.35 + exp(-abs(lift) * 12.0) * 0.05) * sunUp * uAlive;
        // below the horizon (only visible past the gas-giant platform's edge): fade into the ground. Not on small moons: from a jump one sees past them
        if (lift < 0.0 && uEye.w < 1.0 && uRp > 3e5) col = mix(col, uGround * (0.02 + 0.3 * smoothstep(-0.1, 0.3, uSunDir.y) * uAlive) + col * 0.4, smoothstep(0.0, -0.1, lift));
        // nebula left over after the star is blown up
        if (uNebula > 0.0) {
          float rad = 0.03 + 0.45 * uNebula;
          vec3 ax = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.01)));
          vec2 p = vec2(dot(d, ax), dot(d, cross(uSunDir, ax))) / rad;
          float r = length(p) + 0.35 * (sfbm(p * 2.5 + uTime * 0.01) - 0.5);
          float shell = smoothstep(1.0, 0.55, r) * (0.35 + 0.65 * smoothstep(0.1, 0.8, r));
          float wisps = sfbm(p * 5.0 + 3.0);
          vec3 neb = mix(vec3(0.9, 0.25, 0.5), vec3(0.2, 0.6, 1.0), smoothstep(0.3, 0.9, r + 0.3 * wisps));
          col += neb * shell * (0.25 + 0.75 * wisps) * smoothstep(0.0, 0.05, cs) * 0.9;
          col += vec3(0.8, 0.9, 1.0) * exp(-length(p) * 30.0) * 2.0;   // the remnant (a tiny neutron star)
        }
        ${low ? '' : 'vec4 cl = cloudSky(d); col = col * cl.a + cl.rgb * uAlive;'}
        // as the light of the sky (surface.js, buildEnvironment): without the Sun and the glare round it. That light comes from the Sun's own lamp and throws shadows
        if (uAsLight > 0.0) col = min(col, (uSkyHor + uSkyZen) * 1.3 + 0.02);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

function starsGeometry(seed, n) {
  const R = rng(seed * 7919 + 13), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // concentrate some stars toward a "galactic plane" band for a hint of a Milky Way
    let x, y, z;
    if (R() < 0.35) {
      const t = R() * Math.PI * 2, b = (R() + R() + R() - 1.5) * 0.12;
      x = Math.cos(t); y = b; z = Math.sin(t);
      const cx = 0.5, sx = 0.866; [y, z] = [y * cx - z * sx, y * sx + z * cx];
    } else {
      z = R() * 2 - 1; const t = R() * Math.PI * 2, r = Math.sqrt(1 - z * z); x = r * Math.cos(t); y = r * Math.sin(t);
    }
    const l = Math.hypot(x, y, z) || 1;
    pos[3 * i] = x / l * STAR_D; pos[3 * i + 1] = y / l * STAR_D; pos[3 * i + 2] = z / l * STAR_D;
    const m = Math.pow(R(), 3.5);                      // magnitude distribution: most stars faint
    const temp = R();
    const c = temp < 0.2 ? [1, 0.75, 0.55] : temp < 0.7 ? [1, 0.97, 0.9] : [0.75, 0.85, 1];
    const b = 0.35 + 0.65 * m;
    col[3 * i] = c[0] * b; col[3 * i + 1] = c[1] * b; col[3 * i + 2] = c[2] * b;
    size[i] = 1.2 + 2.6 * m;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  return g;
}

function starsMaterial(low, cloudU) {
  return new THREE.ShaderMaterial({
    uniforms: { uVis: { value: 1 }, uScale: { value: 1 }, ...cloudU },
    vertexShader: `${LOGDEPTH_V[0]}${low ? '' : CLOUD_SKY_GLSL}
      attribute float size; attribute vec3 color; varying vec3 vCol; uniform float uScale;
      void main() { vCol = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uScale; ${low ? '' : 'vCol *= cloudSky(normalize(position)).a;'} ${LOGDEPTH_V[1]} }`,
    fragmentShader: `${LOGDEPTH_F[0]}
      varying vec3 vCol; uniform float uVis;
      void main() { ${LOGDEPTH_F[1]} vec2 p = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(p));
        gl_FragColor = vec4(vCol * uVis * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
}

const BODY_VS = `${LOGDEPTH_V[0]}
  varying vec3 vN; varying vec3 vObj; varying vec3 vSee;
  void main() { vSee = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; vN = normalize(mat3(modelMatrix) * normal); vObj = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${LOGDEPTH_V[1]} }`;

function bodyMaterial(color, banded, seed, low, cloudU) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color().fromArray(color) }, uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyAdd: { value: new THREE.Color(0, 0, 0) }, uSeed: { value: seed },
      uBand: { value: banded ? 1 : 0 }, uExt: { value: new THREE.Color(1, 1, 1) }, ...cloudU,
    },
    vertexShader: BODY_VS,
    fragmentShader: `${LOGDEPTH_F[0]}
      ${GLSL_NOISE}${low ? '' : CLOUD_SKY_GLSL}
      varying vec3 vSee; uniform vec3 uCol, uSun, uSunCol, uSkyAdd, uExt; uniform float uSeed, uBand; varying vec3 vN; varying vec3 vObj;
      void main() { ${LOGDEPTH_F[1]}
        vec3 n = normalize(vN);
        float ndl = dot(n, uSun);
        vec3 o = normalize(vObj);
        vec3 alb;
        if (uBand > 0.5) {   // zonal cloud bands of a giant planet, sheared by turbulence, with darker belts
          float lat = o.y + 0.035 * sfbm(o.xz * 7.0 + uSeed) + 0.01 * svn(o.xz * 40.0);
          float b = 0.5 + 0.5 * sin(lat * 23.0 + uSeed);
          float fine = sin(lat * 71.0 + 2.0 * sfbm(o.xz * 12.0));
          alb = mix(uCol * vec3(0.78, 0.7, 0.62), uCol * vec3(1.08, 1.05, 1.0), b) * (0.94 + 0.06 * fine);
          alb = mix(alb, uCol * vec3(1.15, 0.8, 0.65), smoothstep(0.05, 0.0, length(o.xy - vec2(0.45, -0.25)) - 0.03) * 0.8);
        } else {             // rocky / icy: maria and bright highlands, a few crater rings
          float m = sfbm(o.xy * 2.2 + o.z * 1.7 + uSeed);
          float m2 = svn(o.xy * 9.0 + o.z * 7.0 + uSeed);
          alb = uCol * (0.62 + 0.5 * smoothstep(0.35, 0.65, m) + 0.12 * m2);
        }
        // Lambert with a slightly soft terminator (a thick atmosphere or regolith scattering blurs it a little)
        float lit = max(ndl, 0.0) * 0.85 + smoothstep(-0.05, 0.12, ndl) * 0.15;
        vec3 c = alb * lit * uSunCol * 1.25 + alb * 0.012;
        c = c * uExt + uSkyAdd;
        ${low ? '' : 'vec4 cl = cloudSky(normalize(vSee)); c = c * cl.a + cl.rgb;'}
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    fog: false,
  });
}

function ringMaterial(color, low, cloudU) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color().fromArray(color) }, uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color(1, 1, 1) }, uIn: { value: 1.2 }, uOut: { value: 2.3 }, uNrm: { value: new THREE.Vector3(0, 1, 0) }, ...cloudU,
    },
    vertexShader: `${LOGDEPTH_V[0]}
      varying vec3 vObj; varying vec3 vSee; void main() { vObj = position; vSee = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${LOGDEPTH_V[1]} }`,
    fragmentShader: `${LOGDEPTH_F[0]}
      ${low ? '' : CLOUD_SKY_GLSL} varying vec3 vSee;
      uniform vec3 uCol, uSun, uSunCol, uNrm; uniform float uIn, uOut; varying vec3 vObj;
      void main() { ${LOGDEPTH_F[1]}
        float r = length(vObj.xy);
        float t = (r - uIn) / (uOut - uIn);
        float dens = 0.55 + 0.3 * sin(t * 40.0) + 0.15 * sin(t * 113.0);
        dens *= smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.95, t) * (1.0 - 0.85 * smoothstep(0.6, 0.62, t) * smoothstep(0.68, 0.66, t));
        float lam = 0.25 + 0.75 * abs(dot(uNrm, uSun));
        gl_FragColor = vec4(uCol * uSunCol * lam * 1.1, dens * 0.85${low ? '' : ' * cloudSky(normalize(vSee)).a'});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false,
  });
}

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

const GAS_NAMES = /jupiter|saturn|uranus|neptune|gas|giant/i;

export function createSky(low, atmoU, cloudU = {}) {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 48, 24), domeMaterial(atmoU, low, cloudU));
  dome.renderOrder = 100; dome.frustumCulled = false;   // last of the opaque objects: see the dome's vertex shader
  group.add(dome);
  const starMat = starsMaterial(low, cloudU);
  const stars = new THREE.Points(new THREE.BufferGeometry(), starMat);
  stars.renderOrder = -9; stars.frustumCulled = false;
  group.add(stars);
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const sphereGeo = new THREE.SphereGeometry(1, 64, 32);
  const ringGeo = new THREE.RingGeometry(1, 2, 96, 1);
  const sunColNow = new THREE.Color(1, 1, 1);
  let bodies = [], debris = [], sunDir = new THREE.Vector3(0, 1, 0), sunAng = 0.003, starSeed = -1;
  const st = { alive: 1, nebula: 0, dead: false, deadT: 0 };

  function setup(spec, colors) {
    const u = dome.material.uniforms;
    sunDir.fromArray(spec.sun.dir).normalize();
    sunAng = Math.max(0.0008, (spec.sun.angularDiameterDeg || 0.5) / 2 * Math.PI / 180);
    u.uSunAng.value = sunAng;
    u.uThin.value = !colors.sky && colors.haze ? 1 : 0;
    u.uHaze.value.fromArray(colors.haze || [0, 0, 0]);
    u.uGround.value.fromArray(spec.colors?.ground || [0.3, 0.3, 0.3]);
    u.uNebula.value = 0; st.alive = 1; st.nebula = 0; st.dead = false;
    u.uAlive.value = 1;
    if (starSeed !== spec.sky?.starSeed) {
      starSeed = spec.sky?.starSeed ?? 1;
      stars.geometry.dispose();
      stars.geometry = starsGeometry(starSeed, low ? 1500 : 3500);
    }
    clearBodies(); stars.quaternion.identity();
    for (const b of spec.sky?.bodies || []) {
      const angDeg = Math.max(MIN_ANG, b.angularDiameterDeg || 0);
      const dir = new THREE.Vector3().fromArray(b.dir).normalize();
      const rad = BODY_D * Math.tan(angDeg / 2 * Math.PI / 180);
      const banded = GAS_NAMES.test(b.name || b.id) || (b.angularDiameterDeg > 3 && !!b.ring);
      const mesh = new THREE.Mesh(sphereGeo, bodyMaterial(b.color || [0.7, 0.7, 0.7], banded, (b.id || '').length * 1.7, low, cloudU));
      mesh.scale.setScalar(rad);
      mesh.renderOrder = -8;
      mesh.material.uniforms.uSun.value.copy(sunDir);
      mesh.material.uniforms.uSunCol.value.fromArray(spec.sun.color || [1, 1, 1]);
      const holder = new THREE.Group();
      holder.add(mesh);
      if (b.ring) {
        const rm = ringMaterial(b.color || [0.8, 0.75, 0.6], low, cloudU);
        const ring = new THREE.Mesh(ringGeo, rm);
        // RingGeometry spans 1..2 in its xy plane; remap to inner..outer planet radii via the shader's uIn/uOut
        ring.scale.setScalar(rad * b.ring.outer / 2);
        rm.uniforms.uIn.value = 2 * b.ring.inner / b.ring.outer; rm.uniforms.uOut.value = 2;
        const n = new THREE.Vector3().fromArray(b.ring.normal || [0, 1, 0]).normalize();
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        rm.uniforms.uNrm.value.copy(n); rm.uniforms.uSun.value.copy(sunDir);
        rm.uniforms.uSunCol.value.fromArray(spec.sun.color || [1, 1, 1]);
        ring.renderOrder = -7;
        holder.add(ring);
        // the ring geometry is 1..2 in units of 'scale'; rebuild it to the right inner radius
        ring.geometry = new THREE.RingGeometry(2 * b.ring.inner / b.ring.outer, 2, 128, 1);
        ring.userData.ownGeo = true;
      }
      holder.position.copy(dir).multiplyScalar(BODY_D);
      bodyGroup.add(holder);
      bodies.push({ id: b.id, name: b.name || b.id, dir, angRad: angDeg / 2 * Math.PI / 180, holder, mesh, gone: false });
    }
  }

  // the world has been turned by q under one's feet: everything in the sky with it
  function turn(q) {
    sunDir.applyQuaternion(q); stars.quaternion.premultiply(q);
    for (const b of bodies) {
      b.dir.applyQuaternion(q); b.holder.position.copy(b.dir).multiplyScalar(BODY_D); b.holder.quaternion.premultiply(q);
      b.holder.traverse((o) => { const u = o.material?.uniforms; if (u?.uSun) u.uSun.value.copy(sunDir); if (u?.uNrm) u.uNrm.value.applyQuaternion(q); });
    }
    for (const d of debris) d.centre.applyQuaternion(q);
  }

  // An eclipse: the Sun and the Moon go on through the sky. sunTo, moonTo: directions (unit vectors); rs, rm: angular radii;
  // show: { corona, bead, dark, disc, glass }, or null when it is over
  function eclipse(sunTo, moonTo, rs, rm, show) {
    const u = dome.material.uniforms;
    if (!show) { u.uCorona.value.set(0, 0, 0, 0); u.uDisc.value = 1; return; }
    sunDir.copy(sunTo); sunAng = u.uSunAng.value = rs;
    for (const b of bodies) {
      // the Moon has the Sun straight behind it; a planet that close to the Sun is mostly beyond it, and full
      const near = b.dir.dot(sunDir) > 0.97; b.mesh.material.uniforms.uSun.value.copy(sunDir);
      if (b.id !== 'Moon') { if (near) { b.mesh.material.uniforms.uSun.value.copy(b.dir).negate(); b.mesh.scale.setScalar(BODY_D * Math.sin(b.angRad) * (show.glass ? 0.15 : 1)); } }
      else { b.mesh.material.uniforms.uSun.value.copy(moonTo); b.dir.copy(moonTo); b.angRad = rm; b.mesh.scale.setScalar(BODY_D * Math.sin(rm)); b.holder.position.copy(moonTo).multiplyScalar(BODY_D); }
    }
    u.uMoonAt.value.set(moonTo.x, moonTo.y, moonTo.z, rm); u.uCorona.value.set(show.corona, show.bead, 0, show.dark); u.uDisc.value = show.disc;
  }

  function clearBodies() {
    for (const b of bodies) {
      b.holder.traverse((o) => { if (o.material) o.material.dispose(); if (o.userData.ownGeo) o.geometry.dispose(); });
      bodyGroup.remove(b.holder);
    }
    for (const d of debris) { d.obj.geometry.dispose(); d.obj.material.dispose(); bodyGroup.remove(d.obj); }
    bodies = []; debris = [];
  }

  // Which sky object (if any) lies along a ray direction? Angular test vs apparent radius (+ a little aim slack).
  function pick(dir) {
    let best = null, bestA = Infinity;
    for (const b of bodies) {
      if (b.gone) continue;
      const a = dir.angleTo(b.dir);
      if (a < Math.max(b.angRad * 1.05, 0.004) && a < bestA) { best = b.id; bestA = a; }
    }
    if (!best && !st.dead && dir.angleTo(sunDir) < Math.max(sunAng * 1.3, 0.005)) return 'star';
    return best;
  }

  function spawnDebris(dir, angRad, color) {
    const n = low ? 160 : 400, R = rng(debris.length * 31 + 7);
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = new THREE.Color().fromArray(color || [1, 0.8, 0.5]);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize().multiplyScalar(0.3 + R());
      vel.set([v.x, v.y, v.z], 3 * i);
      const k = R();
      col.set(k < 0.3 ? [1, 0.9, 0.6] : [c.r * (0.6 + k), c.g * (0.6 + k), c.b * (0.6 + k)], 3 * i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, map: glowTexture(),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false; pts.renderOrder = -6;
    const centre = dir.clone().multiplyScalar(BODY_D);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff2cc, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, transparent: true }));
    flash.position.copy(centre); flash.renderOrder = -5;
    bodyGroup.add(pts); bodyGroup.add(flash);
    debris.push({ obj: pts, flash, vel, centre, t: 0, R0: BODY_D * Math.tan(Math.max(angRad, 0.002)) });
  }

  function bodyGone(id) {
    if (id === 'star') { st.dead = true; st.deadT = 0; return; }
    const b = bodies.find((x) => x.id === id);
    if (!b || b.gone) return;
    b.gone = true; b.holder.visible = false;
    spawnDebris(b.dir, b.angRad, b.mesh.material.uniforms.uCol.value.toArray());
  }

  // starVis: how much the sky's own brightness drowns the stars; bodyLight(dir) -> [skyAdd, extinction] per body
  function update(dt, camera, starVis, bodyLight, time) {
    group.position.copy(camera.position);
    const u = dome.material.uniforms;
    u.uTime.value = time;
    starMat.uniforms.uVis.value = starVis;
    if (st.dead) {
      st.deadT += dt;
      st.alive = Math.max(0, 1 - st.deadT / 0.6);
      st.nebula = Math.min(1, st.deadT / 60);
      u.uAlive.value = st.alive; u.uNebula.value = Math.max(0.02, st.nebula);
    }
    for (const b of bodies) {
      const [add, ext] = bodyLight(b.dir);
      const bu = b.mesh.material.uniforms;
      bu.uSkyAdd.value.setRGB(add[0], add[1], add[2]); bu.uExt.value.setRGB(ext[0], ext[1], ext[2]);
      bu.uSunCol.value.copy(sunColNow);
    }
    for (let k = debris.length - 1; k >= 0; k--) {
      const d = debris[k];
      d.t += dt;
      const p = d.obj.geometry.attributes.position.array, s = d.R0 * (1 + d.t * 1.2);
      for (let i = 0; i < d.vel.length; i += 3) {
        p[i] = d.centre.x + d.vel[i] * s; p[i + 1] = d.centre.y + d.vel[i + 1] * s; p[i + 2] = d.centre.z + d.vel[i + 2] * s;
      }
      d.obj.geometry.attributes.position.needsUpdate = true;
      const fade = Math.max(0, 1 - d.t / 14);
      d.obj.material.opacity = fade; d.obj.material.size = 2 + 3 * fade;
      d.flash.scale.setScalar(d.R0 * (4 + 30 * d.t));
      d.flash.material.opacity = Math.max(0, 1 - d.t / 1.5);
      if (d.t > 14) {
        bodyGroup.remove(d.obj); bodyGroup.remove(d.flash);
        d.obj.geometry.dispose(); d.obj.material.dispose(); d.flash.material.dispose();
        debris.splice(k, 1);
      }
    }
  }

  return {
    group, setup, turn, eclipse, pick, bodyGone, update, state: st, domeMaterial: dome.material,
    get sunDir() { return sunDir; },
    get sunAng() { return sunAng; },
    setSunColor(c) { sunColNow.copy(c); },
    bodies: () => bodies,
    setPixelScale(s) { starMat.uniforms.uScale.value = s; },
    clear: clearBodies,
  };
}
