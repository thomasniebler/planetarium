// Stars up close: the few stars nearest the camera become glowing balls of their real size and colour, with
// boiling granulation, darker edges (limb darkening) and a corona. Far away a star stays a point of light.
// Sizes follow from brightness and temperature (realsky.js, starRadius); the surface is a pattern in the style of
// the Sun's, not a picture of that star.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';
import { blackBodyRGB } from './cosmology.js';
import { EQ2SCENE } from './skymath.js';
import { HDR } from '../common/picture.js';

const PC = 1e-3; // scene units (kpc) per parsec
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createStarViews({ scene, sky, low = false, slots = 3 }) {
  const E = EQ2SCENE;
  const sphere = new THREE.SphereGeometry(1, low ? 48 : 96, low ? 24 : 48);
  const surface = () => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uOpacity: { value: 0 }, uCool: { value: 0 }, uHdr: HDR, uHot: { value: 0 } },
    defines: low ? { LOW: 1 } : {},
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform float uOpacity; uniform float uCool, uHdr, uHot; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      ${NOISE_GLSL}
      void main(){
        float t = uTime * 0.05;
        #ifdef LOW
        float n = fbm(vP * 3.0 + vec3(0.0, t, 0.0), 3), g = snoise(vP * 28.0 + vec3(t * 3.0, 0.0, t * 2.0));
        #else
        float n = fbm(vP * 3.0 + vec3(0.0, t, 0.0), 5), g = snoise(vP * 28.0 + vec3(t * 3.0, 0.0, t * 2.0)) * 0.7 + snoise(vP * 70.0 - vec3(0.0, t * 4.0, 0.0)) * 0.3;
        #endif
        // cool giants have few, huge convection cells: the pattern is coarser and darker in the dips
        float cells = mix(g, snoise(vP * 5.0 + vec3(t)), uCool);
        float v = 0.75 + 0.35 * n + (0.15 + 0.2 * uCool) * cells;
        float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
        vec3 c = uColor * v * (0.4 + 0.6 * pow(mu, 0.55));
        c = mix(c, uColor * 1.15 + 0.1, 0.4 * smoothstep(0.9, 1.3, v)); // the hottest spots are brighter
        gl_FragColor = vec4(c * (0.95 + uHdr * mix(0.3, 14.0, uHot)) * uOpacity, 1.0);      // far off it burns out, close up one looks through a filter
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.55)'); g.addColorStop(0.4, 'rgba(255,255,255,0.14)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.03)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const pool = Array.from({ length: slots }, () => {
    const ball = new THREE.Mesh(sphere, surface());
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    ball.frustumCulled = glow.frustumCulled = false; ball.visible = glow.visible = false;
    ball.renderOrder = 8; glow.renderOrder = 7;
    scene.add(ball, glow);
    return { ball, glow, star: null, hidden: false };
  });

  let list = [], tick = 0, time = 0;
  const world = new THREE.Vector3(), state = { shown: [] };
  return {
    state,
    update({ camera, sunWorld, fade, dt, focus }) {
      time += dt;
      // which stars are close: looked up a few times a second
      if (tick-- <= 0) { tick = 12; list = fade > 0.01 ? sky.nearStars(sky.state.camLocal, slots, focus) : []; }
      state.shown = [];
      const pxPerRad = innerHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
      pool.forEach((s, k) => {
        const st = list[k];
        if (s.star && s.star !== st && s.hidden) { sky.setStarMag(s.star, null); s.hidden = false; }
        s.star = st;
        if (!st) { s.ball.visible = s.glow.visible = false; return; }
        const l = st.local;
        world.set(
          sunWorld.x + PC * (E[0][0] * l[0] + E[0][1] * l[1] + E[0][2] * l[2]),
          sunWorld.y + PC * (E[1][0] * l[0] + E[1][1] * l[1] + E[1][2] * l[2]),
          sunWorld.z + PC * (E[2][0] * l[0] + E[2][1] * l[1] + E[2][2] * l[2]));
        const R = st.rPc * PC, d = Math.max(camera.position.distanceTo(world), R * 1.01);
        const px = Math.asin(Math.min(1, R / d)) * pxPerRad;          // radius on screen
        const f = fade * smooth(0.8, 3, px);
        s.ball.visible = s.glow.visible = f > 0.003;
        // the catalogue's point of light steps aside once the ball is big enough to take over
        const hide = f > 0.5;
        if (hide !== s.hidden) { sky.setStarMag(st, hide ? 99 : null); s.hidden = hide; }
        if (!s.ball.visible) return;
        const col = blackBodyRGB(st.T);
        const u = s.ball.material.uniforms;
        u.uColor.value.setRGB(col[0], col[1], col[2]); u.uTime.value = time; u.uOpacity.value = f; u.uCool.value = smooth(4500, 3300, st.T) * smooth(10, 100, st.rSun); u.uHot.value = 1 - smooth(60, 260, px);
        s.ball.position.copy(world); s.ball.scale.setScalar(R); s.ball.updateMatrixWorld();
        s.glow.position.copy(world); s.glow.scale.setScalar(R * (5 + 3 * smooth(6000, 20000, st.T)));
        s.glow.material.color.setRGB(col[0], col[1], col[2]); s.glow.material.opacity = (HDR.used ? 0.3 : 0.8) * f;
        s.glow.updateMatrixWorld();
        state.shown.push({ index: st.index, rSun: st.rSun, T: st.T, px });
      });
    },
  };
}
