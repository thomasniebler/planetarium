// The roads of a real place (data.js: where they run is measured, what they look like is made up): asphalt laid over the
// ground, which localground.js has levelled for it. Only for close by: from afar the satellite's picture shows them.
import * as THREE from 'three';
import { GLSL_NOISE, patchMaterial } from '../surface/noise.js';
import { CLOUD_GLSL } from '../surface/clouds.js';
import { ROAD } from './data.js';

// at: from placeAt; H: height of the ground
export function createRoads({ at, H, low, cloudU = {}, reach = 6000 }) {
  const pos = [], uv = [], idx = [], ox = at.ox, oz = at.oz;
  for (const line of at.place.roads) {
    let last = -1, run = 0;
    line.forEach((p, i) => {
      const x = p.x - ox, z = p.z - oz; if (i) run += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
      if (Math.hypot(x, z) > reach) { last = -1; return; }
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, v = pos.length / 3;
      for (const s of [-1, 0, 1]) { const X = x + s * nx * ROAD.half, Z = z + s * nz * ROAD.half; pos.push(X, H(X, Z) + 0.03, Z); uv.push(s * ROAD.half, run); }
      if (last >= 0) for (const k of [0, 1]) idx.push(last + k, last + k + 1, v + k, v + k, last + k + 1, v + k + 1);
      last = v;
    });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  patchMaterial(mat, `road${low ? '-low' : ''}`, {
    uniforms: low ? {} : { ...cloudU },
    vertexPars: 'varying vec2 vR; varying vec3 vWP;',
    // the ground is drawn in ever larger triangles with the distance: the road rises by as much as they may cut through it
    vertexBegin: 'transformed.y += 0.004 * max(0.0, distance((modelMatrix * vec4(position, 1.0)).xyz, cameraPosition) - 12.0);',
    vertexMain: 'vR = uv; vWP = sWorld.xyz;',
    fragPars: `${GLSL_NOISE}${low ? '' : CLOUD_GLSL} varying vec2 vR; varying vec3 vWP;`,
    fragColor: `float far = distance(vWP, cameraPosition); if (far > 2600.0) discard;
      float e = abs(vR.x), worn = svn(vWP.xz * 0.35), fine = svn(vWP.xz * 14.0) * (1.0 - smoothstep(8.0, 40.0, far));
      if (e > ${ROAD.half.toFixed(1)} - 0.12 - 0.22 * svn(vWP.xz * 1.7)) discard;
      vec3 c = vec3(0.085, 0.086, 0.09) * (0.8 + 0.35 * worn + 0.3 * fine);
      c *= 1.0 - 0.18 * smoothstep(0.55, 0.0, abs(e - 1.5));                                   // the tracks of the wheels
      float line = smoothstep(0.075, 0.05, abs(e - 2.95)) * (0.55 + 0.45 * worn);
      diffuseColor.rgb = mix(c, vec3(0.55), line);`,
    ...(!low && { sunVis: 'cloudSun(vWP)' }),
  });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = !low;
  const group = new THREE.Group(); group.add(mesh); return group;
}
