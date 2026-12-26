// What stands on the parapet of the old bridge: a glass of Silvaner and the flat bottle it came from. Metres, y up,
// the foot of the glass at 0. The camera goes into the wine at DIVE.
import * as THREE from 'three';

const lathe = (points, n = 64) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n);
// inner wall of the bowl: radius at height y over its bottom
const BOWL = 0.075, DEEP = 0.092, bowl = (h) => { const k = Math.min(1, h / DEEP); return 0.0345 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, k * 1.9)) ** 2)) * (1 - 0.2 * Math.max(0, k - 0.45) ** 1.3 / 0.46); };
export const LEVEL = 0.058;                                  // a full glass, over the bottom of the bowl
export const DIVE = (fill = 1) => BOWL + LEVEL * fill - 0.0135;

function label() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 200;
  g.fillStyle = '#efe6cd'; g.fillRect(0, 0, 256, 200); g.strokeStyle = '#8a6a2a'; g.lineWidth = 5; g.strokeRect(9, 9, 238, 182);
  g.fillStyle = '#5b1420'; g.textAlign = 'center'; g.font = 'bold 34px Georgia, serif'; g.fillText('SILVANER', 128, 68);
  g.fillStyle = '#3a3020'; g.font = 'italic 21px Georgia, serif'; g.fillText('trocken', 128, 98); g.font = '17px Georgia, serif'; g.fillText('contains: everything', 128, 142); g.font = '13px Georgia, serif'; g.fillText('0.75 l · 13.8 billion years old', 128, 168);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createBar({ fill = 1 } = {}) {
  const group = new THREE.Group(), clear = { roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.3 };
  const top = LEVEL * fill, outer = [], N = 26;
  outer.push([0.0001, 0.0035], [0.022, 0.003], [0.0325, 0.0012], [0.033, 0.002], [0.022, 0.005], [0.006, 0.0085], [0.0036, 0.014], [0.0032, 0.045], [0.0036, 0.066], [0.007, BOWL - 0.004]);
  for (let i = 1; i <= N; i++) { const h = DEEP * i / N; outer.push([bowl(h) + 0.0011, BOWL + h - 0.0022 * (1 - i / N)]); }
  const inner = []; for (let i = N; i >= 0; i--) inner.push([Math.max(1e-5, bowl(DEEP * i / N)), BOWL + DEEP * i / N]);
  // from the side a wall of glass is dark or bright at its edge and nearly invisible in the middle
  const rim = (m, k) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float edge = 1.0 - abs(dot(normalize(vViewPosition), normal)); diffuseColor.a = clamp(diffuseColor.a + ${k.toFixed(2)} * edge * edge * edge + 0.7 * dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.33)), 0.0, 1.0);\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => `glass${k}`; return m; };
  const pane = rim(new THREE.MeshStandardMaterial({ ...clear, color: 0xe9f4ee, opacity: 0.05, side: THREE.DoubleSide }), 0.6);
  const shell = new THREE.Mesh(lathe([...outer, ...inner]), pane); shell.renderOrder = 6;
  const drop = [[1e-5, BOWL + 0.0004]]; for (let i = 1; i <= 20; i++) drop.push([bowl(top * i / 20) - 0.0002, BOWL + top * i / 20]);
  const gold = rim(new THREE.MeshStandardMaterial({ ...clear, color: 0xd8b52c, emissive: 0x6a5208, opacity: 0.55 }), 0.3), face = rim(new THREE.MeshStandardMaterial({ ...clear, color: 0xe2c440, emissive: 0x73590a, opacity: 0.72, side: THREE.DoubleSide }), 0.2);
  const wine = new THREE.Mesh(lathe(drop), gold), skin = new THREE.Mesh(new THREE.CircleGeometry(bowl(top) - 0.0002, 64).rotateX(-Math.PI / 2), face); wine.renderOrder = 4; skin.position.y = BOWL + top; skin.renderOrder = 5;
  // the Bocksbeutel: a flat, round bottle, so that it does not roll off a hill
  const green = new THREE.MeshStandardMaterial({ color: 0x16240c, roughness: 0.12, envMapIntensity: 1.2 }), foil = new THREE.MeshStandardMaterial({ color: 0x6d1522, roughness: 0.35, metalness: 0.5 }), bottle = new THREE.Group();
  const belly = new THREE.Mesh(lathe([[1e-4, 0], [0.05, 0], [0.058, 0.004], [0.075, 0.03], [0.082, 0.062], [0.076, 0.095], [0.056, 0.122], [0.032, 0.14], [0.0165, 0.155], [0.0145, 0.175]], 48), green); belly.scale.z = 0.52;
  const neck = new THREE.Mesh(lathe([[0.0165, 0.15], [0.0145, 0.17], [0.0142, 0.19]], 32), green), cap = new THREE.Mesh(lathe([[0.0148, 0.183], [0.015, 0.222], [0.0165, 0.223], [0.0165, 0.231], [1e-4, 0.232]], 32), foil);
  const paper = new THREE.CylinderGeometry(0.0826, 0.0826, 0.056, 24, 1, true, -0.55, 1.1); paper.scale(1, 1, 0.525); const tag = new THREE.Mesh(paper, new THREE.MeshStandardMaterial({ map: label(), roughness: 0.8 })); tag.position.y = 0.062;
  bottle.add(belly, neck, cap, tag); bottle.position.set(0.21, 0, -0.03); bottle.rotation.y = -0.25;
  for (const m of [belly, neck, cap]) m.castShadow = true; for (const m of [belly, neck, cap, tag]) m.receiveShadow = true;
  group.add(shell, wine, skin, bottle);
  group.traverse((o) => { o.frustumCulled = false; });
  return { group, dive: DIVE(fill) };
}
