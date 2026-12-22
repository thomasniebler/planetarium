import * as THREE from 'three';
import { createLightClock, emissionTime, LIGHT_RANGE_LY } from './lightcone.js';
import { REL_GLSL, relUniforms } from './relativity.js';
import { LY_KPC } from './skymath.js';

// The wavefront lives in the same scene as the stars, in kpc. An inertial
// light clock tracks the sample path separately from the rendered surface.
export function createEarthBeacon(scene, rel = relUniforms()) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1,48,32), new THREE.ShaderMaterial({
    uniforms: { uGlow: { value: 0 }, ...rel },
    vertexShader: `varying vec3 vN; varying vec3 vV; ${REL_GLSL}
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal);
      vV=normalize(-mv.xyz); float D; mv.xyz=aberrate(mv.xyz,D); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uGlow; varying vec3 vN; varying vec3 vV;
      void main(){float rim=pow(1.0-abs(dot(normalize(vN),normalize(vV))),4.0);
      gl_FragColor=vec4(vec3(.24,.84,1.)*(.018+rim*.48)*uGlow,1.0);}`,
    transparent:true, side:THREE.DoubleSide, depthTest:false, depthWrite:false, blending:THREE.AdditiveBlending,
  }));
  mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 7;scene.add(mesh);
  const pos = new THREE.Vector3(), relative = new THREE.Vector3();
  let active;
  const position = (sun, camera) => relative.copy(camera).sub(pos.copy(sun).add(active.offset)).divideScalar(LY_KPC).toArray();
  return {
    get active() { return !!active; },
    launch(offset, sun, camera, date) {
      active = { offset: offset.clone(), date, clock: null, expired: false, last: null, count: 0 };
      active.prev = position(sun,camera);
      active.clock = createLightClock(active.prev);
      active.last = active.clock.events[0] ?? null;
      active.count = active.clock.events.length;
    },
    reset() { active = null; mesh.visible = false; },
    update(sun, camera, dt, mode) {
      if (!active) return null;
      const p = position(sun,camera), distance = Math.hypot(...p);
      if (distance > LIGHT_RANGE_LY || active.clock.age > LIGHT_RANGE_LY * 2) active.expired = true;
      if (active.expired) {
        mesh.visible = false;
        return { expired:true, date:active.date };
      }
      const remaining = LIGHT_RANGE_LY * 2 - active.clock.age;
      const step = Math.min(dt, remaining);
      const end = step < dt ? active.prev.map((v,i) => v + (p[i]-v) * step/dt) : p;
      const hits = active.clock.advance(end,step);
      active.prev = end;
      if (step < dt) active.expired = true;
      if (hits.length) {
        active.last = hits.at(-1); active.count += hits.length;
      }
      const age = active.clock.age;
      mesh.visible = !active.expired && age > 0 && age <= LIGHT_RANGE_LY * 2;
      if (mesh.visible) {
        mesh.position.copy(pos); mesh.scale.setScalar(Math.max(age*LY_KPC,1e-14)); mesh.material.uniforms.uGlow.value = 1;
      }
      return { age, distance, emissionOffset: emissionTime(age,distance), date:active.date, last:active.last,
        count:active.count, hits, mode };
    },
  };
}
