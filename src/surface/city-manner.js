// How a city world builds: every world has a manner of its own. Gravity says how high (light worlds grow thin and tall,
// heavy ones stay low), heat makes the walls pale and the roofs domes, and the rest is taste, which follows from the
// planet's seed. All invented; the gravity is the planet's own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash, patchMaterial } from './noise.js';

const C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// walls: four paints beside the world's own colour; cast: what stone and brick take on; roofs: what covers them
const TASTES = [
  { name: 'copper', walls: [0xc9a27a, 0xd9cfbf, 0x31505a, 0x7a3b2c], cast: [1.06, 0.98, 0.9], roofs: [0x3f9a86, 0x58b39a, 0x2f7f78, 0xb0683a] },
  { name: 'porcelain', walls: [0xdfe4ea, 0xa9c4d8, 0x2f4a86, 0xd8c98a], cast: [0.94, 1.0, 1.1], roofs: [0x2450b8, 0x1f7fc4, 0x3ab0c8, 0xe0b84a] },
  { name: 'terracotta', walls: [0xe0a070, 0xe8d2a8, 0x8a4a3a, 0xc76a4a], cast: [1.12, 0.96, 0.84], roofs: [0xc2452d, 0xd9683a, 0xa8382e, 0xe09a3e] },
  { name: 'orchid', walls: [0xc9a8c8, 0xe6d8dc, 0x4a3468, 0xa85a8a], cast: [1.06, 0.95, 1.06], roofs: [0x8a3fb0, 0xc44a98, 0x5a48c0, 0xe07ab0] },
  { name: 'moss', walls: [0xb8c49a, 0xdcdcc4, 0x2f4a3a, 0x8a7a44], cast: [0.98, 1.04, 0.92], roofs: [0x4f9a3a, 0x7ab84a, 0x2f7a4a, 0xc8b040] },
];
const PALE = { name: 'chalk', walls: [0xf0e6d2, 0xf4efe4, 0xd8b48a, 0xe8c8a0], cast: [1.16, 1.1, 1.0], roofs: [0xe8b83a, 0x28a8b8, 0xf0e2c0, 0x2f78c0] };
export const ROOFS = ['tent', 'dome', 'spire', 'garden'];
const COVER = { tent: 'pitched roofs', dome: 'domes', spire: 'pointed roofs', garden: 'gardens on the roofs' };
// one line for the panel
export function mannerWords(m) {
  const high = m.tall > 1.08 ? 'slender towers, since everything is light here' : m.tall < 0.85 ? 'broad and low, since everything is heavy here' : 'towers of a sensible height';
  return `${m.taste[0].toUpperCase()}${m.taste.slice(1)} style: ${high}; ${COVER[m.roof]}`;
}

// 4461: with it the five temperate city worlds of the catalogue get the five tastes. spec: seed, g (m/s²), tempK. The planet's seed counts (species.seed), not that of the landing place: one world, one manner
export function mannerOf(spec) {
  const seed = spec.species?.seed ?? spec.seed ?? 1, dice = (k) => hash(seed % 9973, 17 * k, 4461), g = spec.g || 9.81, hot = (spec.tempK ?? 288) > 320;
  const tall = Math.max(0.62, Math.min(1.7, (9.81 / g) ** 1.3)), taste = hot ? PALE : TASTES[Math.floor(dice(1) * TASTES.length)];
  const roof = hot ? 'dome' : g < 9 ? 'spire' : ROOFS[[0, 1, 3][Math.floor(dice(2) * 3)]];
  return { taste: taste.name, tall, roof, walls: taste.walls.map(C), cast: taste.cast, roofs: taste.roofs.map(C) };
}

// what share of the houses wears such a roof, by what they are used for
const SHARE = { residential: 0.92, civic: 1, commercial: 0.62 };
// The roof of a building whose boxes are `parts`: takes off what stood on top, and returns { at: [x, z], y, w, d, h, k } or null
export function roofOn(b, parts, roof) {
  const k = hash(Math.round(b.lx * 7), Math.round(b.lz * 7), 977); if (b.wall || k > (SHARE[b.use] ?? 0)) return null;
  const top = parts.reduce((a, p) => (p[2] < b.h - 0.01 && p[3] >= (a?.[3] ?? 0) ? p : a), null), w = top[4], d = top[5], m = Math.min(w, d); if (m < 5) return null;
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i][2] >= top[3] - 0.01) parts.splice(i, 1);
  const round = roof === 'dome' || roof === 'spire', r = roof === 'dome' ? 0.94 * m : 0.8 * m;
  return { at: [top[0], top[1]], y: top[3], w: round ? r : w, d: round ? r : d, h: roof === 'tent' ? Math.min(0.42 * m, 9) : roof === 'dome' ? 0.62 * r : roof === 'spire' ? Math.min(1.5 * m, 46) * (0.7 + 0.6 * ((k * 91) % 1)) : 5, k: (k * 37) % 1 };
}

// one shape for all of them: 1 m wide, deep and high, standing on y = 0. Corner colour: r: how much of the roof's own
// colour, g: brightness of the rest, b: a line of light at night
function shape(roof, low) {
  const P = [], add = (g, own, grey, glow = 0) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, c = new Float32Array(3 * n); for (let i = 0; i < n; i++) c.set([own, grey, glow], 3 * i); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.deleteAttribute('uv'); P.push(q); };
  const lathe = (pts, seg, flat = false) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); if (!flat) return g; const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }, box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  if (roof === 'tent') {      // a hipped roof with eaves, and a lantern on the ridge
    const r = Math.SQRT1_2, e = 1.1, f = lathe([[e * r, -0.06], [e * r, 0], [0.62 * r, 0.52], [0.2 * r, 0.8], [0.0001, 0.8]], 4, true).rotateY(Math.PI / 4); add(f, 1, 0); add(box(0, 0.78, 0, 0.13, 0.2, 0.13), 0, 0.8, 1); add(lathe([[0.15, 0.97], [0.0001, 1.22]], 4, true).rotateY(Math.PI / 4), 1, 0);
  } else if (roof === 'dome') {
    const seg = low ? 12 : 24, n = low ? 5 : 9; add(lathe([[0.5, -0.05], [0.5, 0.16], [0.46, 0.18]], seg), 0, 0.75); add(lathe([[0.505, 0.07], [0.505, 0.11]], seg), 0, 0.9, 1);
    add(lathe(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI / 2; return [0.46 * Math.cos(a) + 0.0001, 0.18 + 0.7 * Math.sin(a)]; }), seg), 1, 0); add(lathe([[0.05, 0.86], [0.05, 0.96], [0.0001, 1.15]], 8), 0, 0.9, 1);
  } else if (roof === 'spire') {
    const seg = low ? 6 : 8; add(lathe([[0.52, -0.01], [0.52, 0.03], [0.34, 0.2], [0.2, 0.45], [0.09, 0.75], [0.0001, 1]], seg, true), 1, 0); for (const [r, y] of [[0.36, 0.19], [0.22, 0.43], [0.11, 0.72]]) add(lathe([[r, y - 0.006], [r + 0.02, y], [r, y + 0.006]], seg), 0, 0.9, 1);
  } else {      // a garden: a wall round it, beds, bushes, and a pavilion
    for (const [x, z, w, d] of [[0, 0.48, 1, 0.04], [0, -0.48, 1, 0.04], [0.48, 0, 0.04, 1], [-0.48, 0, 0.04, 1]]) { add(box(x, -0.02, z, w, 0.22, d), 0, 0.7); add(box(x, 0.2, z, w, 0.015, d), 0, 0.9, 1); } add(box(0, 0, 0, 0.92, 0.06, 0.92), 2, 0);
    for (const [x, z, s] of [[-0.3, -0.28, 0.5], [-0.33, 0.1, 0.38], [0.1, -0.33, 0.42], [0.32, -0.2, 0.34], [-0.15, 0.33, 0.46]]) add(new THREE.IcosahedronGeometry(1, low ? 0 : 1).scale(0.28 * s, 0.9 * s, 0.28 * s).translate(x, 0.06 + 0.7 * s, z), 2, 0);
    add(box(0.22, 0, 0.2, 0.3, 0.5, 0.3), 0, 0.85, 0.35); add(lathe([[0.27, 0.48], [0.0001, 0.95]], 4, true).rotateY(Math.PI / 4).translate(0.22, 0, 0.2), 1, 0);
  }
  const g = mergeGeometries(P); for (const q of P) q.dispose(); return g;
}

// day: a uniform, 1 by day. put() from 0 on, then done()
export function createRoofs({ manner, low, shadows, day, max = low ? 900 : 3600 }) {
  const mat = new THREE.MeshLambertMaterial(), g = shape(manner.roof, low), at = new THREE.InstancedBufferAttribute(new Float32Array(3 * max), 3); g.setAttribute('iRoof', at);
  patchMaterial(mat, `city-roof-${low}`, { uniforms: { uDay: day }, vertexPars: 'attribute vec3 iRoof, color; flat varying vec3 vRoof; varying vec3 vKind;', vertexBegin: 'vRoof = iRoof; vKind = color;', fragPars: 'flat varying vec3 vRoof; varying vec3 vKind; uniform float uDay;',
    fragColor: 'diffuseColor.rgb = vKind.x > 1.5 ? vec3(0.09, 0.24, 0.05) * (0.7 + vRoof.g) : mix(vec3(vKind.y) * vec3(0.85, 0.82, 0.76), vRoof, vKind.x);', fragEmissive: 'totalEmissiveRadiance += mix(vRoof, vec3(1.0, 0.8, 0.5), 0.45) * vKind.z * (1.0 - uDay) * 1.3;' });
  const mesh = new THREE.InstancedMesh(g, mat, max); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = shadows; let n = 0;
  return {
    mesh, begin() { n = 0; },
    // returns its number, or -1
    put(m4, k) { if (n >= max) return -1; mesh.setMatrixAt(n, m4); at.array.set(manner.roofs[Math.floor(k * manner.roofs.length)], 3 * n); return n++; },
    done() { mesh.count = n; mesh.instanceMatrix.needsUpdate = at.needsUpdate = true; },
    dispose() { g.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
