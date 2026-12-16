// Collision effects for the solar-system scene: a flash when two bodies merge, and the (entirely unscientific)
// explosion of the Sun. Everything is positioned by the caller each frame, because the scene origin moves.
import * as THREE from 'three';

function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([at, col]) => g.addColorStop(at, col));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createEffects({ scene, U, LOG_V, LOG_F, LOW }) {
  const flashTex = radialTexture([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,236,190,0.8)'], [0.5, 'rgba(255,170,80,0.2)'], [1, 'rgba(255,120,40,0)']]);
  const sprite = () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    s.visible = false; s.renderOrder = 6; scene.add(s); return s;
  };
  const shell = (color, power) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 }, uPower: { value: power } },
      vertexShader: `${LOG_V} varying vec3 vN; varying vec3 vW;
        void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz;
          gl_Position=projectionMatrix*viewMatrix*w;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOG_F} uniform vec3 uColor; uniform float uOpacity; uniform float uPower; varying vec3 vN; varying vec3 vW;
        void main(){
          #include <logdepthbuf_fragment>
          float x=abs(dot(normalize(vN),normalize(cameraPosition-vW)));
          gl_FragColor=vec4(uColor*uOpacity*(0.04+pow(1.0-x,uPower)),1.0);
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return m;
  };

  // --- small flashes (pooled) --------------------------------------------------------------------------
  const flashes = Array.from({ length: 6 }, () => ({ s: sprite(), age: 9, body: 0, size: 1 }));
  function flash(body, size) {
    const f = flashes.reduce((a, b) => (b.age > a.age ? b : a));
    f.age = 0; f.body = body; f.size = size;
  }

  // --- the Sun explodes ----------------------------------------------------------------------------------
  const big = sprite(), fireball = shell('#ff8a2a', 1.3), shock = shell('#bcd8ff', 5.0);
  const COUNT = LOW ? 1200 : 4000, dirs = new Float32Array(COUNT * 3), dPos = new Float32Array(COUNT * 3), dCol = new Float32Array(COUNT * 3);
  let seed = 77; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < COUNT; i++) {
    const z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt(1 - z * z), sp = 0.04 + 0.5 * Math.pow(rnd(), 2.2);
    dirs.set([r * Math.cos(a) * sp, z * sp, r * Math.sin(a) * sp], i * 3);
    const hot = rnd();
    dCol.set([1, 0.45 + 0.5 * hot, 0.15 + 0.6 * hot * hot], i * 3);
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
  const debris = new THREE.Points(dGeo, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false }));
  debris.visible = false; debris.frustumCulled = false; debris.renderOrder = 5; scene.add(debris);
  let boom = -1; // seconds since the explosion started, -1 = none

  return {
    flash,
    explode() { if (boom < 0) boom = 0; },
    get exploded() { return boom >= 0; },
    // how much of the Sun is left to draw: 1 = intact, 0 = only the remnant
    get sunLeft() { return boom < 0 ? 1 : Math.max(0, 1 - boom / 0.6); },
    reset() {
      boom = -1;
      for (const o of [big, fireball, shock, debris]) o.visible = false;
      flashes.forEach((f) => { f.age = 9; f.s.visible = false; });
    },
    // dt: real seconds · posOf(i): scene position of body i · sunR: displayed radius of the Sun
    update(dt, posOf, sunR) {
      for (const f of flashes) {
        f.age += dt;
        f.s.visible = f.age < 1.6;
        if (!f.s.visible) continue;
        const k = f.age / 1.6;
        f.s.position.copy(posOf(f.body));
        f.s.scale.setScalar(f.size * (4 + 26 * Math.sqrt(k)));
        f.s.material.opacity = (1 - k) * (1 - k);
      }
      if (boom < 0) return;
      boom += dt;
      const c = posOf(0), t = boom;
      big.visible = t < 5;
      if (big.visible) { big.position.copy(c); big.scale.setScalar(sunR * (12 + 900 * Math.min(1, t / 0.8))); big.material.opacity = Math.max(0, 1 - t / 5) ** 2; }
      fireball.visible = t < 14;
      if (fireball.visible) { fireball.position.copy(c); fireball.scale.setScalar(sunR + 0.09 * U * t); fireball.material.uniforms.uOpacity.value = 0.9 * Math.max(0, 1 - t / 14) ** 2; }
      shock.visible = t < 22;
      if (shock.visible) { shock.position.copy(c); shock.scale.setScalar(sunR * 2 + 0.75 * U * t); shock.material.uniforms.uOpacity.value = 1.4 * Math.max(0, 1 - t / 22) ** 1.5; }
      debris.visible = t < 26;
      if (debris.visible) {
        debris.position.copy(c);
        const s = U * t * (1 - 0.012 * t);
        for (let i = 0; i < COUNT * 3; i++) dPos[i] = dirs[i] * s;
        dGeo.attributes.position.needsUpdate = true;
        debris.material.opacity = Math.max(0, 1 - t / 26);
      }
    },
  };
}
