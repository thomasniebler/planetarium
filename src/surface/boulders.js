// Boulders wherever one goes: dealt out in squares all over the planet (createCells in travel.js), so they lie where they
// lie. The small ones are drawn near by only, the large ones from further off.
import * as THREE from 'three';
import { smooth } from './noise.js';
import { createCells } from './travel.js';

// how many in a square of 80 m, up to 3
const DENS = { rock: 0.45, desert: 0.42, ice: 0.2, lava: 0.38, terran: 0.035, ocean: 0.03, city: 0 };
const CAP = 90;

// geos, mat: the shapes and the material; share(x, z): 0..1, how much of the ground there is of this kind;
// clear(x, z): false where none may lie; shade(x, z): share of the sun not blocked by the terrain
export function createBoulders({ geos, mat, hf, kind, low, share = () => 1, clear = () => true, shade = () => 1 }) {
  const near = low ? 260 : 420, big = low ? 500 : 900, squares = createCells(hf, 80), gone = new Set(), dens = DENS[kind] ?? 0.4;
  const meshes = geos.map((g) => {
    const m = new THREE.InstancedMesh(g, mat, CAP); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = !low;
    m.setColorAt(0, new THREE.Color(1, 1, 1)); return m;
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  let bx = 1e9, bz = 1e9;
  const self = {
    list: [], meshes, version: 0,
    update(x, z) {
      if (Math.hypot(x - bx, z - bz) < 40) return false;
      bx = x; bz = z; this.list = []; this.version++; for (const m of meshes) m.count = 0;
      for (const c of squares.near(x, z, big + 60)) for (let k = 0; k < 3; k++) {
        const h = (a) => squares.dice(c, 20 * k + a), id = `${c.id}/${k}`;
        if (h(3) > dens || gone.has(id)) continue;
        const at = squares.spot(c, h(1), h(2)); if (!at) continue;
        const [px, pz] = at, d = Math.hypot(px - x, pz - z), s0 = 0.25 + 3.2 * h(4) ** 5 + (h(5) > 0.96 ? 3 : 0), far = s0 > 1.6 ? big : near, s = s0 * smooth(far, far * 0.82, d);
        if (s < 0.05 || !clear(px, pz) || h(0) > share(px, pz)) continue;
        const y0 = hf.H(px, pz); if (y0 < hf.waterAt(px, pz) + 0.3) continue;
        const mesh = meshes[Math.floor(h(6) * meshes.length)], i = mesh.count; if (i >= CAP) continue; mesh.count++;
        const y = y0 - s * 0.25, l = (0.75 + 0.35 * h(12)) * (0.45 + 0.55 * shade(px, pz));
        mesh.setMatrixAt(i, m4.compose(p.set(px, y, pz), q.setFromEuler(E.set(h(7) * 0.5, h(8) * 6.28, h(9) * 0.5)), sc.set(s * (0.8 + 0.4 * h(10)), s, s * (0.8 + 0.4 * h(11)))));
        mesh.setColorAt(i, col.setRGB(l, l, l));
        this.list.push({ x: px, y, z: pz, s, alive: true, i, mesh, id });
      }
      for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
      return true;
    },
    // blown up or run over: it stays gone
    kill(r) { r.alive = false; gone.add(r.id); r.mesh.setMatrixAt(r.i, m4.makeScale(0, 0, 0)); r.mesh.instanceMatrix.needsUpdate = true; },
    // the frame has changed: all of them again
    again() { const x = bx, z = bz; bx = 1e9; if (x < 1e8) this.update(x, z); },
    carry(m) { if (bx > 1e8) return; const x = bx, z = bz; bx = m[0][0] * x + m[0][2] * z + m[0][3]; bz = m[2][0] * x + m[2][2] * z + m[2][3]; this.again(); },
    dispose() { for (const m of meshes) { m.removeFromParent(); m.dispose(); } },
  };
  return self;
}
