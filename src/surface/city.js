// A city that covers its planet: boroughs (boroughs.js) of 52 m blocks, with connected streets, parks and distinct building uses.
// Which tower stands where goes by the borough and the block's number in it, counted from its plaza, so everybody finds
// the same city. Near by every building is there in full, further away as one box, and on the horizon the landmarks.
import * as THREE from 'three';
import { rng, hash, smooth } from './noise.js';
import { createCityMap } from './city-map.js';
import { createBridges } from './city-bridges.js';
import { createLandmarks, landmarkOf, LIFT } from './city-landmarks.js';
import { DECK, QUAY, WALL, SIZE, KERB } from './boroughs.js';
import { placeUnder } from './travel.js';
import { towerMaterial } from './props.js';
import { createParkBatch } from './city-parks.js';
import { mannerOf, createRoofs, roofOn } from './city-manner.js';
import { portOf, awayFrom, intoPort, outOfPort, floorOf, ceilingOf, stepIn, FLOOR, HALF, DEEP, UP, TOP } from './port-plan.js';

export const BLOCK = 52;
const GIANT = 5;                                    // one giant at most in 5 x 5 blocks
const NAMES = ['Azure', 'Gilded', 'Seventh', 'Humming', 'Patient', 'Lantern', 'Orbital'];

const DISTRICTS = ['commercial', 'residential', 'industrial', 'civic', 'garden'];
const TYPES = { commercial: 'Spire', residential: 'Residence', industrial: 'Works', civic: 'Pavilion', garden: 'Conservatory' };

// Five-block neighbourhoods. Around a borough's plaza the four quarters
// deliberately differ; further out the seeded distribution repeats on return.
export function districtAt(i, j, seed) {
  const gx=Math.floor(i/GIANT), gz=Math.floor(j/GIANT);
  if(gx>=-1&&gx<=0&&gz>=-1&&gz<=0){
    const quarter=(gx+1)*2+gz+1, offset=Math.floor(hash(0,0,seed+231)*4);
    return ['commercial','civic','residential','garden'][(quarter+offset)%4];
  }
  const r=hash(gx,gz,seed+329);
  return DISTRICTS[r<0.42?0:r<0.72?1:r<0.86?2:r<0.94?3:4];
}

function giantAt(i, j, seed, dens){
  const gi=Math.floor(i/GIANT), gj=Math.floor(j/GIANT), g=k=>hash(gi,gj,seed+501+7*k);
  const oi=gi*GIANT+1+Math.floor(g(1)*3), oj=gj*GIANT+1+Math.floor(g(2)*3);
  if(districtAt(i,j,seed)!=='commercial'||g(0)>=0.3+0.35*dens||Math.hypot(oi+1,oj+1)*BLOCK<=420||i<oi||i>oi+1||j<oj||j>oj+1)return null;
  return {oi,oj,g};
}

export function landUse(i,j,seed,dens=0.8){
  if(Math.hypot((i+0.5)*BLOCK,(j+0.5)*BLOCK)<62)return 'plaza';
  if(giantAt(i,j,seed,dens))return 'superblock';
  const d=districtAt(i,j,seed), r=hash(i,j,seed+5051);
  if(d==='garden')return r<0.72?'park':'civic';
  if((d==='residential'&&r<0.14)||(d==='civic'&&r<0.24)||(d==='commercial'&&r<0.055))return 'park';
  return d;
}

export function parkAt(i,j,seed,dens=0.8){
  return landUse(i,j,seed,dens)==='park'?{i,j,id:i+','+j,x:(i+0.5)*BLOCK,z:(j+0.5)*BLOCK}:null;
}

// All ordinary footprints stay within 40 m of the 52 m lot (at least 6 m
// between any building and a street centre). Megablocks reserve all four lots.
export function building(i, j, seed, dens) {
  const at=(k)=>hash(i,j,seed+7*k), s=3.4, district=districtAt(i,j,seed);
  const use=landUse(i,j,seed,dens), mega=giantAt(i,j,seed,dens);
  if(use==='plaza'||use==='park')return null;
  if(mega){
    const {oi,oj,g}=mega;if(i!==oi||j!==oj)return null;
    const spire=g(3)>0.985,w=52+40*g(4),d=52+40*g(5);
    return {x:(i+1)*BLOCK,z:(j+1)*BLOCK,w,d,h:s*Math.round((spire?900+1400*g(6):70+480*g(6)**2.2*dens+60*g(7))/s),giant:true,district,use:'commercial'};
  }
  const x0=(i+0.5)*BLOCK,z0=(j+0.5)*BLOCK,r=Math.hypot(x0,z0);
  if(at(0)>0.5+0.5*dens)return null;
  const dimensions={
    commercial:[14+24*at(1),14+24*at(2),12+40*at(5)+260*at(6)**3*dens*smooth(60,400,r)+40*dens],
    residential:[16+20*at(1),14+20*at(2),7+32*at(5)+12*at(6)*dens],
    industrial:[28+10*at(1),30+8*at(2),9+13*at(5)],
    civic:[23+14*at(1),23+14*at(2),9+24*at(5)],
  };
  const [w,d,h]=dimensions[use];
  // Modest low buildings are deliberately kept away from the plaza.
  return {x:x0+(at(3)-0.5)*(40-w),z:z0+(at(4)-0.5)*(40-d),w,d,h:Math.max(6.8,s*Math.round(h/s)),giant:false,district,use};
}

// break a building into boxes: [ox, oz, y0, y1, sx, sz, top]
export function partsOf(w, d, h, plain, P0, use='commercial') {
  if(use==='industrial') return [
    [0,0,0,h*.72,w,d,0], [0,0,h*.72,h,w*.85,d*.76,1],
    ...(!plain?[[w*.29,0,h,h+2.8,w*.10,d*.13,0],[-w*.3,0,h,h+2.1,w*.12,d*.20,0]]:[]),
  ];
  if(use==='civic') return [
    [0,0,0,h*.26,w,d,0], [0,0,h*.26,h*.81,w*.73,d*.73,0],
    [0,0,h*.81,h,w*.44,d*.44,1],
  ];
  if(use==='residential') return [
    [0,0,0,h*.85,w,d,0], [0,0,h*.85,h,w*.69,d*.78,1],
    ...(!plain?[[w*.2,d*.15,h,h+1.6,w*.2,d*.2,0]]:[]),
  ];
  if (plain) return [[0, 0, 0, h, w, d, 1]];
  const P = [], style = P0();
  if (style < 0.45) {                          // setback tower: podium, shaft, one or two setbacks, crown
    const pod = Math.min(h * 0.25, 3.4 * (2 + Math.floor(P0() * 3))); P.push([0, 0, 0, pod, w, d, 0]);
    let y = pod, sw = w * 0.82, sd = d * 0.82; const steps = h > 80 ? 3 : 2;
    for (let k = 0; k < steps; k++) { const y1 = k === steps - 1 ? h : y + (h - y) * (0.55 + 0.15 * P0()); P.push([0, 0, y, y1, sw, sd, k === steps - 1 ? 1 : 0]); y = y1; sw *= 0.72; sd *= 0.72; }
  } else if (style < 0.75) {                   // slab with an offset service core sticking out of the roof
    P.push([0, 0, 0, h, w, d, 0]); P.push([(P0() - 0.5) * w * 0.4, (P0() - 0.5) * d * 0.4, h, h + 3.4 * (1 + Math.floor(P0() * 2)), w * 0.3, d * 0.3, 1]);
  } else {                                      // twin blades on a shared podium
    const pod = Math.min(3.4 * 3, h * 0.25); P.push([0, 0, 0, pod, w, d, 0]); P.push([-w * 0.22, 0, pod, h, w * 0.4, d * 0.85, 1]); P.push([w * 0.25, 0, pod, h * (0.6 + 0.3 * P0()), w * 0.38, d * 0.7, 1]);
  }
  const top = P[P.length - 1];                 // rooftop plant, and an antenna on tall ones
  P.push([top[0] + (P0() - 0.5) * top[4] * 0.4, top[1] + (P0() - 0.5) * top[5] * 0.4, top[3], top[3] + 2.5, top[4] * 0.25, top[5] * 0.2, 0]);
  if (h > 120 && P0() < 0.6) P.push([top[0], top[1], top[3], top[3] + h * 0.12, 0.6, 0.6, 1]);
  return P;
}

// Buildings that hang on the canal's wall reach down to the quay.
const BAY = 25.2;                                   // m: a piece of the canals' walls, nine windows wide
const CLEAR = 80;                                   // m round a landmark without other buildings
export function createCity({ spec, hf, low, atmoU, shadows, walls = null }) {
  const dens = spec.life?.cityDensity ?? 0.8, NEAR = low ? 700 : 1150, MID = low ? 1700 : 4200, FAR = low ? 5000 : 7000, SIGHT = low ? 9000 : 16000, cap = low ? 3500 : 13000, capMid = low ? 3500 : 17000;
  const map = createCityMap(hf), B = map.boroughs, manner = mannerOf(spec), mat = towerMaterial(spec.colors.ground2 || [0.6, 0.6, 0.65], [0.75, 0.78, 0.82], low, atmoU, walls, manner), lofty = mat.userData.loft;
  function boxes(n, shadow) {
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); g.setAttribute('aPart', new THREE.InstancedBufferAttribute(new Float32Array(4 * n), 4));
    const m = new THREE.InstancedMesh(g, mat, n); m.castShadow = shadow; m.receiveShadow = shadows; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color()); return m;
  }
  const mesh = boxes(cap, shadows), far = boxes(capMid, false), fronts = boxes(low ? 2000 : 7000, shadows), roofs = createRoofs({ manner, low, shadows, day: mat.userData.u.uDay }), group = new THREE.Group(); group.add(mesh, far, fronts, roofs.mesh);
  const parks = createParkBatch({ H: hf.H, seed: 0, low, shadows }), bridges = createBridges({ map, hf, low, shadows, day: mat.userData.u.uDay }), marks = createLandmarks({ map, hf, mat: lofty, low, shadows }); group.add(parks.group, bridges.group, marks.group);
  const m4 = new THREE.Matrix4(), col = new THREE.Color(), pm = new THREE.Matrix4(), q = new THREE.Quaternion(), lean = new THREE.Vector3(1, 0, 0.4).normalize(), look = { b: null, edge: 0 };
  const plots = new Map(), gone = new Set(); let bx = 1e9, bz = 1e9, work = null, home = null;
  const under = (x, z) => placeUnder(hf.frame, x, z);
  // the spaceport (port-plan.js) of a borough in the frame: { b, x, y, z, c, s }, or null
  const ports = { frame: null, got: new Map() };
  function portAt(A) {
    if (ports.frame !== hf.frame) { ports.frame = hf.frame; ports.got.clear(); } let q = ports.got.get(A.id); if (q !== undefined) return q; const o = portOf(B, A); if (!o) { ports.got.set(A.id, null); return null; }
    const v = map.view(A), [x, z] = map.put(A, o.x, o.z); ports.got.set(A.id, q = { b: A, x, z, y: hf.H(x, z) + FLOOR, c: v.c * o.c - v.s * o.s, s: v.s * o.c + v.c * o.s }); return q;
  }
  // the port whose paved ground (x, z) is on or next to, and the place in its axes
  const local = { q: null, x: 0, z: 0 };
  function portHere(x, z) { const q = portAt(map.where(x, z).b); if (!q || Math.hypot(x - q.x, z - q.z) > 60) return null; const [a, b] = intoPort(q, x, z); local.q = q; local.x = a; local.z = b; return local; }

  // what stands on block (i, j) of a borough, or null. raw: height of its foot above the bare globe
  function get(A, i, j) {
    let P = plots.get(A.id); if (!P) plots.set(A.id, P = { A, got: new Map() }); const id = `${A.id}/${i},${j}`, key = i * 4096 + j; let b = P.got.get(key); if (b !== undefined) return b;
    b = gone.has(id) || isMarket(A, i, j) ? null : building(i, j, A.seed, dens); if (b && b.use !== 'industrial') b.h = Math.max(6.8, 3.4 * Math.round(b.h * manner.tall / 3.4)); if (b && !fits(A, b, i, j)) b = null;
    if (b) {
      const r = rng(A.seed + i * 7919 + j * 104729); b.parts = null; b.dice = r; b.lx = b.x; b.lz = b.z; b.seed = r(); b.style = b.use === 'commercial' ? [0, 0.5, 1][Math.floor(r() * 3)] : b.use === 'industrial' ? 1 : 0.5;
      Object.assign(b, { id, A, alive: true, anim: -1, at: -1, partCount: 0, mesh: null, name: `${NAMES[(i % 7 + 7) % 7]} ${TYPES[b.use]}` }); lay(b);
    }
    P.got.set(key, b); return b;
  }
  // clear of the boulevards, the landmark and the canal; those over the wall go down to the quay
  function fits(A, b, i, j) {
    const port = portOf(B, A); if (port && awayFrom(port, b.x, b.z) < Math.hypot(b.w, b.d) / 2 + 4) return false;
    const m = landmarkOf(B, A), hw = b.w / 2, hd = b.d / 2; if (Math.hypot(b.x - m.x, b.z - m.z) < CLEAR + Math.max(hw, hd) || Math.hypot(b.x - m.lift[0], b.z - m.lift[1]) < 26 + Math.max(hw, hd)) return false;
    for (const l of B.links(A)) { const [x, z] = l.dir; if (b.x * x + b.z * z > -20 && Math.abs(x * b.z - z * b.x) < DECK + 3 + hw * Math.abs(z) + hd * Math.abs(x)) return false; }
    const r = Math.hypot(b.x, b.z); let lo = 1e9, hi = -1e9;
    if (r > 0.3 * SIZE) { B.where(B.spot(A, b.x, b.z), look); if (look.b !== A || look.edge < 3) return false; if (look.edge < 400) b.edge = look.edge; }
    let least = 1e9; for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const u = B.spot(A, b.x + sx * hw, b.z + sz * hd); if (b.edge !== undefined) { B.where(u, look); if (look.b !== A) return false; least = Math.min(least, look.edge); }
      const h = hf.field.height(u); lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    const grow = 1 + 1.1 * Math.exp(-(((r - 60) / 420) ** 2)) * smooth(110, 260, r);          // the middle of a borough stands out
    if (b.use === 'commercial') b.h *= grow;
    if (least < WALL + 1) { if (least < 4 - QUAY || hash(i, j, A.seed + 77) < 0.22) return false; b.wall = true; b.h = b.h * 1.25 + 14; }
    else if (b.edge < 110 && b.use !== 'industrial') b.h *= 1.35;
    b.raw = lo - 1; b.h += hi - lo; b.street = b.wall ? 1 : Math.min(hi - lo + 1, 6); return true;
  }
  // the block every borough keeps free for its market: on the level ground round the plaza, clear of everything else
  function marketOf(A) {
    if (A.market !== undefined) return A.market; const all = []; for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) { const use = landUse(i, j, A.seed, dens); if (use !== 'plaza' && use !== 'superblock') all.push([Math.hypot(i + 0.5, j + 0.5) + 1.2 * hash(i, j, A.seed + 4401) + (use === 'park' ? 2 : 0), i, j]); }
    for (const [, i, j] of all.sort((a, b) => a[0] - b[0])) if (room(A, (i + 0.5) * BLOCK, (j + 0.5) * BLOCK, 40, 40)) return (A.market = [i, j]); return (A.market = null);
  }
  const isMarket = (A, i, j) => { const m = marketOf(A); return !!m && m[0] === i && m[1] === j; };
  // is a piece of ground of w x d metres round (x, z), along a borough's own axes, free of port, landmark, boulevards and rim?
  function room(A, x, z, w, d) { if (Math.hypot(x, z) < 62 || !fits(A, { x, z, w, d, h: 0, use: 'lot' }, 0, 0)) return false; B.where(B.spot(A, x, z), look); return look.b === A && look.edge > WALL + 12 + Math.hypot(w, d) / 2; }
  function lay(b) { const v = map.view(b.A); b.x = v.x + v.c * b.lx - v.s * b.lz; b.z = v.z + v.s * b.lx + v.c * b.lz; b.c = v.c; b.s = v.s; b.y = b.raw + hf.frame.sag(b.x, b.z); }
  function partsFor(b) { if (!b.parts) { b.parts = partsOf(b.w, b.d, b.h, low, b.dice, b.use); b.roof = roofOn(b, b.parts, manner.roof); } return b.parts; }
  // where the roof of a building goes, as part() says it for a box
  const roofPart = (r) => [r.at[0], r.at[1], r.y, r.y + r.h, r.w, r.d];

  // The canals' walls: a row of house fronts from the quay up to the rim, whose roofs are the promenade. Straight, for every
  // canal is
  function face(list) {
    let k = 0; const n = fronts.instanceMatrix.count, pa = fronts.geometry.attributes.aPart;
    for (const A of list) {
      const p = (A.rim ??= B.outline(A)), v = map.view(A);
      for (let e = 0; e < p.length; e++) {
        const [x0, z0] = p[e], [x1, z1] = p[(e + 1) % p.length], l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, m = Math.max(1, Math.round(l / BAY)), w = l / m;
        const c = v.c * ux - v.s * uz, s = v.s * ux + v.c * uz;
        // where along this side the bridges start, m
        const gates = B.links(A).filter((q) => Math.abs(q.dir[0] * ux + q.dir[1] * uz) < 0.05 && (q.dir[0] * x0 + q.dir[1] * z0) > 0).map((q) => -(x0 * ux + z0 * uz));
        for (let i = 0; i < m; i++) {
          if (k + 4 > n) { fronts.count = k; return; }
          const o = Math.floor(i / 3), h = (q) => hash(o, e, A.seed + 31 * q), out = 1 + (h(1) < 0.45 ? 2.2 : 0) + (i % 3 === 1 ? 0.6 : 0), at = (i + 0.5) * w, X = x0 + ux * at, Z = z0 + uz * at, deep = WALL + 1.5 + out, y = hf.frame.sag(...map.put(A, X, Z)), top = A.level - KERB + 1.05, mid = (deep / 2 - out) * side(p);
          const [x, z] = map.put(A, X - uz * mid, Z + ux * mid);
          fronts.setMatrixAt(k, part(m4, x, y + KERB - 1, z, c, s, [0, 0, 0, top - 0.12, w + 0.02, deep])); pa.setXYZW(k, i * BAY, 0, 0, 1); fronts.setColorAt(k++, col.setRGB(h(2), h(3) < 0.6 ? 0.5 : 1, 0));
          // the promenade on its roof: paved
          fronts.setMatrixAt(k, part(m4, x, y + A.level - 0.07, z, c, s, [0, 0, 0, 0.12, w + 0.02, deep])); pa.setXYZW(k, 0, 0, 0, 1); fronts.setColorAt(k++, col.setRGB(0.35, 2, 0));
          // the balustrade, open where a boulevard goes out onto its bridge
          const lo = at - w / 2, hi = at + w / 2, gate = gates.find((g) => g > lo - DECK && g < hi + DECK);
          for (const [f, t] of gate === undefined ? [[lo, hi]] : [[lo, Math.min(hi, gate - DECK)], [Math.max(lo, gate + DECK), hi]]) {
            if (t - f < 0.05 || k >= n) continue; const q = (f + t) / 2, [a, b] = map.put(A, x0 + ux * q + uz * (out - 0.2) * side(p), z0 + uz * q - ux * (out - 0.2) * side(p));
            fronts.setMatrixAt(k, part(m4, a, y + A.level - 0.4, b, c, s, [0, 0, 0, 1.5, t - f + 0.02, 0.4])); pa.setXYZW(k, 0, 0, 0, 1); fronts.setColorAt(k++, col.setRGB(0.35, 2, 0));
          }
        }
      }
    }
    fronts.count = k;
  }
  const side = (p) => (p[0][0] * p[1][1] - p[0][1] * p[1][0] > 0 ? 1 : -1);      // which way is inwards

  const city = {
    group, mesh, far, mat, list: [], all: [], parks, bridges, marks, map, version: 0,
    // the plaza of the borough one is in, in the frame
    get home() { return home ? map.put(home, 0, 0) : [0, 0]; }, get borough() { return home; },
    // x, z: where one is. now: at once, else a little at a time
    update(x, z, now = false) {
      if (!work && Math.hypot(x - bx, z - bz) > 130) { bx = x; bz = z; work = pack(x, z); }
      if (!work) return;
      const t = performance.now(); while (now || performance.now() - t < 1.5) if (work.next().done) { work = null; break; }
    },
    // the first time, in steps
    *build(x, z) { bx = x; bz = z; yield* pack(x, z); },
    // what is on a block for those who furnish it (bustle.js): 'market', 'built', 'giant', 'park', 'plaza', or the use of a block without a building
    lot(A, i, j) { if (isMarket(A, i, j)) return 'market'; const use = landUse(i, j, A.seed, dens); return use === 'plaza' || use === 'park' ? use : use === 'superblock' ? 'giant' : gone.has(`${A.id}/${i},${j}`) ? 'rubble' : get(A, i, j) ? 'built' : use; },
    get, room, marketOf, manner,
    // falling down: how far (0..1)
    fell(b, e) {
      if (b.mesh && b.at >= 0) {
        const V = (x, y, z) => new THREE.Vector3(x, y, z); q.setFromAxisAngle(lean, 0.35 * e); m4.compose(V(b.x, b.y - b.h * 0.95 * e, b.z), q, V(1 + 0.15 * e, 1 - 0.3 * e, 1 + 0.15 * e));
        const whole = b.mesh === far ? [[0, 0, 0, b.h, b.w, b.d]] : b.parts;
        whole.slice(0, b.partCount).forEach((p, k) => b.mesh.setMatrixAt(b.at + k, e >= 1 ? pm.makeScale(0, 0, 0) : part(pm, 0, 0, 0, b.c, b.s, p).premultiply(m4)));
        b.mesh.instanceMatrix.needsUpdate = true;
        if (b.roofAt >= 0) { roofs.mesh.setMatrixAt(b.roofAt, e >= 1 ? pm.makeScale(0, 0, 0) : part(pm, 0, 0, 0, b.c, b.s, roofPart(b.roof)).premultiply(m4)); roofs.mesh.instanceMatrix.needsUpdate = true; }
      }
      if (e >= 1) { b.alive = false; gone.add(b.id); }
    },
    // the frame has changed, and with it where everything is in it
    carry(x, z) {
      bx = x; bz = z; for (const P of plots.values()) for (const b of P.got.values()) if (b) lay(b);
      work = null; for (const _ of pack(bx, bz));
    },
    // the spaceports: that of a borough, the one at a place, and whether a place in a borough's own axes belongs to one
    port: { at: portAt, here(x, z) { const o = portHere(x, z); return o && { port: o.q, x: o.x, z: o.z }; }, near: (x, z, reach) => map.near(x, z, reach).map(portAt).filter(Boolean).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)), out: outOfPort },
    blocked(b, x, z, room = 0) { const q = portOf(B, b); return !!q && awayFrom(q, x, z) <= room; },
    // how high the feet of somebody there can get before the head meets a ceiling
    headroom(x, z, y) { const o = portHere(x, z); return o ? o.q.y + ceilingOf(o.x, o.z, y - o.q.y) - 1.85 : Infinity; },
    // height of a bridge or a platform under someone at (x, z) whose feet are at y, or -1e9
    deck(x, z, y) {
      const o = portHere(x, z); if (o) { const h = y - o.q.y; if (h > UP && Math.abs(o.x) < HALF && Math.abs(o.z) < DEEP) { if (o.x < -10) return o.q.y + UP + 0.12; if (h > TOP - 0.1) return o.q.y + TOP + 0.8; } const f = floorOf(o.x, o.z, h); if (f !== null) return o.q.y + f; }
      for (const m of marks.list) if (Math.abs(x - m.lift.x) < LIFT.r && y > m.lift.top - 2 && Math.hypot(x - m.lift.x, z - m.lift.z) < LIFT.r) return m.lift.top;
      const h = bridges.deck(x, z, y); if (h > -1e8) return h;
      const w = map.where(x, z); return w.edge > -1 && w.edge < WALL + 6 && y > w.b.level + hf.frame.sag(x, z) - 3 ? w.b.level + hf.frame.sag(x, z) + 0.06 : h;       // (the promenade)
    },
    // the building one would walk into at p, coming from (ox, oz); out of it again. Also railings
    keep(p, ox = p.x, oz = p.z) {
      const o = portHere(p.x, p.z); if (o && Math.abs(o.x) < 32 && Math.abs(o.z) < 55) { const [a, b] = intoPort(o.q, ox, oz), m = { x: o.x, y: p.y - o.q.y, z: o.z }; if (stepIn(m, a, b)) [p.x, p.z] = outOfPort(o.q, m.x, m.z); }
      for (const m of marks.list) {
        const dx = p.x - m.lift.x, dz = p.z - m.lift.z, d = Math.hypot(dx, dz);
        if (d < 40 && p.y > m.lift.top - 1 && p.y < m.lift.top + 1.1) { const a = Math.atan2(dz, dx) - m.lift.gap, lim = LIFT.r - 0.55; if (d > lim && d < LIFT.r + 0.3 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > LIFT.gap - 0.03) { p.x = m.lift.x + dx / d * lim; p.z = m.lift.z + dz / d * lim; } }
        if (Math.hypot(p.x - m.x, p.z - m.z) < 100) for (const f of m.feet) { const ex = p.x - f.x, ez = p.z - f.z, e = Math.hypot(ex, ez); if (e < f.r && p.y < m.y + m.h) { p.x = f.x + ex / (e || 1) * f.r; p.z = f.z + ez / (e || 1) * f.r; } }
      }
      if (!bridges.keep(p)) {      // the balustrade along the rim
        const w = map.where(p.x, p.z), lvl = w.b.level + hf.frame.sag(p.x, p.z); if (w.edge < 0.2 && w.edge > -2.5 && p.y > lvl - 1.5 && p.y < lvl + 0.9 && bridges.deck(p.x, p.z, p.y) < -1e8) { const e0 = w.edge, gx = map.where(p.x + 0.5, p.z).edge - e0, gz = map.where(p.x, p.z + 0.5).edge - e0, l = Math.hypot(gx, gz) || 1; p.x += gx / l * (0.2 - e0); p.z += gz / l * (0.2 - e0); }
      }
      for (const b of city.list) {
        const dx = p.x - b.x, dz = p.z - b.z; if (Math.abs(dx) > 60 || Math.abs(dz) > 60 || !b.alive || b.anim >= 0 || p.y > b.y + b.h) continue;
        const lx = b.c * dx + b.s * dz, lz = -b.s * dx + b.c * dz, hx = b.w / 2 + 0.3, hz = b.d / 2 + 0.3; if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
        let X = lx, Z = lz; if (hx - Math.abs(lx) < hz - Math.abs(lz)) X = Math.sign(lx) * hx; else Z = Math.sign(lz) * hz;
        p.x = b.x + b.c * X - b.s * Z; p.z = b.z + b.s * X + b.c * Z;
      }
    },
    free: (x, z, r) => !((o) => o && Math.abs(o.x) < 27 + r && o.z > -50 - r && o.z < 17 + r)(portHere(x, z)) && !city.list.some((b) => { const dx = x - b.x, dz = z - b.z; return Math.abs(b.c * dx + b.s * dz) < b.w / 2 + r && Math.abs(-b.s * dx + b.c * dz) < b.d / 2 + r; }) && !marks.list.some((m) => m.feet.some((f) => Math.hypot(x - f.x, z - f.z) < f.r + r) || Math.hypot(x - m.lift.x, z - m.lift.z) < 3 + r),
    // how far from the edge of the plateau, m
    edge: (x, z) => map.where(x, z).edge,
    // up again from the canal: a free spot near the rim, towards the plaza
    rim(x, z) {
      const w = map.where(x, z), P = map.put(w.b, 0, 0), dx = P[0] - x, dz = P[1] - z, l = Math.hypot(dx, dz);
      for (let s = 0; s < l; s += 4) { const X = x + dx / l * s, Z = z + dz / l * s; if (map.where(X, Z).edge > WALL + 6 && city.free(X, Z, 1.5)) return [X, Z]; }
      return P;
    },
    dispose() { parks.dispose(); bridges.dispose(); marks.dispose(); roofs.dispose(); for (const m of [mesh, far, fronts]) { m.geometry.dispose(); m.dispose(); } mat.dispose(); lofty.dispose(); },
  };
  // the matrix of one box of a building that stands at (x, y, z), its own x along (c, s)
  function part(m, x, y, z, c, s, [ox, oz, y0, y1, sx, sz]) { return m.set(sx * c, 0, -sz * s, x + c * ox - s * oz, 0, y1 - y0, 0, y + y0, sx * s, 0, sz * c, z + s * ox + c * oz, 0, 0, 0, 1); }
  function* pack(x, z) {
    const all = map.near(x, z, FAR + SIZE).map((A) => { const v = map.view(A); return [A, Math.hypot(v.x - x, v.z - z)]; }), near = [], mid = [];
    for (const [A, d] of all) {
      if (d > MID + 0.75 * SIZE) continue; const [cx, cz] = map.into(A, x, z), reach = Math.ceil(0.8 * SIZE / BLOCK); let n = 0;
      for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
        const D = Math.hypot((i + 0.5) * BLOCK - cx, (j + 0.5) * BLOCK - cz); if (D > MID) continue;
        const b = get(A, i, j); if (b?.alive) (D < NEAR ? near : mid).push([D, b]); if (++n % 64 === 0) yield;
      }
    }
    // beyond that only the tallest
    for (const [A, d] of all) if (d > MID - 0.75 * SIZE) {
      const n = Math.ceil(0.8 * SIZE / BLOCK / GIANT);
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
        const g = (k) => hash(a, b, A.seed + 501 + 7 * k); if (g(0) >= 0.3 + 0.35 * dens) continue;
        const t = get(A, a * GIANT + 1 + Math.floor(g(1) * 3), b * GIANT + 1 + Math.floor(g(2) * 3)); if (!t?.alive || !t.giant) continue;
        const D = Math.hypot(t.x - x, t.z - z); if (D >= MID && D < FAR) mid.push([D, t]);
      }
      yield;
    }
    near.sort((a, b) => a[0] - b[0]); mid.sort((a, b) => a[0] - b[0]); yield;
    for (const P of plots.values()) for (const b of P.got.values()) if (b) { b.at = b.roofAt = -1; b.partCount = 0; }
    const draw = (m, list, parts) => {
      let k = 0; const n = m.instanceMatrix.count, drawn = [], pa = m.geometry.attributes.aPart;
      for (const [, b] of list) {
        const p = parts ? partsFor(b) : [[0, 0, 0, b.h, b.w, b.d, 1]]; if (k + p.length > n) break; b.at = k; b.partCount = p.length; b.mesh = m; drawn.push(b);
        for (const o of p) { m.setMatrixAt(k, part(m4, b.x, b.y, b.z, b.c, b.s, o)); pa.setXYZW(k, o[0], o[2], o[1], b.street); m.setColorAt(k++, col.setRGB(b.seed, o[4] < 1 ? 0.5 : b.style, o[6])); }
      }
      m.count = k; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = pa.needsUpdate = true; return drawn;
    };
    city.list = draw(mesh, near, true); roofs.begin(); for (const b of city.list) if (b.roof) b.roofAt = roofs.put(part(m4, b.x, b.y, b.z, b.c, b.s, roofPart(b.roof)), b.roof.k); roofs.done(); const rest = draw(far, mid, false); city.all = [...city.list, ...rest]; yield;
    const lawns = []; for (const [A, d] of all) {
      if (d > 430 + 0.8 * SIZE) continue; const [cx, cz] = map.into(A, x, z), i0 = Math.floor(cx / BLOCK), j0 = Math.floor(cz / BLOCK), r = Math.ceil(430 / BLOCK), v = map.view(A);
      for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) {
        const p = parkAt(i, j, A.seed, dens); if (!p || isMarket(A, i, j) || !fits(A, { x: p.x, z: p.z, w: 40, d: 40, h: 0 }, i, j) || map.boroughs.where(B.spot(A, p.x, p.z), look).edge < WALL + 34) continue;
        const [X, Z] = map.put(A, p.x, p.z); Object.assign(p, { id: `${A.id}/${p.id}`, x: X, z: Z, c: v.c, s: v.s, seed: A.seed, distance: Math.hypot(X - x, Z - z) }); if (p.distance < 430) lawns.push(p);
      }
    }
    parks.update(lawns.sort((a, b) => a.distance - b.distance)); yield;
    const seen = map.near(x, z, SIGHT); face(seen.slice(0, low ? 3 : 14)); fronts.instanceMatrix.needsUpdate = fronts.instanceColor.needsUpdate = fronts.geometry.attributes.aPart.needsUpdate = true; yield; marks.update(seen); bridges.update(seen.slice(0, 24)); home = map.where(x, z).b; city.version++;
    if (plots.size > 40) for (const id of [...plots.keys()]) if (!all.some(([A]) => A.id === id)) plots.delete(id);
  }
  return city;
}
