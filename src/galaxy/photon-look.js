// What the journey of a particle of light (photon.js) looks like where the page has no picture of its own: inside the Sun, among the
// other light on the way, and the eye at the end. All of it is made up: nobody has seen a photon from beside it.
import * as THREE from 'three';

const QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = /* glsl */`
  float h3(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.23, 0.37)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const screen = (material) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); m.frustumCulled = false; return m; };
const soft = () => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
};
const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };

// ---- inside the Sun: glowing gas, electrons, and one's own way as a trail with a corner at every collision
export function createInside(low) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.05, 200), TRAIL = 70, N = low ? 220 : 700, BOX = 26, glow = soft();
  const u = { uT: { value: 0 }, uR: { value: 0 }, uAt: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3() }, uY: { value: new THREE.Vector3() }, uZ: { value: new THREE.Vector3() }, uUp: { value: 0 }, uHit: { value: 0 } };
  const fog = screen(new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: QUAD, fragmentShader: /* glsl */`
    varying vec2 vUv; uniform float uT, uR, uUp, uHit; uniform vec3 uAt, uX, uY, uZ; ${NOISE}
    void main(){
      vec2 q = vUv * 2.0 - 1.0; vec3 d = normalize(q.x * uX + q.y * uY + uZ), at = uAt * 0.11 - vec3(0.0, uUp, 0.0), sum = vec3(0.0);
      float boil = smoothstep(0.66, 0.8, uR), mid = smoothstep(0.12, 0.5, uR), w = 1.0, jit = h3(vec3(gl_FragCoord.xy, 1.0));
      vec3 deep = mix(mix(vec3(0.07, 0.03, 0.26), vec3(0.23, 0.02, 0.2), mid), vec3(0.24, 0.035, 0.0), boil), glow = mix(mix(vec3(0.2, 0.62, 1.0), vec3(1.0, 0.24, 0.5), mid), vec3(1.0, 0.36, 0.05), boil), hot = mix(mix(vec3(0.75, 0.95, 1.0), vec3(1.0, 0.74, 0.36), mid), vec3(1.0, 0.86, 0.42), boil);
      for (int i = 0; i < ${low ? 5 : 11}; i++) {
        float t = (float(i) + 0.35 * jit) * ${low ? '0.62' : '0.3'} + 0.12; vec3 p = at + d * t; p += 0.55 * vec3(n3(p * 1.3 + uT * 0.11), n3(p * 1.3 + 7.0 - uT * 0.09), n3(p * 1.3 + 13.0));
        float a = n3(p * 1.7), b = n3(p * 4.6 + a * 2.5 + uT * 0.16), f = pow(1.0 - abs(2.0 * mix(a, b, 0.34) - 1.0), mix(15.0, 6.0, boil)), lump = smoothstep(0.35, 0.8, a);
        sum += w * (deep * (0.12 + 1.3 * lump) + glow * f * (0.35 + 1.5 * lump) + hot * pow(f, 4.0) * 1.8 * lump); w *= ${low ? '0.68' : '0.83'};
      }
      sum *= ${low ? '0.36' : '0.2'}; sum *= 1.0 + 0.3 * uHit; sum *= 1.0 - 0.32 * dot(q, q) * 0.5;
      gl_FragColor = vec4(1.0 - exp(-1.7 * sum), 1.0);
    }` })); fog.renderOrder = -5; scene.add(fog);
  const at = new Float32Array(3 * N); for (let i = 0; i < 3 * N; i++) at[i] = (Math.random() - 0.5) * BOX;
  const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)), new THREE.PointsMaterial({ map: glow, size: 0.36, color: 0x9fe8ff, opacity: 0.75, ...ADD })); dots.frustumCulled = false; scene.add(dots);
  // the trail: a quad for each piece, turned towards the eye in the shader
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.instanceCount = 0;
  const A = new THREE.InstancedBufferAttribute(new Float32Array(4 * TRAIL), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(4 * TRAIL), 4); geo.setAttribute('aA', A); geo.setAttribute('aB', B);
  const trail = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, vertexShader: `attribute vec4 aA, aB; varying float vS, vK; void main(){
      vec4 a = modelViewMatrix * vec4(aA.xyz, 1.0), b = modelViewMatrix * vec4(aB.xyz, 1.0); vec3 p = mix(a.xyz, b.xyz, position.x), along = b.xyz - a.xyz, n = cross(along, p); float l = length(n); vS = position.y; vK = mix(aA.w, aB.w, position.x);
      p += (l > 1e-5 ? n / l : vec3(0.0)) * position.y * 0.13; gl_Position = projectionMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying float vS, vK; void main(){ float c = 1.0 - abs(vS); vec3 hue = 0.55 + 0.45 * cos(6.283 * (vK * 1.6 + vec3(0.0, 0.33, 0.67))); gl_FragColor = vec4((hue * c * c + pow(c, 9.0)) * vK * vK, 1.0); }` })); trail.frustumCulled = false; scene.add(trail);
  const sprite = (size, color) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, ...ADD })); s.scale.setScalar(size); scene.add(s); return s; };
  const me = sprite(1.5, 0xffffff), halo = sprite(4.4, 0xffd27a), flash = sprite(1, 0xffffff);
  const pos = new THREE.Vector3(), dir = new THREE.Vector3(0.6, 0.3, -0.7).normalize(), eye = new THREE.Vector3(3, 2, 7), mid = new THREE.Vector3(), way = [pos.clone()], v = new THREE.Vector3(), side = new THREE.Vector3(); let left = 1.5, hit = 0, spin = 0;
  const bump = (to = null) => { way.push(pos.clone()); if (way.length > TRAIL) way.shift(); flash.position.copy(pos); hit = 1; if (to) dir.copy(to); else dir.randomDirection(); left = 0.6 - 1.5 * Math.log(1 - 0.95 * Math.random()); };
  return {
    // one more collision, now (somebody has pushed)
    bump,
    // r: how far out, 0..1; carried: with the boiling gas; look: how far somebody has turned the view, radians
    step(dt, r, carried, look) {
      u.uT.value += dt; u.uR.value = r; hit = Math.max(0, hit - dt * 3.2); u.uHit.value = hit;
      if (carried) { v.set(Math.sin(u.uT.value * 1.9) * 0.5, 1, Math.cos(u.uT.value * 1.4) * 0.5).normalize(); dir.lerp(v, 1 - Math.exp(-3 * dt)).normalize(); u.uUp.value += dt * 0.35; }
      let go = 7.5 * dt; while (go > 0) { const s = Math.min(go, left); pos.addScaledVector(dir, s); go -= s; left -= s; if (left <= 1e-6) { if (carried) { way.push(pos.clone()); if (way.length > TRAIL) way.shift(); left = 0.5; } else bump(); } }
      mid.lerp(pos, 1 - Math.exp(-2.4 * dt)); spin += dt * 0.12; const a = spin + look.yaw, b = Math.max(-1.3, Math.min(1.3, 0.25 + look.pitch));
      eye.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(8.5).add(mid); cam.position.copy(eye); cam.lookAt(mid); cam.updateMatrixWorld();
      me.position.copy(pos); halo.position.copy(pos); halo.material.color.setHSL((u.uT.value * 0.13) % 1, 0.9, 0.62); flash.scale.setScalar(0.4 + 5 * (1 - hit)); flash.material.opacity = hit * hit;
      dots.material.color.setHSL(r > 0.66 ? 0.1 : 0.53 + 0.3 * r, 1, 0.75);
      for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const c = eye.getComponent(k), o = 3 * i + k, d = at[o] - c; if (Math.abs(d) > BOX / 2) at[o] -= Math.sign(d) * BOX * Math.ceil(Math.abs(d) / BOX - 0.5); }
      dots.geometry.attributes.position.needsUpdate = true;
      const n = way.length; for (let i = 0; i < n; i++) { const p = way[i], q = way[i + 1] ?? pos; A.setXYZW(i, p.x, p.y, p.z, i / n); B.setXYZW(i, q.x, q.y, q.z, (i + 1) / n); } A.needsUpdate = B.needsUpdate = true; geo.instanceCount = n;
    },
    render(renderer, aspect) {
      if (cam.aspect !== aspect) { cam.aspect = aspect; } cam.fov = aspect < 1 ? 78 : 62; cam.updateProjectionMatrix(); const f = Math.tan(cam.fov * Math.PI / 360), e = cam.matrixWorld;
      u.uX.value.setFromMatrixColumn(e, 0).multiplyScalar(f * aspect); u.uY.value.setFromMatrixColumn(e, 1).multiplyScalar(f); u.uZ.value.setFromMatrixColumn(e, 2).negate(); u.uAt.value.copy(cam.position);
      renderer.render(scene, cam);
    },
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); glow.dispose(); },
  };
}

// ---- on the way: the other light, which keeps its place beside one (nothing overtakes light, light least of all), and the
// solar wind, which one runs through
export function createCompany(low) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.05, 400), N = low ? 90 : 260, W = low ? 70 : 220, glow = soft(), at = new Float32Array(3 * N), col = new Float32Array(3 * N), c = new THREE.Color();
  for (let i = 0; i < N; i++) { const a = 6.283 * Math.random(), r = 2.2 + 24 * Math.random() ** 1.3; at.set([r * Math.cos(a), r * Math.sin(a), (Math.random() - 0.5) * 90], 3 * i); c.setHSL(0.8 * Math.random(), 0.95, 0.66); col.set([c.r, c.g, c.b], 3 * i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const others = new THREE.Points(g, new THREE.PointsMaterial({ map: glow, size: 1.1, vertexColors: true, ...ADD })); others.frustumCulled = false;
  const ends = new Float32Array(6 * W), tint = new Float32Array(6 * W), from = Array.from({ length: W }, () => [0, 0, (Math.random() - 0.5) * 200]).map((p) => { const a = 6.283 * Math.random(), r = 3 + 26 * Math.random(); return [r * Math.cos(a), r * Math.sin(a), p[2]]; });
  for (let i = 0; i < W; i++) tint.set([0, 0, 0, 0.5, 0.62, 0.85], 6 * i);
  const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.BufferAttribute(ends, 3)); l.setAttribute('color', new THREE.BufferAttribute(tint, 3)); const wind = new THREE.LineSegments(l, new THREE.LineBasicMaterial({ vertexColors: true, ...ADD })); wind.frustumCulled = false; const all = new THREE.Group(); all.add(others, wind); scene.add(all); let t = 0;
  return {
    // q: how the flight's own axes (-z ahead) are turned in the view; pace 0..1; k: how much of it one sees
    render(renderer, dt, q, aspect, pace, k) {
      if (k <= 0) return; t += dt; const run = dt * (12 + 190 * pace), len = 0.6 + 13 * pace; all.quaternion.copy(q); others.rotation.z = t * 0.02; others.material.opacity = 0.85 * k; wind.material.opacity = 0.75 * k;
      for (let i = 0; i < W; i++) { const p = from[i]; p[2] += run; if (p[2] > 100) p[2] -= 200; ends.set([p[0], p[1], p[2] - len, p[0], p[1], p[2]], 6 * i); } l.attributes.position.needsUpdate = true;
      cam.aspect = aspect; cam.updateProjectionMatrix(); const auto = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, cam); renderer.autoClear = auto;
    },
    dispose() { g.dispose(); l.dispose(); others.material.dispose(); wind.material.dispose(); glow.dispose(); },
  };
}

// ---- the eye, from a hand's breadth to nothing
export function createEye(low) {
  const u = { uA: { value: 1 }, uOpen: { value: 1 }, uNear: { value: 0 }, uUp: { value: 0 }, uAsp: { value: 1 }, uT: { value: 0 }, uRed: { value: 0 }, uGaze: { value: new THREE.Vector2() }, uGlow: { value: 0 }, uBrown: { value: 0 }, uSkin: { value: new THREE.Color(0.8, 0.56, 0.44) } };
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = screen(new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, vertexShader: QUAD, fragmentShader: /* glsl */`
    varying vec2 vUv; uniform float uA, uOpen, uNear, uUp, uAsp, uT, uRed, uGlow, uBrown; uniform vec2 uGaze; uniform vec3 uSkin; ${NOISE}
    float n2(vec2 p){ return n3(vec3(p, 3.7)); }
    float fb(vec2 p){ return 0.5 * n2(p) + 0.25 * n2(p * 2.1 + 4.0) + 0.125 * n2(p * 4.3 + 9.0) + 0.0625 * n2(p * 8.7); }
    float arch(float x, float s){ return pow(max(0.0, 1.0 - x * x), s); }
    float upper(float x){ return 0.56 * arch(x + 0.06 * (1.0 - x * x), 0.72); }
    float lower(float x){ return -0.33 * arch(x - 0.05 * (1.0 - x * x), 0.85); }
    vec3 skin(vec2 p, float lid){
      float big = fb(p * 2.2), pore = n2(mat2(0.8, -0.6, 0.6, 0.8) * p * 41.0) * n2(mat2(0.5, 0.87, -0.87, 0.5) * p * 29.0 + 5.0), line = n2(vec2(p.x * 5.0 + 0.8 * p.y, p.y * 46.0 + 5.0 * n2(p * 2.6)));
      vec3 c = uSkin * (0.8 + 0.36 * big); c *= 1.05 - 0.2 * pore * (1.0 - 0.6 * lid); c *= 0.9 + 0.17 * mix(line, 0.5, 1.0 - 0.75 * lid); c = mix(c, c * vec3(1.05, 0.74, 0.7), 0.35 * lid + 0.25 * smoothstep(0.55, 0.3, big));
      float vein = pow(1.0 - abs(2.0 * n2(p * vec2(3.6, 5.2) + 2.0) - 1.0), 14.0); return mix(c, c * vec3(0.78, 0.68, 0.86), 0.3 * lid * vein);
    }
    void main(){
      vec2 p = (vUv * 2.0 - 1.0 - vec2(0.0, uUp)) * (uAsp > 1.0 ? vec2(uAsp, 1.0) : vec2(1.0, 1.0 / uAsp)) * mix(1.45, 0.5, uNear) * (uAsp > 1.0 ? 0.8 : 1.0); p.y += 0.05; float px = fwidth(p.x) + 1e-4;
      float hi = upper(p.x), lo = lower(p.x), edge = mix(lo + 0.012, hi, uOpen), within = step(abs(p.x), 1.0), soft = smoothstep(1.0, 0.8, abs(p.x));
      // the ball
      vec2 e = p - vec2(0.0, 0.07) - uGaze; float r = length(e), a = atan(e.y, e.x); vec3 ball = vec3(0.86, 0.84, 0.82) * (1.0 - 0.36 * p.x * p.x);
      float veins = pow(1.0 - abs(2.0 * n2(p * vec2(4.0, 11.0) + 2.0 * n2(p * 5.0)) - 1.0), 22.0); ball = mix(ball, vec3(0.75, 0.24, 0.2), 0.55 * veins * smoothstep(0.45, 0.95, abs(p.x))); ball = mix(ball, vec3(0.82, 0.42, 0.38), smoothstep(0.86, 0.97, -p.x));
      float fib = 0.6 * n2(vec2(a * 26.0, r * 5.0)) + 0.4 * n2(vec2(a * 61.0, r * 13.0)), pupil = 0.13 + 0.012 * n2(vec2(a * 5.0, uT * 0.8)), ring = smoothstep(pupil, 0.4, r);
      vec3 iris = mix(mix(vec3(0.72, 0.44, 0.13), vec3(0.18, 0.46, 0.42), smoothstep(0.1, 0.5, ring + 0.3 * (fib - 0.5))), vec3(0.07, 0.2, 0.32), smoothstep(0.5, 1.0, ring)); iris = mix(iris, mix(vec3(0.85, 0.5, 0.12), vec3(0.34, 0.13, 0.05), smoothstep(0.15, 0.8, ring)), 0.85 * uBrown); iris *= 0.42 + 1.25 * fib * fib + 0.35 * smoothstep(0.2, -0.3, e.y); iris *= 1.0 - 0.85 * smoothstep(0.35, 0.43, r);
      iris = mix(vec3(0.006), iris, smoothstep(pupil - 0.012, pupil + 0.014, r)); ball = mix(ball, iris, smoothstep(0.432, 0.405, r));
      // what is mirrored in it: the sky, the horizon with a town, the Sun one comes from
      vec2 m = e + vec2(0.0, 0.02); float cornea = smoothstep(0.46, 0.36, r), town = 0.03 * step(0.45, n2(vec2(floor(m.x * 34.0), 2.0))) + 0.02 * n2(vec2(m.x * 9.0, 1.0)); ball += cornea * vec3(0.32, 0.5, 0.72) * 0.34 * smoothstep(-0.03 + town, 0.3, m.y); ball += cornea * vec3(1.0, 0.95, 0.85) * (smoothstep(0.045, 0.02, length(e - vec2(0.1, 0.16))) + 0.35 * exp(-90.0 * dot(e - vec2(0.1, 0.16), e - vec2(0.1, 0.16))));
      ball *= 0.35 + 0.65 * smoothstep(0.0, 0.2, edge - p.y); ball *= 0.6 + 0.4 * smoothstep(0.0, 0.06, p.y - lo); ball += 0.5 * smoothstep(0.018, 0.004, abs(p.y - lo - 0.018)) * smoothstep(0.3, 0.8, n2(vec2(p.x * 7.0, 4.0))) * soft;
      // lids: skin with a rim, a fold above
      float onLid = soft * step(edge, p.y) * smoothstep(hi + 0.17, hi + 0.12, p.y); float stretch = (p.y - edge) / max(0.05, hi + 0.15 - edge); vec3 face = skin(p, 0.0), lid = skin(vec2(p.x, stretch * 0.32 + 3.0), 1.0) * (0.82 + 0.3 * sin(3.1416 * clamp(stretch, 0.0, 1.0)));
      vec3 c = mix(face, lid, onLid); c *= 1.0 - 0.5 * soft * smoothstep(0.05, 0.0, abs(p.y - hi - 0.15 - 0.02 * p.x)) * (0.45 + 0.55 * uOpen); c *= 1.0 - 0.22 * soft * smoothstep(0.03, 0.0, abs(p.y - lo + 0.16 - 0.03 * p.x));
      c = mix(c, mix(vec3(0.86, 0.5, 0.43), uSkin, 0.6 * uBrown), soft * smoothstep(0.035, 0.005, max(p.y > 0.5 * (edge + lo) ? p.y - edge : lo - p.y, 0.0)) * 0.6);
      float gap = within * smoothstep(-px, px, p.y - lo) * smoothstep(-px, px, edge - p.y); c = mix(c, ball, gap); c *= 1.0 - 0.7 * within * (1.0 - uOpen) * smoothstep(0.02, 0.0, abs(p.y - edge));
      // the light one brings along, and red shining through the lid
      float spot = exp(-4.0 * dot(p, p)); c = mix(c, vec3(0.95, 0.15, 0.05) * (0.55 + 0.45 * spot), uRed * soft * smoothstep(lo - 0.02, lo + 0.02, p.y) * smoothstep(1.3, 0.1, length(p))); c += uGlow * vec3(1.0, 0.85, 0.6) * spot * spot * (1.0 - 0.5 * uRed);
      // lashes
      float lash = 0.0; for (int i = 0; i < ${low ? 26 : 46}; i++) { float k = float(i) / ${low ? '25.0' : '45.0'}, w = h3(vec3(float(i), 2.0, 5.0)), x = mix(-0.9, 0.97, k) + 0.02 * (w - 0.5), y = mix(lower(x) + 0.012, upper(x), uOpen), dir = mix(-0.75, 1.0, uOpen) + (uOpen < 0.43 ? -0.12 : 0.12), len = (0.2 + 0.12 * w) * (0.55 + 0.6 * k), t = (p.y - y) / (dir * len); if (t < 0.0 || t > 1.0) continue; float X = x + (0.28 * (k - 0.42) + 0.05 * (w - 0.5)) * t * (1.3 - 0.4 * t); lash = max(lash, smoothstep(0.011 * (1.0 - t) + px, 0.004 * (1.0 - t), abs(p.x - X))); }
      for (int i = 0; i < ${low ? 14 : 26}; i++) { float k = float(i) / ${low ? '13.0' : '25.0'}, w = h3(vec3(float(i), 8.0, 1.0)), x = mix(-0.7, 0.92, k), y = lower(x) - 0.02, t = (y - p.y) / (0.08 + 0.05 * w); if (t < 0.0 || t > 1.0) continue; float X = x + (0.16 * (k - 0.4) + 0.05 * (w - 0.5)) * t; lash = max(lash, 0.75 * smoothstep(0.007 * (1.0 - t) + px, 0.002, abs(p.x - X))); }
      c = mix(c, vec3(0.045, 0.028, 0.022), 0.92 * lash); gl_FragColor = vec4(c, uA);
    }` })); scene.add(quad);
  return {
    u,
    render(renderer, aspect, up = 0) { u.uAsp.value = aspect; u.uUp.value = up; const auto = renderer.autoClear; if (u.uA.value < 1) renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = auto; },
    dispose() { quad.geometry.dispose(); quad.material.dispose(); },
  };
}
