import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { randomStream } from './frontier-sector.js';
import './frontier.css';

const records = [
  ['The last shift', 'The dock clock stopped at sunrise. Every berth released its ship at once.',
    'The archive carries a million voices. Each one is giving the same countdown.',
    'The ring was a launch gate. The entire city crossed together. The receiver is still listening.'],
  ['A borrowed sun', 'The mirrors face away from the star. Their inner surfaces are scorched.',
    'The relay recorded light arriving from an empty patch of sky every eleven years.',
    'The ring gathered light from another history. When the signal died, the builders followed it.'],
  ['The long watch', 'There are no cabins. The docks once held thousands of small machines.',
    'A repeating message asks a single question. Has the ocean returned?',
    'This was a seed vault. The probes are waiting for rain on a world that no longer exists.'],
];
const sites = ['Dock', 'Relay', 'Archive'];
const V = (x,y,z) => new T.Vector3(x,y,z);

export function expedition({ renderer, low, exit, ship }) {
  const root = document.createElement('dialog');
  root.id = 'frontier';
  root.setAttribute('aria-label','Beyond the Frontier');
  root.innerHTML = `<div class="flight" tabindex="0" aria-label="Drag to orbit. Scroll or pinch to zoom."></div>
    <header><div><small>BEYOND THE FRONTIER · FICTION</small><strong>Charting…</strong></div><button data-act="exit">Return ×</button></header>
    <div class="targets"></div>
    <footer><div aria-live="polite"><small></small><p>Receiving the first signal…</p></div>
    <nav><button data-act="prev" aria-label="Previous sector">‹</button><button data-act="action">Fly to dock</button>
    <button data-act="next" aria-label="Next sector">›</button></nav></footer>`;
  const $ = sel => root.querySelector(sel);
  const title = $('strong'), msg = $('p'), status = $('footer small'), action = $('[data-act=action]');
  const view = $('.flight');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(54,1,.04,1800);
  camera.position.set(0,0,45);
  scene.background = new T.Color(0x030615);
  const orbit = new OrbitControls(camera,view);
  orbit.enablePan = false; orbit.minDistance = 3; orbit.maxDistance = 85;
  const rig = new T.Group();
  scene.add(rig);
  const sun = new T.DirectionalLight(0xffe6c6,3.8);
  sun.position.set(-5,7,4);
  scene.add(sun,new T.HemisphereLight(0x97d8ff,0x56326e,1.8));
  const glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const ctx = glow.getContext('2d'), gradient = ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [p,c] of [[0,'#fff'],[.065,'#fff'],[.17,'#ffffff88'],[.44,'#ffffff24'],[1,'#ffffff00']]) gradient.addColorStop(p,c);
  ctx.fillStyle = gradient; ctx.fillRect(0,0,128,128);
  const map = new T.CanvasTexture(glow);
  function flare(parent, color, size, pos) {
    const s = new T.Sprite(new T.SpriteMaterial({map,color,blending:T.AdditiveBlending,depthWrite:false}));
    s.scale.setScalar(size); s.position.copy(pos); parent.add(s);
    return s;
  }
  const star = flare(scene,0xffbb76,125,V(-72,32,-430));
  const stone = new T.MeshStandardMaterial({ color:0x73859d,metalness:.4,roughness:.65 });
  const panels = new T.MeshStandardMaterial({ color:0xe8cda3,metalness:.3 });
  const metal = new T.BoxGeometry();
  const ribs = new T.InstancedMesh(metal,stone,600), caps = new T.InstancedMesh(metal,panels,600);
  rig.add(ribs,caps);
  const world = new T.Mesh(new T.SphereGeometry(3.2,64,40),new T.MeshStandardMaterial({color:0x245386,roughness:.9}));
  // Cloud belts in spherical coordinates. The two longitude edges meet.
  const pixels = new Uint8Array(512*256*4);
  const clouds = new T.DataTexture(pixels,512,256);
  clouds.magFilter=T.LinearFilter;
  clouds.minFilter=T.LinearMipmapLinearFilter; clouds.generateMipmaps=true;
  clouds.wrapS=T.RepeatWrapping;
  world.material.map=clouds;
  function paint(seed) {
    const rand=randomStream(seed);
    for(let i=0;i<512*256;i++){
      const a=i%512*Math.PI/256, b=Math.floor(i/512)/256;
      const lat=b+.017*Math.sin(a*3+12*b)+.007*Math.cos(a*7-34*b)+.004*Math.sin(13*a+112*b);
      const n=.52+.19*Math.sin(58*lat)+.12*Math.cos(135*lat+a)+.08*Math.sin(340*lat+4*a)+.08*rand();
      const c=Math.min(255,Math.round(265*n*n+28));
      pixels.set([c,c,Math.min(255,c+25),255],4*i);
    }
    clouds.needsUpdate=true;
  }
  rig.add(world);
  const air = new T.Mesh(new T.SphereGeometry(3.37,48,32), new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`varying float edge;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);edge=pow(1.-max(0.,dot(normalMatrix*normal,normalize(-p.xyz))),3.);
      gl_Position=projectionMatrix*p;}`,
    fragmentShader:'varying float edge;void main(){gl_FragColor=vec4(.15,.7,1.,edge);}'
  }));
  rig.add(air);
  const debris = new T.InstancedMesh(metal,stone,450);
  rig.add(debris);
  const markers = sites.map((name,i)=>{
    const a = i*2*Math.PI/3 + .02, point=V(9*Math.cos(a),9*Math.sin(a),0);
    point.z=1.35;
    const beacon = flare(rig,0xffbd63,4,point);
    const antenna = new T.Mesh(new T.OctahedronGeometry(.54),panels);
    antenna.position.copy(point); rig.add(antenna);
    const button = document.createElement('button');
    button.textContent = name; button.dataset.act = String(i); $('.targets').append(button);
    return { point, beacon, button };
  });
  const beam = new T.Mesh(new T.TorusGeometry(9,.055,8,180),new T.MeshBasicMaterial({color:0x80faff}));
  rig.add(beam);
  const pulse = new T.Mesh(new T.RingGeometry(.97,1,80),new T.MeshBasicMaterial({
    side:T.DoubleSide,color:0x8ffaff,transparent:true,depthWrite:false,blending:T.AdditiveBlending }));
  scene.add(pulse);
  const stars = new T.Points(new T.BufferGeometry(),new T.PointsMaterial({
    map,vertexColors:true,size:3.5,depthWrite:false,transparent:true,blending:T.AdditiveBlending }));
  scene.add(stars);
  let reviewing=false;
  let current, worker, flight, active = -1, found, clock = 0, scan = -10, busy = true;
  const origin = V(0,0,0), temp = new T.Object3D();
  function frameRing(core) {
    const rand = randomStream(core.seed);
    rig.rotation.set(.28+rand()*.45,rand()*.6-.3,rand()*.5-.25);
    world.material.color.setHSL(core.hue,.55,.57); paint(core.seed);
    star.material.color.setHSL((core.hue+.45)%1,.86,.75);
    let count=0;
    for(let i=0;i<180;i++) {
      const a=i*Math.PI/90;
      if (Math.cos(a*3+core.hue*6)>.81 || rand()<.09) continue;
      for(let j=-1;j<=1;j++){
        temp.position.set(9*Math.cos(a),9*Math.sin(a),j*.61);
        temp.rotation.set(0,0,a);
        temp.scale.set(.55+rand()*.65,.29,.55); temp.updateMatrix(); ribs.setMatrixAt(count,temp.matrix);
        temp.position.multiplyScalar(1.075); temp.scale.set(.08,.27,.54); temp.updateMatrix(); caps.setMatrixAt(count++,temp.matrix);
      }
    }
    for (const mesh of [ribs,caps]) { mesh.count=count; mesh.instanceMatrix.needsUpdate=true; mesh.computeBoundingSphere(); }
    for(let i=0;i<debris.count;i++){
      const a=rand()*6.28, r=8+rand()*5;
      temp.position.set(Math.cos(a)*r,Math.sin(a)*r,(rand()-.5)*5);
      temp.rotation.set(rand()*6,rand()*6,rand()*6);temp.scale.set(rand()*.35,rand()*.25,rand()*.47);
      temp.updateMatrix();debris.setMatrixAt(i,temp.matrix);
    }
    debris.instanceMatrix.needsUpdate=true; debris.computeBoundingSphere();
    rig.updateMatrixWorld(true);
  }
  const point = i => markers[i].point.clone().applyMatrix4(rig.matrixWorld);
  const overview = () => V(0,1,Math.max(31,26/camera.aspect));
  function fly(i) {
    active=i;
    const target=i<0 ? origin : point(i);
    const to=i<0 ? overview() : target.clone().multiplyScalar(1.22).add(V(0,1,5));
    flight={start:clock,from:camera.position.clone(),focus:orbit.target.clone(),to,target};
    orbit.enabled=false;
    action.disabled=true;
    msg.textContent=i<0 ? 'Drag to orbit · pinch or scroll to zoom. Pick a signal to approach.' : 'Approaching ' + sites[i] + '…';
    status.textContent='Fictional sector · '+found.size+'/3 records';
  }
  function arrived() {
    flight=null; orbit.enabled=true; action.disabled=false;
    reviewing=found.has(active);
    view.focus();
    if(active<0) {
      action.textContent=found.size===3?'Next sector':'Fly to '+sites.find((_,i)=>!found.has(i));
      if(found.size===3) msg.textContent=records[current.core.ending][3];
    } else {
      action.textContent=found.has(active)?'Overview':'Scan '+sites[active];
      msg.textContent=found.has(active)?records[current.core.ending][active+1]:'Signal locked. Scan the wreckage.';
    }
  }
  function decode() {
    found.add(active); scan=clock; pulse.position.copy(point(active));
    markers[active].beacon.material.color.setHex(0x60ffee);
    markers[active].button.textContent='✓ '+sites[active];
    beam.visible=found.size===3;
    status.textContent=found.size+'/3 records · '+records[current.core.ending][0];
    msg.textContent=records[current.core.ending][active+1];
    action.textContent=beam.visible?'Reveal ring':'Next signal';
    view.focus();
  }
  function load(x) {
    busy=true; orbit.enabled=false; flight=null; action.disabled=true;
    title.textContent='Charting sector '+x+'…';
    worker?.terminate();
    let job;
    try {
      job=worker=new Worker(new URL('./frontier-worker.js',import.meta.url),{type:'module'});
    } catch {
      msg.textContent='Sector unavailable. Return and try again.';
      return;
    }
    job.onerror=()=>{ if(job===worker) msg.textContent='Sector unavailable. Return and try again.'; };
    job.onmessage=({data})=>{
      if(job!==worker)return;
      job.terminate(); worker=null;
      current=data; busy=false; found=new Set(); scan=-10;
      stars.geometry.dispose(); stars.geometry=new T.BufferGeometry();
      stars.geometry.setAttribute('position',new T.BufferAttribute(data.positions,3));
      stars.geometry.setAttribute('color',new T.BufferAttribute(data.colors,3));
      frameRing(data.core); beam.visible=false;
      title.textContent=data.core.name+' · Lost ring';
      for(const [i,m] of markers.entries()){m.beacon.material.color.setHex(0xffbd63);m.button.textContent=sites[i];}
      camera.position.copy(overview()).multiplyScalar(1.8);orbit.target.copy(origin);fly(-1);
      $('[data-act=prev]').disabled=x<=-999999; $('[data-act=next]').disabled=x>=999999;
    };
    job.postMessage({x,low});
  }
  function act(key) {
    if(key==='exit') {exit();return;}
    if(busy)return;
    if(key==='next'||key==='prev') {
      const x=current.x+(key==='next'?1:-1);
      if(Math.abs(x)<=999999) load(x);
    } else if(key==='action'&&!flight) {
      if(active>=0&&!found.has(active)) decode();
      else if(reviewing || (active>=0&&found.size===3)) fly(-1);
      else if(found.size===3) load(current.x===999999?current.x-1:current.x+1);
      else fly(sites.findIndex((_,i)=>!found.has(i)));
    } else if(/^[012]$/.test(key)) fly(+key);
  }
  root.onclick=e=>{if(e.target.dataset.act)act(e.target.dataset.act);};
  function keys(e) {
    if(e.ctrlKey||e.metaKey||e.altKey){e.stopImmediatePropagation();return;}
    e.stopImmediatePropagation();
    if(e.key==='Escape'){ e.preventDefault(); act('exit'); return; }
    if(e.code==='Space'||e.code==='Enter'){
      e.preventDefault();
      if(!e.repeat)act(e.target.dataset?.act||'action');
    }
    if(!flight && !busy && (e.code==='KeyW'||e.code==='KeyS')) {
      camera.position.sub(orbit.target).multiplyScalar(e.code==='KeyW' ? .9 : 1.1).add(orbit.target);
      orbit.update();
    }
    if(e.key==='ArrowRight')act('next');
    if(e.key==='ArrowLeft')act('prev');
  }
  document.body.append(root);
  root.showModal();
  root.oncancel=e=>{e.preventDefault();exit();};
  renderer.domElement.classList.add('expedition-canvas');
  document.body.classList.add('expedition-active');
  window.addEventListener('keydown',keys,true);
  view.focus();
  function resize(){
    camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  }
  resize(); load(0);
  return {
    render(dt){
      clock+=dt;
      if(camera.aspect!==innerWidth/innerHeight)resize();
      if(!current)return;
      world.rotation.y=clock*.025;
      if(flight){
        const t=Math.min(1,(clock-flight.start)/1.65), f=t*t*(3-2*t);
        camera.position.lerpVectors(flight.from,flight.to,f);
        orbit.target.lerpVectors(flight.focus,flight.target,f);
        camera.lookAt(orbit.target);
        if(t===1)arrived();
      }else orbit.update();
      const f=clock-scan;
      pulse.visible=f<1.6;
      if(pulse.visible){pulse.lookAt(camera.position);pulse.scale.setScalar(.2+f*7);pulse.material.opacity=1-f/1.6;}
      renderer.render(scene,camera);
      ship.render(renderer,camera.aspect,dt,true,!!flight,0,null,true);
      for(const [i,m] of markers.entries()){
        const v=point(i).project(camera);
        m.button.hidden=busy||!!flight||active>=0||v.z>1||v.z< -1;
        m.button.style.left=(50+v.x*50)+'%';m.button.style.top=(50-v.y*50)+'%';
        m.beacon.scale.setScalar(3.7+.6*Math.sin(clock*3+i));
      }
    },
    close(){
      worker?.terminate(); worker=null; orbit.dispose();
      window.removeEventListener('keydown',keys,true);
      document.body.classList.remove('expedition-active');
      renderer.domElement.classList.remove('expedition-canvas'); root.close(); root.remove();
      const assets=new Set([map,clouds]);
      scene.traverse(o=>{if(o.geometry&&!o.isSprite)assets.add(o.geometry);if(o.material)assets.add(o.material);if(o.isInstancedMesh)o.dispose();});
      for(const a of assets)a.dispose();
    }
  };
}
