// Sky for the surface worlds: a camera-centred dome (Rayleigh-ish gradient, sun disc + glow, thin haze ring for
// tenuous atmospheres, nebula after the star is destroyed), procedural stars, and the other bodies in the sky as real
// little spheres lit by the sun direction (so their phase is right), optionally ringed.
import * as THREE from 'three';
import { rng, GLSL_NOISE } from './noise.js';

export const SKY_R = 3.0e5;        // dome radius (m); camera far plane is beyond it
const BODY_D = 2.6e5;              // distance at which sky bodies are drawn
const STAR_D = 2.8e5;
const MIN_ANG = 0.15;              // deg: tiny bodies are enlarged to at least this so you can see (and shoot) them

const LOGDEPTH_V = ['#include <common>\n#include <logdepthbuf_pars_vertex>\n', '\n#include <logdepthbuf_vertex>\n'];
const LOGDEPTH_F = ['#include <common>\n#include <logdepthbuf_pars_fragment>\n', '\n#include <logdepthbuf_fragment>\n'];

function domeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSunAng: { value: 0.003 },
      uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uAtm: { value: 0 }, uThin: { value: 0 },
      uAlive: { value: 1 }, uNebula: { value: 0 }, uTime: { value: 0 }, uGround: { value: new THREE.Color() },
    },
    vertexShader: `${LOGDEPTH_V[0]}
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        ${LOGDEPTH_V[1]}
      }`,
    fragmentShader: `${LOGDEPTH_F[0]}
      ${GLSL_NOISE}
      uniform vec3 uSun, uSunCol, uZen, uHor, uGround; uniform float uSunAng, uAtm, uThin, uAlive, uNebula, uTime;
      varying vec3 vDir;
      void main() {
        ${LOGDEPTH_F[1]}
        vec3 d = normalize(vDir);
        float cs = dot(d, uSun);
        float ang = acos(clamp(cs, -1.0, 1.0));
        float h = max(d.y, 0.0);
        float day = smoothstep(-0.2, 0.1, uSun.y) * uAlive;
        // gradient: thicker air path near the horizon -> brighter, hazier
        vec3 col = mix(uHor, uZen, pow(h, 0.5));
        // sunset: low sun reddens the sky around it (longer path through the air scatters the blue out)
        float low = smoothstep(0.45, 0.0, uSun.y) * smoothstep(-0.25, -0.02, uSun.y);
        col = mix(col, col * vec3(1.7, 0.75, 0.4) + vec3(0.12, 0.03, 0.0), low * (0.35 + 0.65 * pow(max(cs, 0.0), 3.0)) * (1.0 - h * 0.7));
        col *= uAtm * (day * 0.98 + 0.012);
        if (d.y < 0.0) col = mix(col, uGround * uAtm * (0.05 + 0.4 * day), smoothstep(0.0, -0.08, d.y));
        // forward scattering glow around the sun (needs air), plus a small corona even in vacuum (your eye/visor)
        col += uSunCol * uAlive * (uAtm * (0.5 * pow(max(cs, 0.0), 24.0) + 0.25 * pow(max(cs, 0.0), 4.0)) * smoothstep(-0.12, 0.05, d.y));
        col += uSunCol * uAlive * 0.35 * exp(-ang / (uSunAng * 2.5)) ;
        // tenuous atmosphere (e.g. Pluto): black sky with a thin blue haze ring at the limb
        col += uHor * uThin * exp(-abs(d.y) * 55.0) * (0.25 + 0.75 * smoothstep(-0.3, 0.1, uSun.y));
        // the sun's disc (limb-darkened)
        float disc = 1.0 - smoothstep(uSunAng * 0.9, uSunAng, ang);
        col += uSunCol * disc * uAlive * (6.0 - 3.0 * ang / uSunAng);
        // nebula left over after the star is blown up
        if (uNebula > 0.0) {
          float rad = 0.03 + 0.45 * uNebula;
          vec3 ax = normalize(cross(uSun, vec3(0.0, 1.0, 0.01)));
          vec2 p = vec2(dot(d, ax), dot(d, cross(uSun, ax))) / rad;
          float r = length(p) + 0.35 * (sfbm(p * 2.5 + uTime * 0.01) - 0.5);
          float shell = smoothstep(1.0, 0.55, r) * (0.35 + 0.65 * smoothstep(0.1, 0.8, r));
          float wisps = sfbm(p * 5.0 + 3.0);
          vec3 neb = mix(vec3(0.9, 0.25, 0.5), vec3(0.2, 0.6, 1.0), smoothstep(0.3, 0.9, r + 0.3 * wisps));
          col += neb * shell * (0.25 + 0.75 * wisps) * smoothstep(0.0, 0.05, cs) * (1.0 - 0.6 * uNebula * 0.0) * 0.9;
          col += vec3(0.8, 0.9, 1.0) * exp(-length(p) * 30.0) * 2.0;   // the remnant (a tiny neutron star)
        }
        gl_FragColor = vec4(col, 1.0);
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

function starsMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uVis: { value: 1 }, uScale: { value: 1 } },
    vertexShader: `${LOGDEPTH_V[0]}
      attribute float size; attribute vec3 color; varying vec3 vCol; uniform float uScale;
      void main() { vCol = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uScale; ${LOGDEPTH_V[1]} }`,
    fragmentShader: `${LOGDEPTH_F[0]}
      varying vec3 vCol; uniform float uVis;
      void main() { ${LOGDEPTH_F[1]} vec2 p = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(p));
        gl_FragColor = vec4(vCol * uVis * a, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
}

const BODY_VS = `${LOGDEPTH_V[0]}
  varying vec3 vN; varying vec3 vObj;
  void main() { vN = normalize(mat3(modelMatrix) * normal); vObj = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${LOGDEPTH_V[1]} }`;

function bodyMaterial(color, banded, seed) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color().fromArray(color) }, uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyAdd: { value: new THREE.Color(0, 0, 0) }, uSeed: { value: seed },
      uBand: { value: banded ? 1 : 0 },
    },
    vertexShader: BODY_VS,
    fragmentShader: `${LOGDEPTH_F[0]}
      ${GLSL_NOISE}
      uniform vec3 uCol, uSun, uSunCol, uSkyAdd; uniform float uSeed, uBand; varying vec3 vN; varying vec3 vObj;
      void main() { ${LOGDEPTH_F[1]}
        vec3 n = normalize(vN);
        float lam = max(dot(n, uSun), 0.0);
        vec3 o = normalize(vObj);
        float tex;
        if (uBand > 0.5) {   // zonal cloud bands of a giant planet
          float lat = o.y + 0.04 * sfbm(o.xz * 6.0 + uSeed);
          tex = 0.75 + 0.25 * sin(lat * 23.0 + uSeed) + 0.12 * sin(lat * 61.0) ;
        } else {
          tex = 0.7 + 0.5 * sfbm(o.xy * 3.0 + o.z * 2.0 + uSeed);
        }
        vec3 c = uCol * tex * (lam * 1.1 + 0.015) * uSunCol;
        gl_FragColor = vec4(c + uSkyAdd, 1.0);
        #include <colorspace_fragment>
      }`,
    fog: false,
  });
}

function ringMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color().fromArray(color) }, uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color(1, 1, 1) }, uIn: { value: 1.2 }, uOut: { value: 2.3 }, uNrm: { value: new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: `${LOGDEPTH_V[0]}
      varying vec3 vObj; void main() { vObj = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${LOGDEPTH_V[1]} }`,
    fragmentShader: `${LOGDEPTH_F[0]}
      uniform vec3 uCol, uSun, uSunCol, uNrm; uniform float uIn, uOut; varying vec3 vObj;
      void main() { ${LOGDEPTH_F[1]}
        float r = length(vObj.xy);
        float t = (r - uIn) / (uOut - uIn);
        float dens = 0.55 + 0.3 * sin(t * 40.0) + 0.15 * sin(t * 113.0);
        dens *= smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.95, t) * (1.0 - 0.85 * smoothstep(0.6, 0.62, t) * smoothstep(0.68, 0.66, t));
        float lam = 0.25 + 0.75 * abs(dot(uNrm, uSun));
        gl_FragColor = vec4(uCol * uSunCol * lam * 1.1, dens * 0.85);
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

export function createSky(low) {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 48, 24), domeMaterial());
  dome.renderOrder = -10; dome.frustumCulled = false;
  group.add(dome);
  const starMat = starsMaterial();
  const stars = new THREE.Points(new THREE.BufferGeometry(), starMat);
  stars.renderOrder = -9; stars.frustumCulled = false;
  group.add(stars);
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const sphereGeo = new THREE.SphereGeometry(1, 64, 32);
  const ringGeo = new THREE.RingGeometry(1, 2, 96, 1);
  let bodies = [], debris = [], sunDir = new THREE.Vector3(0, 1, 0), sunAng = 0.003, starSeed = -1;
  const st = { alive: 1, nebula: 0, dead: false, deadT: 0 };

  function setup(spec, colors) {
    const u = dome.material.uniforms;
    sunDir.fromArray(spec.sun.dir).normalize();
    sunAng = Math.max(0.0008, (spec.sun.angularDiameterDeg || 0.5) / 2 * Math.PI / 180);
    u.uSun.value.copy(sunDir); u.uSunCol.value.fromArray(spec.sun.color || [1, 1, 1]); u.uSunAng.value = sunAng;
    const p = spec.pressureBar || 0;
    // optical-depth-ish: 0 = vacuum, ~1 for Earth-like air; tenuous atmospheres only get a thin limb haze
    const atm = colors.sky ? Math.min(1, Math.sqrt(p / 0.6) + (p > 0.003 ? 0.25 : 0)) : 0;
    u.uAtm.value = atm;
    u.uThin.value = !colors.sky && colors.haze ? 1 : 0;
    u.uZen.value.fromArray(colors.sky || [0, 0, 0]);
    u.uHor.value.fromArray(colors.haze || colors.sky || [0, 0, 0]);
    u.uGround.value.fromArray(spec.colors?.ground || [0.3, 0.3, 0.3]);
    u.uNebula.value = 0; st.alive = 1; st.nebula = 0; st.dead = false;
    u.uAlive.value = 1;
    if (starSeed !== spec.sky?.starSeed) {
      starSeed = spec.sky?.starSeed ?? 1;
      stars.geometry.dispose();
      stars.geometry = starsGeometry(starSeed, low ? 1500 : 3500);
    }
    clearBodies();
    for (const b of spec.sky?.bodies || []) {
      const angDeg = Math.max(MIN_ANG, b.angularDiameterDeg || 0);
      const dir = new THREE.Vector3().fromArray(b.dir).normalize();
      const rad = BODY_D * Math.tan(angDeg / 2 * Math.PI / 180);
      const banded = GAS_NAMES.test(b.name || b.id) || (b.angularDiameterDeg > 3 && !!b.ring);
      const mesh = new THREE.Mesh(sphereGeo, bodyMaterial(b.color || [0.7, 0.7, 0.7], banded, (b.id || '').length * 1.7));
      mesh.scale.setScalar(rad);
      mesh.renderOrder = -8;
      mesh.material.uniforms.uSun.value.copy(sunDir);
      mesh.material.uniforms.uSunCol.value.fromArray(spec.sun.color || [1, 1, 1]);
      const holder = new THREE.Group();
      holder.add(mesh);
      if (b.ring) {
        const rm = ringMaterial(b.color || [0.8, 0.75, 0.6]);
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

  function update(dt, camera, day, skyAdd, time) {
    group.position.copy(camera.position);
    const u = dome.material.uniforms;
    u.uTime.value = time;
    starMat.uniforms.uVis.value = Math.max(0, 1 - day * u.uAtm.value * 6);
    if (st.dead) {
      st.deadT += dt;
      st.alive = Math.max(0, 1 - st.deadT / 0.6);
      st.nebula = Math.min(1, st.deadT / 60);
      u.uAlive.value = st.alive; u.uNebula.value = Math.max(0.02, st.nebula);
    }
    for (const b of bodies) b.mesh.material.uniforms.uSkyAdd.value.copy(skyAdd);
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
    group, setup, pick, bodyGone, update, state: st,
    get sunDir() { return sunDir; },
    bodies: () => bodies,
    setPixelScale(s) { starMat.uniforms.uScale.value = s; },
    clear: clearBodies,
  };
}
