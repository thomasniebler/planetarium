// Effects: confetti/spark particles that fall under the world's real gravity (and are slowed by air drag only where
// there is air), the laser beam, scorch marks, and a full-screen fade/flash quad.
import * as THREE from 'three';
import { AFTER } from './waves.js';
import { glowTexture } from './sky.js';

export function createParticles(max) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), vel = new Float32Array(max * 3);
  const life = new Float32Array(max), ground = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setDrawRange(0, 0);
  const mat = new THREE.PointsMaterial({ size: 0.07, vertexColors: true, map: glowTexture(), transparent: true, depthWrite: false, alphaTest: 0.05 });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5; pts.layers.set(AFTER);
  let n = 0;
  const tc = new THREE.Color();
  return {
    obj: pts,
    // burst at p: count particles, speed, colours (array of THREE.Color / hex), groundY under them, lifetime
    burst(p, count, speed, colors, groundY, lifeS = 4, up = 0.6) {
      for (let k = 0; k < count && n < max; k++, n++) {
        const i = n;
        pos[3 * i] = p.x; pos[3 * i + 1] = p.y; pos[3 * i + 2] = p.z;
        let x = Math.random() * 2 - 1, y = Math.random() * 2 - 1 + up, z = Math.random() * 2 - 1;
        const l = Math.hypot(x, y, z) || 1, s = speed * (0.3 + 0.7 * Math.random()) / l;
        vel[3 * i] = x * s; vel[3 * i + 1] = y * s; vel[3 * i + 2] = z * s;
        tc.set(colors[Math.floor(Math.random() * colors.length)]);
        col[3 * i] = tc.r; col[3 * i + 1] = tc.g; col[3 * i + 2] = tc.b;
        life[i] = lifeS * (0.6 + 0.4 * Math.random());
        ground[i] = groundY;
      }
      g.setDrawRange(0, n);
    },
    update(dt, gAcc, drag) {
      const damp = Math.exp(-drag * dt);
      for (let i = 0; i < n; i++) {
        life[i] -= dt;
        if (life[i] <= 0) {          // swap-remove to keep the live particles contiguous
          n--;
          for (let a = 0; a < 3; a++) { pos[3 * i + a] = pos[3 * n + a]; vel[3 * i + a] = vel[3 * n + a]; col[3 * i + a] = col[3 * n + a]; }
          life[i] = life[n]; ground[i] = ground[n]; i--;
          continue;
        }
        vel[3 * i] *= damp; vel[3 * i + 1] = vel[3 * i + 1] * damp - gAcc * dt; vel[3 * i + 2] *= damp;
        pos[3 * i] += vel[3 * i] * dt; pos[3 * i + 1] += vel[3 * i + 1] * dt; pos[3 * i + 2] += vel[3 * i + 2] * dt;
        if (pos[3 * i + 1] < ground[i]) {
          pos[3 * i + 1] = ground[i]; vel[3 * i] *= 0.3; vel[3 * i + 1] = -vel[3 * i + 1] * 0.25; vel[3 * i + 2] *= 0.3;
        }
      }
      g.setDrawRange(0, n);
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    },
    // over into another frame (go: takes a point there)
    carry(go) { for (let i = 0; i < n; i++) { const y = pos[3 * i + 1], p = go([pos[3 * i], y, pos[3 * i + 2]]); pos.set(p, 3 * i); ground[i] += p[1] - y; } },
    clear() { n = 0; g.setDrawRange(0, 0); },
  };
}

export function createBeam() {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);        // unit length along +z
  const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xeafff6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x22ff99, transparent: true, opacity: 0.5, depthWrite: false,
    blending: THREE.AdditiveBlending }));
  const g = new THREE.Group();
  g.add(core, halo);
  g.visible = false;
  const impact = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x99ffcc, blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true }));
  impact.visible = false;
  let t = 0;
  return {
    group: g, impact,
    fire(from, to) {
      const d = to.clone().sub(from), L = d.length();
      g.position.copy(from); g.lookAt(to);
      core.scale.set(0.012, 0.012, L); halo.scale.set(0.045, 0.045, L);
      g.visible = true; t = 0.14;
      impact.position.copy(to); impact.visible = true;
      impact.scale.setScalar(Math.min(40, 0.6 + L * 0.01));
    },
    hide() { t = 0; g.visible = impact.visible = false; },
    update(dt) {
      if (t <= 0) return;
      t -= dt;
      const a = Math.max(0, t / 0.14);
      core.material.opacity = a; halo.material.opacity = 0.5 * a; impact.material.opacity = a;
      if (t <= 0) { g.visible = false; impact.visible = false; }
    },
  };
}

export function createScorches(max) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(10,8,6,0.95)'); gr.addColorStop(0.5, 'rgba(25,18,12,0.7)'); gr.addColorStop(1, 'rgba(30,20,15,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: true });
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1;
  let next = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  return {
    mesh,
    add(p, normal, size) {
      q.setFromUnitVectors(up, normal);
      const spin = new THREE.Quaternion().setFromAxisAngle(up, Math.random() * 6.28);
      m4.compose(p.clone().addScaledVector(normal, 0.03), q.multiply(spin), new THREE.Vector3(size, 1, size));
      mesh.setMatrixAt(next, m4);
      next = (next + 1) % max; mesh.count = Math.min(max, mesh.count + 1);
      mesh.instanceMatrix.needsUpdate = true;
    },
    carry(m) { for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m4); mesh.setMatrixAt(i, m4.premultiply(m)); } mesh.instanceMatrix.needsUpdate = true; },
    clear() { mesh.count = 0; next = 0; },
  };
}

// Full-screen colour quad drawn in the overlay pass (fade to black when falling, white flash when a star dies).
export function createFader() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(0, 0, 0) }, uA: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uA; void main() { gl_FragColor = vec4(uCol, uA); }',
    transparent: true, depthTest: false, depthWrite: false,
  }));
  m.frustumCulled = false; m.renderOrder = 1000;
  return m;
}
