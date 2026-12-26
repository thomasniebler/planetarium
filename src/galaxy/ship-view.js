import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createCraft } from '../surface/gliders.js';
import { HDR } from '../common/picture.js';

// A chase view composited in its own metre-sized scene. A camera-space offset
// avoids subtracting metre distances from kpc coordinates and preserves aiming.
export function createShipView(renderer, low = false) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.1, 160);
  const model = createCraft({ renderer, low }), u = model.userData, tilt = () => { model.rotation.x = u.spec.turn ? u.spec.turn + 0.45 : 0.06; }; u.changed = tilt; tilt(); u.gear(false);
  if (!low && renderer) { const p = new THREE.PMREMGenerator(renderer), was = renderer.getRenderTarget(); scene.environment = p.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45; p.dispose(); renderer.setRenderTarget(was); }      // something for the metal to mirror
  scene.add(model, new THREE.HemisphereLight(0xb7d8ff, 0x4d3025, low ? 2 : 0.7));
  const key = new THREE.DirectionalLight(0xffe4c4, 3); key.position.set(6, 8, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x66aaff, 2); rim.position.set(-5, 0, -6); scene.add(rim);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1, 12),
    new THREE.MeshBasicMaterial({ color: 0x7affde, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(beam);
  // the air in front of it, glowing on the way down: a shell open to the back, brightest at its rim
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uT: { value: 0 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 p, n, e; void main() { p = position; vec4 q = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = -q.xyz; gl_Position = projectionMatrix * q;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform float uK, uT; varying vec3 p, n, e;
      void main() {
        #include <logdepthbuf_fragment>
        float face = abs(dot(normalize(n), normalize(e))), rim = pow(smoothstep(0.0, 0.95, face), 1.7), front = smoothstep(0.75, -0.9, p.z), low = 0.65 - 0.35 * p.y, a = atan(p.y, p.x);
        float streak = 0.75 + 0.25 * sin(a * 23.0 + 5.0 * sin(a * 7.0 + uT * 3.0)) * sin(p.z * 6.0 + uT * 31.0);
        vec3 c = mix(vec3(1.5, 0.28, 0.05), vec3(1.7, 1.05, 0.6), front * uK);
        gl_FragColor = vec4(c * rim * front * low * streak * uK * 0.8, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); glow.scale.set(9.8, 4.4, 10.5); glow.visible = false; glow.renderOrder = 8; scene.add(glow); let hot = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(0, 0, -120), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let burn = 0, t = 0, pulse = 0, mode = false, load = null;
  return {
    fire(galaxy = false) { pulse = galaxy ? 0.45 : 0.23; mode = galaxy; },
    render(renderer, aspect, dt, show, thrust = 0, away = 0, cargo = null, expedition = false, heat = 0) {   // away: 0..1, out of the picture while it lands; cargo: strapped to the hull
      if (cargo !== load) { if (load) u.hold.remove(load); if (cargo) u.hold.add(cargo); load = cargo; }
      if (load?.userData.turn) load.userData.turn.rotation.z += 0.25 * dt;
      if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
      model.visible = show && away < 1;
      model.position.set(0, -u.spec.above + (u.spec.turn ? 0 : 0.7) - 16 * away - (u.spec.turn ? 0 : u.spec.middle[1]), -u.spec.away(aspect));      // (as src/game/lowflight.js has it)
      t += dt; burn += ((thrust ? 1 : 0.1) - burn) * (1 - Math.exp(-4 * dt)); u.jet(burn, t);
      if (expedition) model.position.set(0, aspect < .75 ? -11 : -13, -48);
      u.flame.material.color.setHex(thrust ? 0xffd17a : 0xff8050).multiplyScalar(HDR.used ? (thrust ? (u.spec.turn ? 9 : 4) : 1.8) : 1);
      pulse = Math.max(0, pulse - dt);
      beam.visible = pulse > 0;
      if (beam.visible) {
        a.set(0, u.spec.turn ? 10.8 : 2, u.spec.turn ? 0 : -7.8).applyEuler(model.rotation).add(model.position);
        if (!show) a.set(0, -1.6, -8);
        axis.subVectors(b, a);
        beam.position.copy(a).addScaledVector(axis, 0.5);
        beam.quaternion.setFromUnitVectors(up, axis.clone().normalize());
        beam.scale.set(mode ? 4 : 1, axis.length(), mode ? 4 : 1);
        beam.material.color.setHex(mode ? 0xffa7ff : 0x7affde);
        beam.material.opacity = Math.min(1, pulse * 8);
      }
      hot += (heat - hot) * (1 - Math.exp(-3 * dt)); glow.visible = model.visible && hot > 0.01; if (glow.visible) { glow.material.uniforms.uK.value = hot * (0.93 + 0.07 * Math.sin(t * 43)); glow.material.uniforms.uT.value = t; glow.position.copy(model.position).add(a.fromArray(u.spec.turn ? [0, 1, -5] : u.spec.middle)); }
      if (!beam.visible && !model.visible) return;
      renderer.autoClear = false; renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}
