// The Earth of another history, seen from space (src/galaxy/histories.js). Invented, all of it: colours, cities, rings.
// It takes the place of the Earth's globe while the ship is there. While one is only looking, the picture is cut in two:
// this history on the left, the other one on the right, with a glowing seam between them.
//
// One globe, one ring, a few lifts and some lights. Nothing of it is there until it is first opened.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';

const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOG_F = '#include <logdepthbuf_pars_fragment>\n';
const KIND = { home: 0, elder: 1, purple: 2, snow: 3, saur: 4, garden: 5, last: 6 };
const SHELL = 1.014;                      // while choosing, it lies over the globe and its clouds (1.012)
const RING = [1.62, 1.8];                 // radii of the Earth. A real one would be at 6.6; this one is there to be seen
const AIR = { elder: [1, 0.72, 0.3], purple: [0.85, 0.4, 1], snow: [0.55, 0.85, 1], saur: [0.35, 1, 0.6], garden: [0.5, 0.8, 1], last: [1, 0.42, 0.3] };

// a point of the scene lies on the right (B) or on the left (A) of the seam
const SIDE = /* glsl */ `
uniform vec3 uCentre; uniform vec3 uRight; uniform float uR; uniform float uCut; uniform float uTime;
uniform vec4 uP[2]; uniform vec4 uQ[2]; uniform vec4 uS[2];   // molten life green tech | space ruins ice dry | since kind real -
float seam(vec3 w){ vec3 d=(w-uCentre)/uR; return dot(d,uRight)-uCut+0.03*sin(d.y*17.0+uTime*1.7)+0.02*sin(d.y*41.0-uTime*2.9); }
bool is(float k,float n){ return abs(k-n)<0.5; }
float hash(vec3 p){ p=fract(p*0.3183099+vec3(0.71,0.113,0.419)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }`;

const GLOBE_V = `${LOG_V} varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vU;
  void main(){ vP=position; vU=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz;
    gl_Position=projectionMatrix*viewMatrix*w;
    #include <logdepthbuf_vertex>
  }`;
const GLOBE_F = `${LOG_F} ${NOISE_GLSL} ${SIDE}
uniform sampler2D uMap; uniform vec3 uSun; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vU;
#ifdef LOW
#define OCT 3
#else
#define OCT 5
#endif
// windows and streets: bright cells on a grid that fades out before it is finer than a pixel
float cells(vec3 p,float f,float share){ vec3 q=p*f,c=floor(q),d=fract(q)-0.5; float on=step(1.0-share,hash(c)); float px=length(fwidth(q));
  return mix(on*smoothstep(0.55,0.1,length(d))*2.2,share*0.6,smoothstep(0.35,1.1,px)); }
void main(){
  #include <logdepthbuf_fragment>
  float s=seam(vW); int k=s>0.0?1:0; vec4 P=uP[k],Q=uQ[k],S=uS[k];
  float glow=abs(uCut)<1.3?exp(-abs(s)*42.0):0.0;
  if(S.z>0.5&&glow<0.02) discard;                      // our own Earth: the real globe below is the picture
  float kind=S.y,since=S.x; vec3 p=normalize(vP),N=normalize(vN),V=normalize(cameraPosition-vW);
  vec4 map=texture2D(uMap,vU); float water=1.0-smoothstep(0.42,0.7,map.a),lum=dot(map.rgb,vec3(0.3,0.6,0.1));
  float n=fbm(p*3.1+7.0,OCT),m=fbm(p*9.0-3.0,OCT),lat=abs(p.y),fine=snoise(p*46.0);
  // seas that dry up leave their deep parts
  float wet=water*(1.0-Q.w*smoothstep(-0.55,0.25,n+0.25*m+(Q.w-0.6)));
  vec3 rock=mix(vec3(0.16,0.075,0.035),vec3(0.42,0.24,0.12),clamp(0.5+0.5*m+0.3*n,0.0,1.0))*(0.8+0.2*fine);
  vec3 land=mix(rock,map.rgb,P.z);
  vec3 sea=mix(mix(vec3(0.05,0.07,0.09),vec3(0.015,0.11,0.075),P.y)*(1.0+0.5*m),map.rgb,P.z);
  float cloud=smoothstep(0.08,0.62,fbm(p*vec3(2.2,4.4,2.2)+vec3(uTime*0.006,0.0,uTime*0.004)+0.35*m,OCT)),glint=1.0; vec3 cloudC=vec3(0.92),light=vec3(0.0);
  vec3 L1=vec3(1.0,0.72,0.35),L2=L1; float streets=0.0;
  if(is(kind,1.0)){                                      // the early ones: a planet that is one old city
    float plate=smoothstep(0.02,0.0,abs(snoise(p*7.0))-0.01)+smoothstep(0.05,0.0,abs(snoise(p*19.0))-0.02)*0.6;
    land=mix(land,mix(vec3(0.15,0.085,0.035),vec3(0.75,0.48,0.14),clamp(0.4+0.7*m+0.3*fine,0.0,1.0)),since*(0.35+0.6*max(P.w,Q.y)));
    sea=mix(sea,mix(vec3(0.0,0.09,0.13),vec3(0.0,0.42,0.42),smoothstep(-0.2,0.7,m)),since); cloud*=0.45; cloudC=vec3(1.0,0.86,0.62);
    L1=vec3(1.0,0.7,0.2); L2=vec3(0.2,1.0,0.9); streets=plate; 
  } else if(is(kind,2.0)){                               // purple: microbes with another green
    float bloom=smoothstep(-0.5,0.7,fbm(p*4.0+vec3(m,n,-m)*0.9,OCT));
    sea=mix(sea,mix(vec3(0.10,0.012,0.24),vec3(0.78,0.09,0.62),bloom),since*P.y); land=mix(land,mix(rock*1.3,vec3(0.72,0.30,0.12),0.35),since);
    land=mix(land,vec3(0.95,0.32,0.62),since*P.y*smoothstep(0.25,0.75,m)*0.7); cloudC=vec3(1.0,0.83,0.95); cloud*=0.7;
    light+=vec3(0.55,0.05,0.75)*bloom*bloom*wet*since*P.y*0.35;                       // the sea glows at night
  } else if(is(kind,4.0)){                               // dinosaurs, some time later
    land=mix(land,mix(vec3(0.01,0.16,0.045),vec3(0.38,0.62,0.05),smoothstep(-0.5,0.8,m+0.4*n)),since*0.85); land=mix(land,vec3(0.85,0.22,0.42),since*smoothstep(0.5,0.8,snoise(p*13.0))*0.65);
    sea=mix(sea,mix(vec3(0.0,0.07,0.16),vec3(0.0,0.45,0.40),smoothstep(0.1,0.8,n)),since*0.8); cloud*=0.75;
    L1=vec3(0.25,1.0,0.35); L2=vec3(1.0,0.2,0.75); streets=smoothstep(0.045,0.0,abs(snoise(p*11.0))-0.01);
  } else if(is(kind,5.0)){                               // the long summer
    land=mix(land,mix(vec3(0.05,0.24,0.05),vec3(0.80,0.55,0.10),smoothstep(-0.3,0.7,n)),since*0.75); land=mix(land,vec3(0.95,0.35,0.55),since*smoothstep(0.42,0.75,snoise(p*16.0+4.0))*0.75);
    sea=mix(sea,mix(vec3(0.0,0.10,0.26),vec3(0.03,0.55,0.62),smoothstep(0.0,0.8,m+0.3)),since*0.75); cloud*=0.6;
    L1=vec3(1.0,0.62,0.25); L2=vec3(0.35,0.75,1.0); streets=smoothstep(0.03,0.0,abs(snoise(p*9.0))-0.005);
  } else if(is(kind,6.0)){                               // the last light
    vec3 salt=mix(vec3(0.62,0.50,0.42),vec3(0.86,0.80,0.72),clamp(0.5+m,0.0,1.0));
    land=mix(land,mix(vec3(0.30,0.09,0.035),vec3(0.66,0.30,0.12),clamp(0.5+0.7*m,0.0,1.0)),Q.w); if(water>0.5) land=mix(land,salt,Q.w*0.8);
    sea=mix(sea,vec3(0.10,0.13,0.07),Q.w); cloud*=1.0-0.6*Q.w; cloudC=vec3(0.95,0.75,0.6); L1=vec3(1.0,0.30,0.08); L2=vec3(1.0,0.75,0.35);
  }
  vec3 c=mix(land,sea,wet); c=mix(c,vec3(0.9,0.94,0.97),P.z*(1.0-Q.w)*smoothstep(0.55,0.8,lum));   // the polar caps as they are
  if(Q.z>0.0){                                          // ice from the poles to the equator, with blue cracks
    float edge=smoothstep(-0.05,0.10,lat+0.16*n-(1.0-1.12*Q.z)),crack=smoothstep(0.045,0.0,abs(snoise(p*8.0+0.4*n)))+0.6*smoothstep(0.05,0.0,abs(snoise(p*21.0)));
    vec3 ice=mix(vec3(0.62,0.78,0.92),vec3(0.95,0.98,1.0),clamp(0.55+0.6*m,0.0,1.0)); ice=mix(ice,vec3(0.02,0.42,0.72),clamp(crack,0.0,1.0)*0.75*mix(0.35,1.0,water));
    c=mix(c,ice,edge); wet*=1.0-0.7*edge; light+=vec3(0.0,0.35,0.5)*crack*edge*water*P.y*0.35; cloud*=1.0-0.45*Q.z;
  }
  // cities: thick near the coast, along the streets, two colours
  float town=smoothstep(0.05,0.75,0.45+0.6*n+0.35*m)*(1.0-wet)*smoothstep(0.93,0.7,lat+0.1*n);
  if(is(kind,1.0)) town=max(town,0.8*(1.0-wet)+wet*smoothstep(-0.1,0.5,m+0.3*n)*0.8);     // some build on the water
  if(is(kind,4.0)||is(kind,5.0)) town=max(town,wet*smoothstep(0.35,0.6,m+0.3*n)*0.8);
  float on=max(P.w*(kind<0.5?0.0:1.0),0.0); if(is(kind,6.0)) on*=smoothstep(0.0,0.12,1.0-since*1.05-hash(floor(p*9.0))*0.75+0.35)*(0.75+0.25*sin(uTime*(3.0+9.0*hash(floor(p*60.0)))));
  vec3 lamp=mix(L1,L2,smoothstep(-0.15,0.35,snoise(p*5.0)));
  light+=lamp*on*town*(1.7*cells(p,130.0,0.34)+1.5*cells(p,52.0,0.14)+2.0*streets+0.05);
  c=mix(c,cloudC,cloud*(1.0-P.x)*0.85); light*=1.0-0.7*cloud;
  // day, night, the glitter of the Sun on the water
  float nl=dot(N,uSun),day=smoothstep(-0.08,0.25,nl)*(0.12+0.95*max(nl,0.0)); vec3 dusk=mix(vec3(1.0,0.5,0.25),vec3(1.0),smoothstep(-0.02,0.35,nl));
  vec3 o=c*day*dusk*1.15+c*(0.012+0.2*smoothstep(1.6,0.4,abs(uCut))*(1.0-day));    // while comparing, the night is not quite dark
  o+=vec3(1.0,0.9,0.75)*pow(max(dot(N,normalize(uSun+V)),0.0),90.0)*wet*(1.0-cloud)*0.7*step(0.0,nl);
  o+=light*mix(1.5,0.12,smoothstep(-0.12,0.18,nl));
  if(P.x>0.0){ float lava=smoothstep(0.24,0.0,abs(fbm(p*5.0+vec3(0.0,uTime*0.01,0.0),OCT))); o=mix(o,vec3(0.02,0.012,0.01)*(0.3+day)+vec3(1.0,0.24,0.03)*lava*1.5+vec3(1.0,0.75,0.2)*pow(lava,6.0),P.x); }
  if(S.z>0.5) o=vec3(0.0);
  gl_FragColor=vec4(o+vec3(0.85,0.55,1.0)*glow*1.6,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RING_F = `${LOG_F} ${SIDE} uniform vec3 uSun; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vU;
void main(){
  #include <logdepthbuf_fragment>
  int k=seam(vW)>0.0?1:0; vec4 Q=uQ[k]; float kind=uS[k].y,there=max(Q.x,Q.y); if(there<0.01) discard;
  float r=(length(vP.xy)-${RING[0].toFixed(2)})/${(RING[1] - RING[0]).toFixed(2)},a=atan(vP.y,vP.x)/6.2831853+0.5,seg=floor(a*96.0),f=fract(a*96.0),h=hash(vec3(seg,3.0,kind));
  if(h>there*1.02) discard;                               // it is built, and falls apart, piece by piece
  if(Q.y>0.01&&(h>1.0-0.55*Q.y||hash(vec3(floor(a*700.0),floor(r*9.0),1.0))<0.3*Q.y)) discard;
  vec3 A=vec3(1.0,0.72,0.25),B=vec3(0.2,1.0,0.9); float band=0.0; vec3 hull=vec3(0.20,0.19,0.21);
  if(kind>3.5&&kind<4.5){ A=vec3(0.3,1.0,0.4); B=vec3(1.0,0.25,0.8); hull=vec3(0.06,0.12,0.09); }
  if(kind>4.5){ A=vec3(1.0,0.65,0.35); B=vec3(0.4,0.8,1.0); hull=vec3(0.75,0.74,0.70); }
  if(is(kind,1.0)){ hull=vec3(0.45,0.29,0.09); if(abs(r-0.36)<0.035||abs(r-0.7)<0.02) discard; } else if(r<0.22||r>0.78) discard;
  float frame=max(step(f,0.05),max(step(abs(r-0.25),0.02),step(abs(r-0.75),0.02)));
  if(kind>4.5&&frame<0.5) hull=mix(vec3(0.06,0.34,0.09),vec3(0.05,0.35,0.5),step(0.6,hash(vec3(seg,floor(r*4.0),2.0))));   // gardens and lakes under glass
  // daylight, except in the shadow of the planet
  vec3 d=vW-uCentre; float along=dot(d,uSun),off=length(d-uSun*along)/uR,shade=along<0.0?smoothstep(0.97,1.03,off):1.0;
  float px=fwidth(a*700.0),win=mix(step(0.62,hash(vec3(floor(a*1400.0),floor(r*24.0),kind))),0.38,smoothstep(0.3,1.0,px));
  float run=pow(fract(a*8.0-uTime*0.05*(1.0+floor(r*3.0))),24.0)+pow(fract(-a*6.0-uTime*0.04),24.0);
  vec3 lamp=mix(A,B,step(0.5,hash(vec3(floor(a*24.0),7.0,1.0)))),o=hull*(shade*abs(dot(normalize(vN),uSun))*1.3+shade*0.25+0.03)+(lamp*win*1.1*mix(1.0,0.45,shade)+A*run*1.6*step(abs(r-0.5),0.06)+B*frame*0.28)*Q.x;
  o+=vec3(1.0,0.16,0.03)*Q.y*step(0.93,hash(vec3(seg,floor(uTime*0.6+h*9.0),5.0)))*0.8;                                    // what is left smoulders
  gl_FragColor=vec4(o,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const LIFT_F = `${LOG_F} ${SIDE} varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec2 vU;
void main(){
  #include <logdepthbuf_fragment>
  int k=seam(vW)>0.0?1:0; float on=uQ[k].x; if(on<0.5) discard; float kind=uS[k].y,c=pow(fract(vU.y*2.0-uTime*0.12),18.0)+pow(fract(-vU.y*2.0-uTime*0.09+0.4),18.0);
  gl_FragColor=vec4((kind>3.5&&kind<4.5?vec3(0.4,1.0,0.6):vec3(1.0,0.8,0.5))*(0.22+2.0*c),1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ships: each on a circle of its own. a: radius, speed, phase, tilt; b: node, size
const SHIPS_V = `${LOG_V} ${SIDE} attribute vec4 a; attribute vec2 b; uniform float uPx; varying float vOn; varying vec3 vC;
void main(){ float t=a.z+uTime*a.y; vec3 p=vec3(cos(t),0.0,sin(t))*a.x; float c=cos(a.w),s=sin(a.w); p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); c=cos(b.x);s=sin(b.x); p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
  vec4 w=modelMatrix*vec4(p,1.0); int k=seam(w.xyz)>0.0?1:0; vOn=step(fract(a.z*7.31),uQ[k].x*0.9)*uQ[k].x; float kind=uS[k].y;
  vC=fract(a.z*3.7)<0.5?vec3(1.0,0.85,0.6):(kind>3.5&&kind<4.5?vec3(1.0,0.3,0.85):vec3(0.45,0.9,1.0));
  gl_Position=projectionMatrix*viewMatrix*w; gl_PointSize=vOn>0.0?uPx*b.y:0.0;
  #include <logdepthbuf_vertex>
}`;
const SHIPS_F = `${LOG_F} varying float vOn; varying vec3 vC; void main(){
  #include <logdepthbuf_fragment>
  if(vOn<=0.0) discard; float d=length(gl_PointCoord-0.5)*2.0; gl_FragColor=vec4(vC*exp(-d*d*5.0)*(1.0-smoothstep(0.8,1.0,d)),1.0); }`;

// earth: { group, tilt, mesh, clouds, atmo, def, spin } of system.js
export function createHistoryView({ earth, camera, LOW }) {
  const u = { uCentre: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uR: { value: 1 }, uCut: { value: 2 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(1, 0, 0) },
    uMap: { value: null }, uPx: { value: 3 }, uP: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uQ: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uS: { value: [new THREE.Vector4(), new THREE.Vector4()] } };
  const make = (vertexShader, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, defines: LOW ? { LOW: 1 } : {}, ...more });
  const turning = new THREE.Group(), all = new THREE.Group(); all.visible = false; all.add(turning); earth.tilt.add(all);
  const globe = new THREE.Mesh(earth.mesh.geometry, make(GLOBE_V, GLOBE_F)); globe.renderOrder = 2; turning.add(globe);
  const ring = new THREE.Mesh(new THREE.RingGeometry(RING[0], RING[1], LOW ? 128 : 256, 1), make(GLOBE_V, RING_F, { side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; turning.add(ring);
  const lifts = [0.1, 1.3, 2.2, 3.5, 4.4, 5.4].map((a) => {
    const g = new THREE.CylinderGeometry(0.0035, 0.0035, RING[0] + 0.05 - 0.99, 5, 1, true), l = new THREE.Mesh(g, make(GLOBE_V, LIFT_F));
    l.rotation.set(0, -a, -Math.PI / 2, 'YXZ'); l.position.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar((RING[0] + 0.05 + 0.99) / 2); turning.add(l); return l;
  });
  const n = LOW ? 160 : 420, A = new Float32Array(4 * n), B = new Float32Array(2 * n);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const r = 1.07 + 1.1 * rnd() ** 2; A.set([r, (rnd() < 0.5 ? -1 : 1) * 0.16 / r ** 1.5, rnd() * 6.2832, (rnd() - 0.5) * 2], 4 * i); B.set([rnd() * 6.2832, 0.6 + 1.1 * rnd() ** 3], 2 * i); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); sg.setAttribute('a', new THREE.BufferAttribute(A, 4)); sg.setAttribute('b', new THREE.BufferAttribute(B, 2));
  const ships = new THREE.Points(sg, make(SHIPS_V, SHIPS_F, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); ships.frustumCulled = false; ships.renderOrder = 4; all.add(ships);

  let looks = [null, null], cut = 2, goal = 2, showing = false;
  const air = new THREE.Vector3(), own = earth.atmo && new THREE.Vector3(...earth.def.atmo.color);
  function set(k, l) {
    looks[k] = l;
    u.uP.value[k].set(l?.molten ?? 0, l?.life ?? 1, l?.green ?? 1, l?.tech ?? 0); u.uQ.value[k].set(l?.space ?? 0, l?.ruins ?? 0, l?.ice ?? 0, l?.dry ?? 0); u.uS.value[k].set(l?.since ?? 0, KIND[l?.kind ?? 'home'], l ? 0 : 1, 0);
  }
  function give() { // the globe back to system.js
    showing = false; all.visible = false; if (own) earth.atmo.material.uniforms.uColor.value.copy(own);
  }
  return {
    // here, there: looks from lookOf(), null: our own Earth. half: both side by side
    show(here, there, half) { set(0, here); set(1, there); goal = half ? 0 : 2; if (!half) cut = 2; else if (!showing) cut = 1.4; showing = true; },
    // the seam runs across the globe, and what was on the right is everything
    sweep(there, still) { set(1, there); set(0, still ? there : looks[0]); if (still) { cut = goal = 2; } else { cut = Math.min(cut, 1.4); goal = -2.2; } showing = true; },
    hide: give,
    get on() { return showing; },
    // after layout(): here the globe is where it belongs
    update(dt, sun) {
      if (!showing) return;
      if (goal === 0) cut += (goal - cut) * (1 - Math.exp(-5 * dt));
      else if (goal < 0) { cut -= 2.4 * dt; if (cut <= -2) { set(0, looks[1]); cut = goal = 2; } }
      const parted = cut < 1.95, l = looks[1] && cut < 0.2 ? looks[1] : looks[0];
      if (!parted && !looks[0]) { give(); return; }
      if (!earth.group.visible || !earth.mesh.visible) { all.visible = false; return; }        // the Earth is gone, or the satellites have a globe of their own
      all.visible = true; u.uMap.value = earth.mesh.material.map; u.uTime.value = (u.uTime.value + dt) % 7200;
      turning.rotation.y = earth.spin; globe.scale.setScalar(parted ? SHELL : 1);
      if (!parted) { earth.mesh.visible = false; if (earth.clouds) earth.clouds.visible = false; }
      const both = looks[0] || looks[1], built = Math.max(...looks.map((x) => (x ? Math.max(x.space, x.ruins) : 0)));
      globe.visible = !!both && !!u.uMap.value; ring.visible = built > 0.01; ships.visible = built > 0.01; for (const x of lifts) x.visible = built > 0.01;
      u.uCentre.value.copy(earth.group.position); u.uR.value = earth.group.scale.x; u.uCut.value = cut; u.uRight.value.set(1, 0, 0).applyQuaternion(camera.quaternion); u.uSun.value.copy(sun).sub(earth.group.position).normalize();
      u.uPx.value = Math.min(9, Math.max(2.5, innerHeight * 0.011 * earth.group.scale.x * 3 / Math.max(camera.position.distanceTo(earth.group.position), 1e-9))) * Math.min(2, devicePixelRatio);
      if (own) { const c = AIR[l?.kind]; air.copy(own); if (c && l.since) air.lerp(new THREE.Vector3(...c), l.since); earth.atmo.material.uniforms.uColor.value.copy(air); }
    },
  };
}
