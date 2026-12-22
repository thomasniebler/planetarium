// A city that covers its planet: seeded neighbourhoods of 52 m blocks, connected streets, parks and distinct building uses.
// Which tower stands where goes by the block's number, so the city goes on as one walks and is the same on the way back.
// Near by every building is there; towards the horizon only those tall enough to show above the rest.
import * as THREE from 'three';
import { rng, hash, smooth } from './noise.js';
import { towerMaterial } from './props.js';
import { createParkBatch } from './city-parks.js';

export const BLOCK = 52;
const GIANT = 5;                                    // one giant at most in 5 x 5 blocks
const NAMES = ['Azure', 'Gilded', 'Seventh', 'Humming', 'Patient', 'Lantern', 'Orbital'];

const DISTRICTS = ['commercial', 'residential', 'industrial', 'civic', 'garden'];
const TYPES = { commercial: 'Spire', residential: 'Residence', industrial: 'Works', civic: 'Pavilion', garden: 'Conservatory' };

// Five-block neighbourhoods. Around the original landing plaza the four quarters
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
  // Modest low buildings are deliberately kept away from the original plaza.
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

export function createCity({ spec, hf, low, atmoU, shadows }) {
  const seed = (hf.field.p.seed | 0) % 100000, dens = spec.life?.cityDensity ?? 0.8, NEAR = low ? 700 : 1150, FAR = 7000, cap = low ? 3500 : 13000;
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mat = towerMaterial(spec.colors.ground2 || [0.6, 0.6, 0.65], [0.75, 0.78, 0.82], low, atmoU), mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.castShadow = mesh.receiveShadow = shadows; mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, new THREE.Color());
  const parks = createParkBatch({ H: hf.H, seed, low, shadows }); mesh.add(parks.group);
  const m4 = new THREE.Matrix4(), col = new THREE.Color(), pm = new THREE.Matrix4(), q = new THREE.Quaternion(), lean = new THREE.Vector3(1, 0, 0.4).normalize();
  const known = new Map(), gone = new Set(); let bx = 1e9, bz = 1e9, home = [0, 0], work = null;
  // the towers near by that are worth a thought: for walking into, shooting at, driving round
  const city = {
    mesh, mat, geo, list: [], parks, version: 0,
    get home() { return home; },
    // x, z: where one is. now: at once, else a little at a time
    update(x, z, now = false) {
      if (!work && Math.hypot(x - bx, z - bz) > 130) { bx = x; bz = z; work = pack(x, z); }
      if (!work) return;
      const t = performance.now(); while (now || performance.now() - t < 1.5) if (work.next().done) { work = null; break; }
    },
    // falling down: how far (0..1)
    fell(b, e) {
      q.setFromAxisAngle(lean, 0.35 * e); m4.compose(new THREE.Vector3(b.x, b.y - b.h * 0.95 * e, b.z), q, new THREE.Vector3(1 + 0.15 * e, 1 - 0.3 * e, 1 + 0.15 * e));
      b.parts.slice(0,b.partCount).forEach(([ox, oz, y0, y1, sx, sz], k) => { if (b.at < 0) return; pm.makeScale(sx, y1 - y0, sz).setPosition(ox, y0, oz); mesh.setMatrixAt(b.at + k, e >= 1 ? pm.makeScale(0, 0, 0) : pm.premultiply(m4)); });
      mesh.instanceMatrix.needsUpdate = true; if (e >= 1) { b.alive = false; gone.add(b.id); }
    },
    // the frame has changed: at: where the middle of the plaza is in the new one
    carry(at) {
      const d = [at[0] - home[0], at[1] - home[1]]; home = [...at]; bx += d[0]; bz += d[1]; for (const b of known.values()) if (b) { b.x += d[0]; b.z += d[1]; b.y = foot(b); }
      work = null; for (const _ of pack(bx, bz));
    },
    dispose() { parks.dispose(); mesh.dispose(); geo.dispose(); mat.dispose(); },
  };
  const foot = (b) => Math.min(hf.H(b.x - b.w / 2, b.z - b.d / 2), hf.H(b.x + b.w / 2, b.z + b.d / 2)) - 1;
  function get(i, j) {
    const id = `${i},${j}`; let b = known.get(id); if (b !== undefined) return b;
    b = building(i, j, seed, dens); if (b && gone.has(id)) b = null;
    if (b) {
      b.x += home[0]; b.z += home[1]; const r = rng(seed + i * 7919 + j * 104729); b.parts = partsOf(b.w, b.d, b.h, low, r, b.use); b.seed = r(); b.style = b.use === 'commercial' ? [0, 0.5, 1][Math.floor(r() * 3)] : b.use === 'industrial' ? 1 : 0.5;
      Object.assign(b, { id, y: foot(b), alive: true, anim: -1, at: -1, partCount: 0, name: `${NAMES[(i % 7 + 7) % 7]} ${TYPES[b.use]}` });
    }
    known.set(id, b); return b;
  }
  function* pack(x, z) {
    const ci = Math.floor((x - home[0]) / BLOCK), cj = Math.floor((z - home[1]) / BLOCK), n = Math.ceil(NEAR / BLOCK), all = [];
    for (let i = ci - n; i <= ci + n; i++) { for (let j = cj - n; j <= cj + n; j++) { const b = get(i, j); if (b?.alive && Math.hypot(b.x - x, b.z - z) < NEAR) all.push(b); } if (i % 6 === 0) yield; }
    all.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
    const near = all.length, G = Math.ceil(FAR / BLOCK / GIANT), gi = Math.floor(ci / GIANT), gj = Math.floor(cj / GIANT);
    for (let a = gi - G; a <= gi + G; a++) {
      for (let b = gj - G; b <= gj + G; b++) {
        const g = (k) => hash(a, b, seed + 501 + 7 * k); if (g(0) >= 0.3 + 0.35 * dens) continue;
        const t = get(a * GIANT + 1 + Math.floor(g(1) * 3), b * GIANT + 1 + Math.floor(g(2) * 3)); if (!t?.alive || !t.giant) continue;
        const d = Math.hypot(t.x - x, t.z - z); if (d >= NEAR && d < FAR) all.push(t);
      }
      yield;
    }
    for (const b of known.values()) if (b) { b.at = -1; b.partCount = 0; }
    const drawn=[]; let k = 0; all.forEach((b, i) => {
      const parts = i < near || b.h > 700 ? b.parts : b.parts.slice(0, 5); if (k + parts.length > cap) return; b.at = k; b.partCount=parts.length; drawn.push(b);
      for (const [ox, oz, y0, y1, sx, sz, top] of parts) { mesh.setMatrixAt(k, m4.makeScale(sx, y1 - y0, sz).setPosition(b.x + ox, b.y + y0, b.z + oz)); mesh.setColorAt(k++, col.setRGB(b.seed, sx < 1 ? 0.5 : b.style, top)); }
    });
    mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    const parkCandidates=[], reach=Math.ceil(430/BLOCK);
    for(let i=ci-reach;i<=ci+reach;i++)for(let j=cj-reach;j<=cj+reach;j++){
      const p=parkAt(i,j,seed,dens);if(!p)continue;
      p.x+=home[0];p.z+=home[1];p.distance=Math.hypot(p.x-x,p.z-z);
      if(p.distance<430)parkCandidates.push(p);
    }
    parkCandidates.sort((a,b)=>a.distance-b.distance||a.i-b.i||a.j-b.j);
    parks.update(parkCandidates);
    city.list = drawn; city.version++; mat.userData.u.uGround.value = hf.H(x, z);
    if (known.size > 9000) for (const [id, b] of known) if (!b || Math.hypot(b.x - x, b.z - z) > FAR + 500) known.delete(id);
  }
  return city;
}
