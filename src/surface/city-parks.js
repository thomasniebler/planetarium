// Neighbourhood parks: four terrain-following lawns, varied trees, open paths.
// One dynamic ground mesh and two instanced batches, regardless of park count.
import * as THREE from 'three';
import { hash } from './noise.js';

const CELLS = 5, SIDE = 15, GRID = (CELLS + 1) ** 2, TRI = CELLS * CELLS * 6;
export const PARK_OFFSET = 9.5;
// parks lie along their borough's streets: c, s: the direction of its x
const turned = ({ x, z, c = 1, s = 0 }, a, b) => [x + c * a - s * b, z + s * a + c * b];
export function treesForPark(park, seed = park.seed) {
  const trees = [];
  for (const [k, dx, dz] of [[0,-1,-1],[1,-1,1],[2,1,-1],[3,1,1]]) {
    const r = n => hash(park.i * 7 + k, park.j, seed + 401 + n * 13);
    const [x, z] = turned(park, dx * PARK_OFFSET + (r(1)-0.5)*4, dz * PARK_OFFSET + (r(2)-0.5)*4);
    trees.push({ x, z,
      h: 4.5 + 4*r(3), r: 0.21 + 0.16*r(4), tint: r(5), shape:r(6) });
  }
  return trees;
}

export function createParkBatch({ H, seed, low, shadows }) {
  const cap = low ? 16 : 48, group = new THREE.Group();
  const lawnGeo = new THREE.BufferGeometry(), positions = new Float32Array(cap * 4 * GRID * 3);
  const indices = new Uint16Array(cap * 4 * TRI), colors = new Float32Array(positions.length);
  for (let b=0;b<cap*4;b++) for (let y=0;y<CELLS;y++) for(let x=0;x<CELLS;x++){
    const a=b*GRID+y*(CELLS+1)+x, i=b*TRI+(y*CELLS+x)*6;
    indices.set([a,a+CELLS+1,a+1,a+1,a+CELLS+1,a+CELLS+2],i);
  }
  lawnGeo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  lawnGeo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  lawnGeo.setIndex(new THREE.BufferAttribute(indices,1)); lawnGeo.setDrawRange(0,0);
  const lawnMat = new THREE.MeshLambertMaterial({vertexColors:true});
  const lawn=new THREE.Mesh(lawnGeo,lawnMat); lawn.frustumCulled=false; lawn.receiveShadow=shadows;
  const trunkGeo=new THREE.CylinderGeometry(0.65,1,1,low?5:8); trunkGeo.translate(0,0.5,0);
  const crownGeo=new THREE.IcosahedronGeometry(1,low?0:1);
  // A deliberately irregular silhouette, no identical spheres.
  const a=crownGeo.attributes.position;
  for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),k=1+0.12*Math.sin(7*x+5*y)*Math.cos(8*z+3*y);a.setXYZ(i,k*x,k*y,k*z);}
  crownGeo.computeVertexNormals();
  const trunkMat=new THREE.MeshLambertMaterial({color:0x453123}), crownMat=new THREE.MeshLambertMaterial({color:0xffffff});
  const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,cap*4), crowns=new THREE.InstancedMesh(crownGeo,crownMat,cap*4);
  for (const mesh of [trunks,crowns]) {mesh.count=0;mesh.castShadow=mesh.receiveShadow=shadows;mesh.frustumCulled=false;}
  crowns.setColorAt(0,new THREE.Color()); group.add(lawn,trunks,crowns);
  const m=new THREE.Matrix4(), tint=new THREE.Color();
  const batch={group,cap,list:[],parks:[], update(parks){
    const visible=parks.slice(0,cap), treeList=[]; let bed=0, tree=0;
    for(const p of visible){
      for(const dx of [-PARK_OFFSET,PARK_OFFSET]) for(const dz of [-PARK_OFFSET,PARK_OFFSET]){
        for(let v=0;v<=CELLS;v++) for(let u=0;u<=CELLS;u++){
          const [x,z]=turned(p,dx+SIDE*(u/CELLS-0.5),dz+SIDE*(v/CELLS-0.5)),i=3*(bed*GRID+v*(CELLS+1)+u);
          positions.set([x,H(x,z)+0.16,z],i);
          const r=hash(p.i*17+bed%4,u+v*7+p.j*11,seed);
          tint.setRGB(0.05+0.03*r,0.095+0.04*r,0.028+0.015*r); colors.set([tint.r,tint.g,tint.b],i);
        }
        bed++;
      }
      for(const t of treesForPark(p,p.seed??seed)){
        t.y=H(t.x,t.z); treeList.push(t);
        const width=1.35+t.h*.17;
        trunks.setMatrixAt(tree,m.makeScale(t.r,t.h*0.68,t.r).setPosition(t.x,t.y,t.z));
        crowns.setMatrixAt(tree,m.makeScale(width*(0.8+t.shape*.3),t.h*(0.23+0.13*t.shape),width).setPosition(t.x,t.y+t.h*0.69,t.z));
        crowns.setColorAt(tree,tint.setRGB(0.035+0.04*t.tint,0.085+0.05*t.tint,0.018+0.03*t.shape)); tree++;
      }
    }
    lawnGeo.setDrawRange(0,bed*TRI); lawnGeo.attributes.position.needsUpdate=true;lawnGeo.attributes.color.needsUpdate=true;
    lawnGeo.computeVertexNormals();
    trunks.count=crowns.count=tree;trunks.instanceMatrix.needsUpdate=crowns.instanceMatrix.needsUpdate=true;crowns.instanceColor.needsUpdate=true;
    batch.list=treeList;batch.parks=visible;
  },dispose(){
    group.removeFromParent();for(const mesh of [trunks,crowns])mesh.dispose();
    for(const g of [lawnGeo,trunkGeo,crownGeo])g.dispose();for(const m of [lawnMat,trunkMat,crownMat])m.dispose();
  }};
  return batch;
}
