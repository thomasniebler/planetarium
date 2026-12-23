// Scans of walls and roofs (tools/surface/build-walls.py): one array texture per set, a layer for each material, so that every
// building of a mesh can pick its own. Until they are there: one plain colour, no relief.
import * as THREE from 'three';

// what the layers are, and how many metres one repeat covers
export const LAYERS = {
  city: { names: ['brick', 'clinker', 'sandstone', 'concrete', 'plaster', 'granite'], size: [1.4, 2, 3, 2.7, 2, 1.8] },
  town: { names: ['plaster', 'sandstone', 'brick', 'clay', 'slate', 'concrete'], size: [2, 3, 1.4, 2.6, 3, 2.7] },
};
export const MEAN = 0.36;      // the mean brightness of every layer, linear

const cache = new WeakMap();
// uniforms { tWall, tWallN } of a set. renderer: null gives the plain ones only
export function wallTextures(renderer, name) {
  let sets = renderer && cache.get(renderer); if (renderer && !sets) cache.set(renderer, sets = {}); if (sets?.[name]) return sets[name];
  const n = LAYERS[name].names.length, plain = (rgba) => { const t = new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: n }, () => rgba).flat()), 1, 1, n); t.needsUpdate = true; return t; };
  const mean = Math.round(255 * MEAN), u = { tWall: { value: plain([mean, mean, mean, 255]) }, tWallN: { value: plain([128, 128, 128, 128]) } };
  if (!renderer) return u;
  sets[name] = u;
  const get = async (key, tail) => {
    const { loadKtx } = await import('./ktx.js'), t = await loadKtx(renderer, `${import.meta.env.BASE_URL}surface/walls/${name}${tail}.ktx2`);
    Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), needsUpdate: true });
    u[key].value.dispose(); u[key].value = t;
  };
  for (const [key, tail] of [['tWall', ''], ['tWallN', '-n']]) get(key, tail).catch((e) => console.warn('Walls without their scans:', e));
  return u;
}

// wallAt: colour of a layer at p (metres, y up). wallSlope: slope of its surface to the right and upwards.
export const wallGlsl = (name) => /* glsl */`
  precision highp sampler2DArray; uniform sampler2DArray tWall, tWallN;
  float wallSize(float k) { return ${LAYERS[name].size.map((s, i, a) => (i < a.length - 1 ? `k < ${i}.5 ? ${s.toFixed(1)} : ` : s.toFixed(1))).join('')}; }
  vec3 wallAt(vec2 p, float k) { return texture(tWall, vec3(p.x, -p.y, 0.0) / vec3(vec2(wallSize(k)), 1.0) + vec3(0.0, 0.0, k)).rgb; }
  vec2 wallSlope(vec2 p, float k) { return (texture(tWallN, vec3(p.x, -p.y, 0.0) / vec3(vec2(wallSize(k)), 1.0) + vec3(0.0, 0.0, k)).ga - 0.5) * 2.0; }
  // 1 between lo and hi, with an edge as wide as a pixel (w)
  float wallBox(vec2 p, vec2 lo, vec2 hi, vec2 w) { vec2 a = clamp((p - lo) / w + 0.5, 0.0, 1.0) * clamp((hi - p) / w + 0.5, 0.0, 1.0); return a.x * a.y; }`;
