// The visitor's own right hand round the grip of the cutting laser, in the glove and sleeve of the suit: skins from glove-skin.js,
// cloth, rubber and metal from here. In the pistol's space: metres, -z ahead, y up.
import * as THREE from 'three';
import { DIR, place } from './glove-skin.js';
import { LEAN } from '../common/gfx.js';
import { GLSL_NOISE, patchMaterial } from './noise.js';

// weave: the cloth's grain, as relief and as a little unevenness of colour; rubber: fingertips and palm are coated
function cloth(key, color, rubber) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0 });
  patchMaterial(mat, `glove-${key}`, { lamps: false,
    vertexPars: 'attribute vec2 aInfo; varying vec2 vInfo; varying vec3 vG, vGN;', vertexBegin: 'vInfo = aInfo; vG = position; vGN = normal;',
    fragPars: `${GLSL_NOISE} varying vec2 vInfo; varying vec3 vG, vGN; float gripT;
      float weave(vec3 p, vec3 w, float s) { return svn(p.yz * s) * w.x + svn(p.xz * s) * w.y + svn(p.xy * s) * w.z; }`,
    fragColor: `vec3 wT = pow(abs(normalize(vGN)), vec3(4.0)); wT /= wT.x + wT.y + wT.z; gripT = ${rubber ? 'smoothstep(0.35, 0.6, vInfo.y)' : '0.0'};
      float grain = weave(vG, wT, 900.0), worn = weave(vG, wT, 70.0);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.2 * grain) * mix(vec3(0.88, 0.85, 0.81), vec3(1.0), smoothstep(0.15, 0.75, worn)), vec3(0.03, 0.032, 0.035) * (0.8 + 0.5 * grain), gripT) * mix(0.42, 1.0, vInfo.x);`,
    fragNormal: 'normal = sbump(-vViewPosition, normal, (weave(vG, wT, 900.0) * 0.00014 + weave(vG, wT, 260.0) * 0.00022) * (1.0 - 0.6 * gripT) * 0.36);',
  });
  return mat;
}
// low: a coarser skin. The rings are there at once, the skins a moment later: they take 0.2 to 0.4 s, in a worker
export function createGlove(low) {
  const g = new THREE.Group(), looks = { hand: cloth('hand', 0x73767a, true), sleeve: cloth('sleeve', 0x98968f, false) };
  const dress = (skins) => {
    for (const k in looks) {
      const s = skins[k], geo = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', s.position, 3], ['normal', s.normal, 3], ['aInfo', s.info, 2]]) geo.setAttribute(name, new THREE.BufferAttribute(a, n));
      geo.setIndex(new THREE.BufferAttribute(s.index, 1)); g.add(new THREE.Mesh(geo, looks[k]));
    }
  };
  if (typeof Worker !== 'undefined') {
    const w = new Worker(new URL('./glove-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { dress(e.data); w.terminate(); }; w.onerror = (e) => { console.warn('No hand for the laser:', e.message); w.terminate(); }; w.postMessage({ low: low || LEAN });
  }
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...DIR)), metal = new THREE.MeshStandardMaterial({ color: 0x8b8f93, roughness: 0.35, metalness: 0.9 }), band = new THREE.MeshStandardMaterial({ color: 0xb4551c, roughness: 0.6 });
  const ring = (t, profile, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), low ? 24 : 56), mat); m.position.set(...place(t)); m.quaternion.copy(turn); g.add(m); };
  ring(0, [[0.03, -0.009], [0.0365, -0.0085], [0.0385, -0.0065], [0.0385, -0.0015], [0.0365, -0.0005], [0.0365, 0.0015], [0.0395, 0.0025], [0.0395, 0.0095], [0.0375, 0.012], [0.03, 0.0125]], metal);
  ring(0.021, [[0.034, -0.009], [0.0405, -0.0085], [0.0415, -0.006], [0.0415, 0.006], [0.0405, 0.0085], [0.034, 0.009]], band);
  return g;
}
