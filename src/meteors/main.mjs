import { showers } from './catalog.mjs';
import { DAY, DEG, earthAt, horizontal, referenceUTC, streamOrbit, wrap } from './model.mjs';

const $ = id => document.getElementById(id);
const canvas = $('meteor-canvas'), ctx = canvas.getContext('2d');
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const modes = ['orbit','earth','sky'];
const byId = new Map(showers.map(s => [s.id,s]));
const param = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fmt = new Intl.DateTimeFormat('en',{month:'short',day:'numeric',timeZone:'UTC'});
const initial = () => ({yaw:-0.65,pitch:0.66,zoom:1});
let mode = modes.includes(param.get('view')) ? param.get('view') : 'orbit';
let shower, orbit, cloud, camera = initial(), offset=0, playing=false, clock=0, observerUTC, previous, frameId=0;
let width=0,height=0,pixel=1, activeDrag;

const urlFor = id => 'https://www.meteorshowers.org/view/iau-' + id;
const iso = ms => new Date(ms).toISOString().slice(0,16);
const closeLight = '#c9e6ff';
const noise = (i,j) => {const a=Math.sin(i*127.1+j*311.7)*43758.5453;return a-Math.floor(a);};
const planets = [[0.387,'Mercury'],[0.723,'Venus'],[1,'Earth'],[1.524,'Mars'],[5.203,'Jupiter'],[9.537,'Saturn'],[19.191,'Uranus'],[30.069,'Neptune']];
const circles = planets.map(([r])=>Array.from({length:97},(_,i)=>earthAt(i/96*Math.PI*2).map(x=>r*x)));

function encode() {
  const u=new URL(location.href);
  u.searchParams.set('iau',shower.id);
  u.searchParams.set('view',mode);
  if(location.protocol!=='file:') history.replaceState(null,'',u.href);
}

function selectShower(next, sync = true) {
  shower=next; orbit=streamOrbit(next); offset=0; clock=0; playing=false;
  observerUTC=referenceUTC(next)+23*3600000;
  $('observer-time').value=iso(observerUTC);
  $('shower').value=next.id;
  $('iau').value=String(next.id).padStart(3,'0');
  $('lookup-status').textContent='';
  $('unknown-iau').hidden=true;
  $('shower-name').textContent=next.name;
  $('shower-meta').textContent='IAU '+String(next.id).padStart(3,'0')+' '+next.code+' · '+next.activity+' · '+next.speed+' km/s';
  $('cams-link').href=urlFor(next.id);
  // Deterministic illustrative dispersion around the nominal stream.
  cloud=Array.from({length:1500},(_,i)=>[noise(i,5),noise(i,3)-.5,noise(i,7)-.5,noise(i,9)-.5,noise(i,1)]);
  if(sync) encode();
  syncUI(); invalidate();
}

function setMode(next, sync = true) {
  mode=next; camera=initial(); previous=undefined; playing=false;
  document.body.dataset.sky='meteor-'+mode;
  $('observer').hidden=mode!=='sky';
  $('zoom-controls').hidden=mode==='sky';
  $('timeline').hidden=mode==='sky';
  $('canvas-help').hidden=mode==='sky';
  for(const b of modeButtons) b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  if(sync) encode();
  syncUI(); invalidate();
}

function position() {
  const value = (id, fallback, min, max) => {
    const n=$(id).valueAsNumber;
    return Number.isFinite(n) ? Math.min(max,Math.max(min,n)) : fallback;
  };
  return [value('latitude',49.7878,-90,90),value('longitude',9.9361,-180,180)];
}

function syncUI() {
  $('play').textContent=playing?'Pause':'Play';
  $('day-offset').value=offset;
  $('offset-value').textContent=(offset>0?'+':'')+offset.toFixed(1)+' d';
  if(mode==='sky') {
    const h=horizontal(shower.ra,shower.dec,...position(),observerUTC+clock*120000);
    const newStatus='Radiant '+Math.round(Math.abs(h.alt))+'° '+(h.alt>=0?'above':'below')+' horizon · azimuth '+Math.round(h.az)+'°';
    if($('scene-status').textContent!==newStatus) $('scene-status').textContent=newStatus;
  } else {
    const newStatus=fmt.format(referenceUTC(shower)+offset*DAY)+' · 2026 calendar reference · nominal stream at '+shower.lon+'° solar longitude';
    if($('scene-status').textContent!==newStatus) $('scene-status').textContent=newStatus;
  }
}

function resize() {
  const box=canvas.getBoundingClientRect();
  width=box.width; height=box.height; pixel=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.max(1,Math.floor(width*pixel));
  canvas.height=Math.max(1,Math.floor(height*pixel)); invalidate();
}

function center() {
  return [width*(width>850?.41:.50),height*(width<=720?.65:.54)];
}
function line(points,color,weight=1) {
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke();
}
function dot(x,y,r,color) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
}
function label(text,x,y,color=closeLight) {
  ctx.font='12px system-ui';ctx.textAlign='left';ctx.fillStyle=color;ctx.fillText(text,x,y);
}

function drawOrbit() {
  const [cx,cy]=center();
  const earth=earthAt((shower.lon+180+offset*360/365.2422)*DEG);
  const target=mode==='earth'?earth:[0,0,0];
  const cyaw=Math.cos(camera.yaw),syaw=Math.sin(camera.yaw),cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);
  const unit=Math.min(width,height)*(mode==='earth'?.44:.27)*camera.zoom;
  const soften=r=>mode==='earth'?r/(1+.38*r):Math.asinh(r*1.35)/1.35;
  function project(p) {
    const x=p[0]-target[0],y=p[1]-target[1],z=p[2]-target[2],r=Math.hypot(x,y,z);
    const q=r?soften(r)/r:1;
    const a=cyaw*x-syaw*y,b=syaw*x+cyaw*y;
    return [cx+unit*a*q,cy+unit*(b*sp-z*cp)*q];
  }
  for(const [i,[r,name]] of planets.entries()) {
    if(mode==='earth'&&r>2 || mode==='orbit'&&r>10&&camera.zoom>1.3) continue;
    line(circles[i].map(project),r===1?'#70b5ee85':'#718cb944',r===1?1.1:.7);
    if(mode==='orbit'&&i<6) {
      const [x,y]=project(earthAt(i*1.72+0.3).map(v=>v*r));
      if(x>=0&&x<width&&y>115&&y<height-10) label(name+' orbit',x+4,y,'#b9c9de88');
    }
  }
  const stream=Array.from({length:250},(_,i)=>project(orbit.at((2*i/249-1)*orbit.maxAngle)));
  line(stream,'#a69bff97',1.25);
  for(const [phase,jx,jy,jz,bright] of cloud) {
    const angle=(2*wrap(phase+clock*(.023+.008*bright),1)-1)*orbit.maxAngle;
    const p=orbit.at(angle);
    const jitter=mode==='earth'?.10:.17;
    const [x,y]=project([p[0]+jx*jitter,p[1]+jy*jitter,p[2]+jz*jitter]);
    if(x>0 && x<width && y>0 && y<height) dot(x,y,.6+bright*.85,'rgba(169,156,255,'+(.14+bright*.62)+')');
  }
  const [sx,sy]=project([0,0,0]);dot(sx,sy,7,'#ffcb71');label('Sun',sx+11,sy+4,'#ffe0a2');
  const [ex,ey]=project(earth);dot(ex,ey,mode==='earth'?7:5,'#77caff');label('Earth',ex+11,ey+4);
  const [px,py]=project(orbit.r);
  if(Math.abs(offset)>.05) {
    ctx.beginPath();ctx.arc(px,py,6,0,2*Math.PI);ctx.strokeStyle='#e6c6ff';ctx.stroke();
    if(Math.hypot(px-ex,py-ey)>24) label('Nominal encounter',px+9,py+4,'#e6c6ff');
  }
}

function drawSky() {
  const [cx,cy]=center(), radius=Math.min(width*.38,height*.25);
  const h=horizontal(shower.ra,shower.dec,...position(),observerUTC+clock*120000);
  function polar(az, altitude) {
    const angle=az*DEG, r=radius*(90-altitude)/90;
    return [cx+Math.sin(angle)*r,cy-Math.cos(angle)*r];
  }
  for(const r of [radius,radius*2/3,radius/3]) {
    ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.strokeStyle='#a8ccec42';ctx.lineWidth=1;ctx.stroke();
  }
  for(const [az,mark] of [[0,'N'],[90,'E'],[180,'S'],[270,'W']]) {
    const [x,y]=polar(az,-6);label(mark,x-4,y+4);
  }
  if(h.alt<0) {
    label('Radiant below the horizon',cx-78,cy,'#d9e7f8');return;
  }
  const [rx,ry]=polar(h.az,h.alt);
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,0,2*Math.PI);ctx.clip();
  // Lines diverge from the radiant; these do not represent a predicted rate.
  for(let i=0;i<18;i++) {
    const a=noise(i,14)*Math.PI*2, phase=wrap(noise(i,15)+clock*.52,1);
    const r=radius*(.18+phase*1.47), len=radius*(.045+noise(i,17)*.13);
    const dx=Math.cos(a),dy=Math.sin(a);
    const x=rx+dx*r,y=ry+dy*r,tx=x-dx*len,ty=y-dy*len;
    const grad=ctx.createLinearGradient(tx,ty,x,y);
    grad.addColorStop(0,'#a6cafe00');grad.addColorStop(1,'#e2edffe6');
    line([[tx,ty],[x,y]],grad,1.3);
  }
  ctx.restore();
  dot(rx,ry,5,'#c7d8ff');label('Radiant',rx+9,ry-8);
}

function invalidate() { if(!frameId) frameId=requestAnimationFrame(draw); }
function draw(time) {
  frameId=0;
  const dt=previous===undefined?0:Math.min(.08,(time-previous)/1000);
  previous=playing?time:undefined;
  if(playing) {
    clock+=dt;
    if(mode!=='sky') offset=wrap(offset+dt*2+30,60)-30;
    syncUI();
  }
  ctx.setTransform(pixel,0,0,pixel,0,0);
  ctx.clearRect(0,0,width,height);
  if(mode==='sky') drawSky(); else drawOrbit();
  if(playing) invalidate();
}
function shift(dx,dy) {
  camera.yaw+=dx;camera.pitch=Math.min(1.48,Math.max(-1.48,camera.pitch+dy));invalidate();
}
function zoom(f) {camera.zoom=Math.max(.43,Math.min(4,camera.zoom*f));invalidate();}

for(const s of [...showers].sort((a,b)=>a.name.localeCompare(b.name))) {
  $('shower').add(new Option(s.name+' · '+s.code,s.id));
}
$('shower').addEventListener('change',()=>selectShower(byId.get(+$('shower').value)));
$('lookup').addEventListener('submit',event=>{
  event.preventDefault();
  const id=+$('iau').value;
  if(byId.has(id)) {selectShower(byId.get(id)); $('lookup-status').textContent='Loaded '+shower.name+'.';return;}
  $('lookup-status').textContent='IAU '+id+' is not in this local catalog.';
  $('unknown-iau').href=urlFor(id);$('unknown-iau').hidden=false;
});
for(const button of modeButtons) button.addEventListener('click',()=>setMode(button.dataset.mode));
$('day-offset').addEventListener('input',event=>{offset=+event.target.value;playing=false;syncUI();invalidate();});
// Moving the observer keeps the elapsed observation time; only a new start time restarts it.
for(const id of ['latitude','longitude']) $(id).addEventListener('input',()=>{syncUI();invalidate();});
$('observer-time').addEventListener('input',()=>{
  const t=Date.parse($('observer-time').value+'Z');
  if(Number.isFinite(t)) observerUTC=t;
  clock=0; syncUI();invalidate();
});
$('zoom-in').addEventListener('click',()=>zoom(1.15));
$('zoom-out').addEventListener('click',()=>zoom(1/1.15));
$('play').addEventListener('click',()=>{playing=!playing;previous=undefined;syncUI();invalidate();});
$('reset').addEventListener('click',()=>{
  camera=initial();offset=0;clock=0;playing=false;previous=undefined;
  observerUTC=referenceUTC(shower)+23*3600000;
  $('observer-time').value=iso(observerUTC);syncUI();invalidate();
});
canvas.addEventListener('pointerdown',e=>{
  if(mode==='sky'||activeDrag||e.button!==0) return;
  activeDrag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(activeDrag?.id!==e.pointerId) return;
  shift((e.clientX-activeDrag.x)*.007,(e.clientY-activeDrag.y)*.007);
  activeDrag={id:e.pointerId,x:e.clientX,y:e.clientY};
});
for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,e=>{if(activeDrag?.id===e.pointerId)activeDrag=undefined;});
canvas.addEventListener('wheel',e=>{if(mode==='sky'||innerWidth<=720) return; e.preventDefault();zoom(Math.exp(-e.deltaY*.0012));},{passive:false});
canvas.addEventListener('keydown',e=>{
  if(mode==='sky') return;
  const arrows={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]};
  if(arrows[e.key]) shift(...arrows[e.key]);
  else if(e.key==='+'||e.key==='=') zoom(1.15);
  else if(e.key==='-') zoom(1/1.15);
  else return;
  e.preventDefault();
});
reducedMotion.addEventListener('change',e=>{if(e.matches) {playing=false;syncUI();invalidate();}});
selectShower(byId.get(+param.get('iau'))??byId.get(4),false);
setMode(mode,false);
new ResizeObserver(resize).observe(canvas);
