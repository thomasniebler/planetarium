// The light of street lamps: the nearest ones light everything around them (ground, walls, trees, people) in the shader
// of every surface that goes through patchMaterial. Further off only the light patch on the ground is drawn (vehicles.js).
// Positions are kept in the camera's space, so a surface needs nothing but its own place and normal there.
import * as THREE from 'three';

const MOST = 12, REACH = 26;       // lamps at once; metres one of them reaches
export const lampUniforms = { uLamps: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uLampN: { value: 0 } };

export const LAMP_PARS = /* glsl */`
uniform vec4 uLamps[${MOST}]; uniform int uLampN;
vec3 lampLight(vec3 p, vec3 n) {
  float sum = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= uLampN) break;
    vec3 l = uLamps[i].xyz - p; float d2 = dot(l, l); if (d2 > ${(REACH * REACH).toFixed(1)}) continue;
    float edge = 1.0 - d2 / ${(REACH * REACH).toFixed(1)};
    sum += uLamps[i].w * edge * edge * max(dot(n, l) * inversesqrt(d2) * 0.9 + 0.1, 0.0) / (d2 + 1.0);     // the lantern is no point: a little comes round the edge
  }
  return sum * vec3(1.0, 0.7, 0.4);
}`;
export const LAMP_ADD = 'if (uLampN > 0) reflectedLight.directDiffuse += diffuseColor.rgb * lampLight(-vViewPosition, normal);';

// The nearest lamps of a list [{ x, y, z }] and how much of its light each gives: those at the edge of the choice fade
// out, so that nothing jumps when another one takes the place. Returns [{ lamp, k }]
export function nearestLamps(lamps, eye, most) {
  if (most < 1) return [];
  const all = []; for (const lamp of lamps) { const d = Math.hypot(lamp.x - eye.x, lamp.z - eye.z); if (d < 160) all.push({ lamp, d }); }
  all.sort((a, b) => a.d - b.d);
  const end = Math.min(160, all[most]?.d ?? 160);
  return all.slice(0, most).map(({ lamp, d }) => ({ lamp, k: Math.min(1, Math.max(0, (end - d) / (0.3 * end))) }));
}

const p = new THREE.Vector3();
// what comes from them where the camera is, for things drawn over the picture (the tool in one's hand)
export const lampHere = { v: 0 };
// chosen: from nearestLamps, places in the space of `space` (an Object3D); power: 0 by day
export function lightLamps(chosen, space, camera, power) {
  const n = power > 0 ? Math.min(MOST, chosen.length) : 0; lampUniforms.uLampN.value = n; lampHere.v = 0;
  for (let i = 0; i < n; i++) { const { lamp, k } = chosen[i]; p.set(lamp.x, lamp.y, lamp.z).applyMatrix4(space.matrixWorld).applyMatrix4(camera.matrixWorldInverse); lampUniforms.uLamps.value[i].set(p.x, p.y, p.z, power * k); const d2 = p.lengthSq(), e = Math.max(0, 1 - d2 / (REACH * REACH)); lampHere.v += 0.5 * power * k * e * e / (d2 + 1); }
}
