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

// a round body pressed flat below, and round again at the neck
function flat(g) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const k = 0.52 + 0.48 * THREE.MathUtils.smoothstep(p.getY(i), 0.105, 0.172); p.setZ(i, p.getZ(i) * k); n.setZ(i, n.getZ(i) / k); }
  g.normalizeNormals(); return g;
}
// the dark place where something stands: no shadow map is fine enough for it
function shade(a, b, dark) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, k] of [[0, 1], [0.5, 0.95], [0.66, 0.5], [0.82, 0.15], [1, 0]]) r.addColorStop(at, `rgba(0,0,0,${k})`); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * a, 2 * b).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), opacity: dark, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = 0.0008; m.renderOrder = 1; return m;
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
  const green = new THREE.MeshStandardMaterial({ color: 0x16240c, emissive: 0x0b1a06, roughness: 0.12, envMapIntensity: 1.2 }), foil = new THREE.MeshStandardMaterial({ color: 0x6d1522, roughness: 0.35, metalness: 0.5 }), bottle = new THREE.Group();
  const side = new THREE.SplineCurve([[0.05, 0], [0.0625, 0.0045], [0.0755, 0.026], [0.082, 0.06], [0.0775, 0.093], [0.06, 0.122], [0.036, 0.143], [0.0195, 0.158], [0.0148, 0.175], [0.0142, 0.192]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(64);
  const belly = new THREE.Mesh(flat(new THREE.LatheGeometry([new THREE.Vector2(1e-4, 0.003), new THREE.Vector2(0.044, 0.002), ...side], 96, Math.PI)), green);
  const cap = new THREE.Mesh(lathe([[0.0148, 0.183], [0.015, 0.222], [0.0165, 0.223], [0.0168, 0.2245], [0.0168, 0.2295], [0.0162, 0.231], [1e-4, 0.232]], 48), foil);
  // the label lies on the glass, so it has the same shape
  const paper = flat(new THREE.LatheGeometry(side.filter((v) => v.y > 0.033 && v.y < 0.0905).map((v) => new THREE.Vector2(v.x + 0.0004, v.y)), 32, -0.56, 1.12)), tag = new THREE.Mesh(paper, new THREE.MeshStandardMaterial({ map: label(), color: 0xc4c0b8, roughness: 0.8 }));
  bottle.add(belly, cap, tag, shade(0.115, 0.066, 0.8)); bottle.position.set(0.21, 0, -0.03); bottle.rotation.y = -0.25;
  for (const m of [belly, cap]) m.castShadow = true; for (const m of [belly, cap, tag]) m.receiveShadow = true;
  group.add(shell, wine, skin, bottle, shade(0.044, 0.044, 0.5));
  group.traverse((o) => { o.frustumCulled = false; });
  return { group, dive: DIVE(fill) };
}
