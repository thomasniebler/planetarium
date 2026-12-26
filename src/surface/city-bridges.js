// Bridges between the boroughs of a city world: cable-stayed, over the canal, from rim to rim. What one can walk and
// drive on besides the ground: deck(x, z, y) is the height of the bridge or platform under someone at height y.
import * as THREE from 'three';
import { patchMaterial, GLSL_NOISE } from './noise.js';
import { DECK, WALL } from './boroughs.js';

const THICK = 2.6, TOWER = 74, STAYS = 9;
// Over the rows of houses on either side the road is level; it climbs or falls only over the water. s: metres from the start
const LEVEL = WALL + 17;
export const rise = (b, s) => b.ya + (b.yb - b.ya) * Math.min(1, Math.max(0, (s - LEVEL) / (b.len - 2 * LEVEL)));

export function createBridges({ map, hf, low, shadows, day }) {
  const cap = low ? 1600 : 5200, group = new THREE.Group(), cube = new THREE.BoxGeometry(1, 1, 1);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9ba1a6, metalness: 0.35, roughness: 0.5 }), parts = new THREE.InstancedMesh(cube, steel, cap);
  const top = new THREE.PlaneGeometry(1, 1); top.rotateX(-Math.PI / 2);
  const road = new THREE.MeshLambertMaterial({ color: 0xffffff }); patchMaterial(road, 'city-bridge', {
    uniforms: { uDay: day }, vertexPars: 'varying vec2 vRoad;', vertexMain: 'vRoad = vec2(position.x * length(instanceMatrix[0].xyz), position.z * length(instanceMatrix[2].xyz));',
    fragPars: `${GLSL_NOISE} uniform float uDay; varying vec2 vRoad;`, fragColor: ROAD_GLSL('vRoad', 'glowR', 'diffuseColor.rgb'), fragEmissive: 'totalEmissiveRadiance += glowR;' });
  const roads = new THREE.InstancedMesh(top, road, 192);
  for (const m of [parts, roads]) { m.count = 0; m.frustumCulled = false; m.receiveShadow = shadows; m.castShadow = shadows && m === parts; group.add(m); }
  const m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const beam = (k, a, b, w, h) => {      // a box from a to b, w wide and h high
    Z.subVectors(b, a); const l = Z.length(); Z.divideScalar(l); X.crossVectors(Math.abs(Z.y) > 0.999 ? new THREE.Vector3(1, 0, 0) : UP, Z).normalize(); Y.crossVectors(Z, X);
    m4.makeBasis(X.clone().multiplyScalar(w), Y.clone().multiplyScalar(h), Z.clone().multiplyScalar(l)).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); parts.setMatrixAt(k, m4);
  };
  const self = {
    group, list: [],
    update(boroughs) {
      let k = 0, n = 0; const done = new Set(); self.list = [];
      for (const A of boroughs) for (const l of map.boroughs.links(A)) {
        const B = l.b, id = A.id < B.id ? `${A.id}-${B.id}` : `${B.id}-${A.id}`; if (done.has(id) || n + 3 > 192 || k + 110 > cap) continue; done.add(id);
        const reach = l.half + WALL + 12, p = map.put(A, l.dir[0] * (l.len / 2 - reach), l.dir[1] * (l.len / 2 - reach)), q = map.put(A, l.dir[0] * (l.len / 2 + reach), l.dir[1] * (l.len / 2 + reach));
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / len, dz = (q[1] - p[1]) / len, sag = hf.frame.sag, ya = A.level + sag(...p) + 0.1, yb = B.level + sag(...q) + 0.1;
        const at = (s, side, up) => new THREE.Vector3(p[0] + dx * s - dz * side, rise({ ya, yb, len }, s) + up, p[1] + dz * s + dx * side);
        // deck, girders, parapets
        for (const [f, t] of [[0, LEVEL], [LEVEL, len - LEVEL], [len - LEVEL, len]]) {
          beam(k++, at(f, 0, -THICK / 2 - 0.02), at(t, 0, -THICK / 2 - 0.02), 2 * DECK, THICK); for (const e of [-1, 1]) beam(k++, at(f, e * (DECK - 0.15), 0.55), at(t, e * (DECK - 0.15), 0.55), 0.3, 1.1);
          const a = at(f, 0, 0), b = at(t, 0, 0); Z.subVectors(b, a); const l3 = Z.length(); Z.divideScalar(l3); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X);
          roads.setMatrixAt(n++, m4.makeBasis(X.clone().multiplyScalar(2 * DECK - 0.6), Y.clone(), Z.clone().multiplyScalar(l3)).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
        }
        for (const e of [-1, 1]) beam(k++, at(LEVEL, e * 6, -THICK - 1), at(len - LEVEL, e * 6, -THICK - 1), 0.9, 2.4);
        // two towers in the water, and stays fanning out from them
        for (const s of [0.27 * len, 0.73 * len]) {
          for (const e of [-1, 1]) { const foot = at(s, e * (DECK + 3.4), 0), head = at(s, e * 3.2, TOWER); foot.y = sag(foot.x, foot.z) - 13; const hip = at(s, e * (DECK + 2.2), 0); beam(k++, foot, hip, 3.4, 4.6); beam(k++, hip, head, 2.6, 3.8);
            for (let c = 1; c <= STAYS; c++) for (const f of [-1, 1]) { const u = f * c * 0.255 * len / STAYS; beam(k++, at(s, e * 3.4, TOWER - 1.5 - (STAYS - c) * 2.6), at(s + u, e * (DECK - 0.4), 0.9), 0.2, 0.2); } }
          beam(k++, at(s, -3.4, TOWER - 2), at(s, 3.4, TOWER - 2), 3, 5); beam(k++, at(s, -DECK - 2.6, -THICK - 1.3), at(s, DECK + 2.6, -THICK - 1.3), 3.4, 2.6);
        }
        self.list.push({ A, B, x: p[0], z: p[1], dx, dz, len, ya, yb });
      }
      parts.count = k; roads.count = n; parts.instanceMatrix.needsUpdate = roads.instanceMatrix.needsUpdate = true;
    },
    deck(x, z, y) {
      for (const b of self.list) {
        const px = x - b.x, pz = z - b.z, s = px * b.dx + pz * b.dz; if (s < 0 || s > b.len || Math.abs(pz * b.dx - px * b.dz) > DECK) continue;
        const h = rise(b, s); if (y > h - THICK) return h;
      }
      return -1e9;
    },
    // the parapet: keeps p { x, z, y } on the bridge
    keep(p, r = 0.6) {
      for (const b of self.list) {
        const px = p.x - b.x, pz = p.z - b.z, s = px * b.dx + pz * b.dz, side = pz * b.dx - px * b.dz, h = rise(b, s), lim = DECK - r;
        if (s < 0 || s > b.len || Math.abs(side) > DECK + 0.5 || Math.abs(side) <= lim || p.y < h - 1 || p.y > h + 1.1) continue;
        const d = Math.sign(side) * lim - side; p.x -= b.dz * d; p.z += b.dx * d; return true;
      }
      return false;
    },
    dispose() { for (const o of [parts, roads, cube, top, steel, road]) o.dispose(); },
  };
  return self;
}
// a boulevard's paving, as on the ground (terrain.js). p: metres across and along
export function ROAD_GLSL(p, glow, col) {
  return `vec3 ${glow} = vec3(0.0); { float a = abs(${p}.x), l = ${p}.y, w = fwidth(${p}.x) + 0.02, far = smoothstep(0.4, 1.6, fwidth(l) + fwidth(${p}.x));
    vec3 c = vec3(0.085, 0.09, 0.1) * (0.85 + 0.3 * svn(${p} * 0.7));
    c = mix(c, vec3(0.8), (1.0 - smoothstep(0.07, 0.07 + w, abs(a - 5.2))) * step(0.5, fract(l / 9.0)) * 0.7 * (1.0 - far));
    c = mix(c, vec3(0.42, 0.42, 0.43) * (1.0 - 0.25 * smoothstep(0.46, 0.5, max(abs(fract(a) - 0.5), abs(fract(l) - 0.5))) * (1.0 - far)), smoothstep(8.6, 8.6 + w, a));
    c = mix(c, vec3(0.66), (1.0 - smoothstep(0.14, 0.14 + w, abs(a - 8.6))));
    c = mix(vec3(0.07, 0.12, 0.045) * (0.7 + 0.6 * svn(${p} * 1.7)), c, smoothstep(1.7, 1.7 + w, a));
    ${col} = c;
    ${glow} = vec3(1.0, 0.78, 0.45) * (0.02 + 0.5 * (1.0 - uDay)) * (1.0 - smoothstep(0.05, 0.05 + w, abs(a - 8.2))) + c * vec3(1.0, 0.75, 0.45) * (1.0 - uDay) * 1.3 * exp(-pow(abs(fract(l / 26.0) - 0.5), 2.0) * 40.0) * smoothstep(1.5, 9.0, a); }`;
}
