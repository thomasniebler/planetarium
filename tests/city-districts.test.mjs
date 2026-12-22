import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK, districtAt, landUse, building, parkAt, partsOf, createCity } from '../src/surface/city.js';
import { treesForPark } from '../src/surface/city-parks.js';
import { atmosphereUniforms } from '../src/surface/atmosphere.js';
import { rng } from '../src/surface/noise.js';
import * as THREE from 'three';

test('city has persistent coherent neighbourhoods, reserved plaza and multiple distinct building uses', () => {
  const seed=40307, uses=new Set(), heights=new Map();
  const quarters=new Set([[-1,-1],[-1,0],[0,-1],[0,0]].map(([i,j])=>districtAt(i,j,seed)));
  assert.equal(quarters.size,4);
  for (let i=-32;i<32;i++) for(let j=-32;j<32;j++){
    const d=districtAt(i,j,seed), z=landUse(i,j,seed);
    assert.equal(d,districtAt(Math.floor(i/5)*5,Math.floor(j/5)*5,seed));
    assert.equal(z,landUse(i,j,seed));uses.add(z);
    const b=building(i,j,seed,.8),p=parkAt(i,j,seed,.8);
    assert.ok(!(b&&p));
    if(z==='plaza')assert.ok(!b&&!p);
    if(!b)continue;
    assert.deepEqual(b,building(i,j,seed,.8));
    let hs=heights.get(b.use)||[];hs.push(b.h);heights.set(b.use,hs);
    if(b.giant){
      for(const [di,dj] of [[0,1],[1,0],[1,1]]){
        assert.equal(landUse(i+di,j+dj,seed,.8),'superblock');
        assert.equal(building(i+di,j+dj,seed,.8),null);
        assert.equal(parkAt(i+di,j+dj,seed,.8),null);
      }
    } else {
      assert.ok(Math.abs(b.x-(i+.5)*BLOCK)+b.w/2<=20.000001);
      assert.ok(Math.abs(b.z-(j+.5)*BLOCK)+b.d/2<=20.000001);
    }
    const parts=partsOf(b.w,b.d,b.h,false,rng(seed+i*11+j),b.use);
    assert.ok(parts.every(([x,z,y0,y1,w,d])=>y1>y0&&w>0&&d>0&&Math.abs(x)+w/2<=b.w/2+1e-6&&Math.abs(z)+d/2<=b.d/2+1e-6));
  }
  for(const z of ['plaza','park','commercial','residential','industrial','civic','superblock'])assert.ok(uses.has(z),z);
  assert.ok(Math.max(...heights.get('commercial'))>300&&Math.max(...heights.get('residential'))<60);
  assert.ok(Math.max(...heights.get('industrial'))<30);
});

test('park lawns preserve paths, trees are seeded, and streamed batches are bounded and rebased', () => {
  const seed=40307, H=(x,z)=>.001*x+.002*z;
  const city=createCity({spec:{colors:{ground2:[.4,.4,.5]},life:{cityDensity:.85}},hf:{H,field:{p:{seed}}},low:true,atmoU:atmosphereUniforms(),shadows:false});
  try{
    city.update(0,0,true);
    const original=city.parks.parks.map(p=>p.id), trees=city.parks.list.map(t=>[t.x,t.z]);
    assert.ok(original.length>0&&original.length<=16);
    assert.equal(city.parks.list.length,4*original.length);
    for(const p of city.parks.parks){
      const a=treesForPark(p,seed);
      assert.deepEqual(a,treesForPark(p,seed));
      for(const t of a){assert.ok(Math.abs(t.x-p.x)<17&&Math.abs(t.z-p.z)<17);assert.ok(Math.abs(t.x-p.x)>6&&Math.abs(t.z-p.z)>6);}
    }
    const counts=city.parks.group.children.map(o=>o.isInstancedMesh?o.count:o.geometry.drawRange.count);
    assert.deepEqual(counts,[original.length*4*5*5*6,trees.length,trees.length]);
    city.carry([123,-65]);
    assert.deepEqual(city.parks.parks.map(p=>p.id),original);
    city.parks.list.forEach((t,i)=>{
      assert.ok(Math.abs(t.x-trees[i][0]-123)<1e-8&&Math.abs(t.z-trees[i][1]+65)<1e-8);
      assert.equal(t.y,H(t.x,t.z));
    });
    city.update(3500,3500,true);
    assert.ok(city.parks.parks.length<=16&&city.mesh.count<=3500);
    city.update(123,-65,true);
    assert.deepEqual(city.parks.parks.map(p=>p.id),original);
    const b=city.list.find(b=>b.at>=0&&b.partCount>0);
    const after=b.at+b.partCount, m=new THREE.Matrix4(), old=new THREE.Matrix4();
    if(after<city.mesh.count){
      city.mesh.getMatrixAt(after,old);city.fell(b,1);city.mesh.getMatrixAt(after,m);
      assert.deepEqual(m.elements,old.elements);
    }
  }finally{city.dispose();}
});
