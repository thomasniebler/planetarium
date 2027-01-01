// Procedural planet textures, generated once on the GPU into equirectangular render targets.
// All patterns are sampled from 3D noise on the unit sphere, so there are no seams or pole pinching.
import * as THREE from 'three';

export const TEX = {
  mercury: 0, venus: 1, earth: 2, moon: 3, mars: 4, jupiter: 5, saturn: 6, uranus: 7, neptune: 8,
  io: 9, europa: 10, ganymede: 11, callisto: 12, titan: 13, icy: 14, grayrock: 15, triton: 16, darkrock: 17,
  // dwarf planets / trans-Neptunian objects
  pluto: 18, charon: 19, ceres: 20, eris: 21, makemake: 22, haumea: 23,
  // exoplanet classes
  exo_lava: 24, exo_desert: 25, exo_terran: 26, exo_ocean: 27, exo_ice: 28, exo_city: 29,
  exo_hotgas: 30, exo_gas: 31, exo_icegiant: 32, rocky_generic: 33,
};
const GAS = new Set(['venus', 'jupiter', 'saturn', 'uranus', 'neptune', 'titan', 'exo_hotgas', 'exo_gas', 'exo_icegiant']);

/* ---- Dwarf planets and exoplanet classes -------------------------------------------------------
 * Texture longitude convention: u = lon/360, u = 0.5 faces +x of the sphere geometry.
 * Dwarf planets (real look; uSeed only varies small-scale detail, uTint is ignored):
 *   pluto     New Horizons look: heart (Tombaugh Regio, Sputnik Planitia = left lobe with convection
 *             cells) centred at u = 0.5, lat +15; dark red Cthulhu belt west of it; bluish-grey north cap.
 *   charon    grey ice, dark red north polar Mordor Macula, equatorial chasm belt, craters.
 *   ceres     dark cratered; bright Occator faculae (lat 20, lon 239) and Ahuna Mons (lat -10, lon 316).
 *   eris      almost white.   makemake  red-brown/tan with bright methane patches.
 *   haumea    white crystalline ice, one dark red spot at u = 0.5 (caller scales the mesh to its shape).
 * Exoplanet classes (def.tint -> uTint = base colour 0..1, def.seed -> uSeed = layout; both always matter):
 *   exo_lava      near-black basalt (tinted very slightly by uTint), glowing lava cracks/seas baked brightly
 *                 into the albedo. EMISSIVE: use map as emissiveMap (emissive white). uTint ignored for glow.
 *   exo_desert    uTint = sand colour; rock, canyons, salt flats and dunes derived from it.
 *   exo_terran    uTint = vegetation colour (green / purple / near-black / red). uSeed sets sea level,
 *                 continent scale and ice caps. def.clouds -> out.clouds (mode 2). def.lights -> out.lights
 *                 (mode 3): city lights on habitable land, for the night side emissive.
 *   exo_ocean     uTint shades the ocean; island chains; def.clouds -> thick banded clouds.
 *   exo_ice       white/blue ice sheets; uTint = colour of lineae / dark chaos regions.
 *   exo_city      ecumenopolis; uTint = roof accent colour. Always returns out.lights (mode 3) – use it as
 *                 emissiveMap on the night side.
 *   exo_hotgas    hot Jupiter (gas): maroon bands tinted by uTint, glowing substellar hot spot at u = 0.5
 *                 (point u = 0.5 at the star if tidally locked). Optionally map as a weak emissiveMap.
 *   exo_gas       Jupiter/Saturn-like (gas), band colours from uTint, seeded storms.
 *   exo_icegiant  Neptune/Uranus-like (gas), smooth faint bands in uTint.
 *   rocky_generic airless cratered rock in uTint with darker maria and bright ray craters.
 * def.ice (0..1, optional) -> uIce: polar ice extent for exo_terran / exo_ocean (default derived from uSeed).
 */
export const DWARF_TEX = ['pluto', 'charon', 'ceres', 'eris', 'makemake', 'haumea'];
export const EXO_TEX = ['exo_lava', 'exo_desert', 'exo_terran', 'exo_ocean', 'exo_ice', 'exo_city',
  'exo_hotgas', 'exo_gas', 'exo_icegiant', 'rocky_generic'];
/** types whose albedo map should also be used as emissiveMap */
export const EMISSIVE_TEX = ['exo_lava'];
/** types for which bake() returns out.lights (exo_terran only when def.lights) */
export const LIGHTS_TEX = ['exo_city', 'exo_terran'];

export const NOISE_GLSL = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 nrm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=nrm.x;p1*=nrm.y;p2*=nrm.z;p3*=nrm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p,int oct){
  float a=0.5,s=0.0,n=0.0;
  for(int i=0;i<8;i++){ if(i>=oct)break; s+=a*snoise(p); n+=a; p=p*2.03+vec3(17.1,3.7,-9.2); a*=0.5; }
  return s/n;
}
float ridged(vec3 p,int oct){
  float a=0.5,s=0.0,n=0.0;
  for(int i=0;i<8;i++){ if(i>=oct)break; s+=a*(1.0-abs(snoise(p))); n+=a; p=p*2.03+vec3(17.1,3.7,-9.2); a*=0.5; }
  return s/n;
}
`;

const BAKE_FRAG = /* glsl */ `
// uType is a compile-time #define (one program per texture type, so only that type's code is compiled)
uniform int uMode; uniform float uSeed; uniform vec3 uTint; uniform float uIce;
uniform float uPatch; uniform vec3 uC; uniform vec3 uE; uniform vec3 uN; // a square around one spot instead of the whole globe (see samplePatch)
varying vec2 vUv;
${NOISE_GLSL}
#ifdef REAL_EARTH
uniform sampler2D tEarth; uniform sampler2D tRelief; uniform float uLod; // NASA's Blue Marble; height above the sea in km and share of land
#endif
#ifdef REAL_MARS
uniform sampler2D tMars; uniform sampler2D tMarsKm; uniform float uMarsLod; // Viking's colours; MOLA's heights in km
uniform vec4 uTerra; uniform vec2 uTerra2; // terraform.js: zero of the heights (km), warm, green, sine of the latitude where ice begins; is there a sea, line of snow (km)
#endif
#ifdef REAL_WORLD
uniform sampler2D tWorld; uniform sampler2D tWorldKm; uniform vec3 uWorld; // a world as mapped (solar/worlds.js): its colours; heights in radii; uWorld: radii -> relief, are there heights, level of detail
#endif
vec3 hash3(vec3 p){
  p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));
  return fract(sin(p)*43758.5453);
}
// one layer of impact craters: bowl + raised rim. ~[-0.55, 0.3]
float craterLayer(vec3 p){
  vec3 ip=floor(p), fp=fract(p); float h=0.0;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 o=vec3(float(x),float(y),float(z));
    vec3 r=hash3(ip+o+uSeed);
    vec3 r2=fract(r.yzx*43.17+r.zxy*17.31);
    if(r2.x>0.6) continue;
    vec3 c=o+0.2+0.6*r;
    float rad=0.1+0.35*r2.y*r2.y;
    float d=length(fp-c)/rad;
    if(d<1.7){
      float bowl=d<1.0?(d*d-1.0)*0.55:0.0;
      float rim=0.3*exp(-pow((d-1.0)*5.0,2.0));
      h+=bowl+rim;
    }
  }
  return h;
}
float craters(vec3 p,float f0,int layers){
  float h=0.0,a=1.0,f=f0;
  for(int i=0;i<6;i++){ if(i>=layers)break; h+=a*craterLayer(p*f+float(i)*13.7); f*=2.3; a*=0.6; }
  return h;
}
vec3 ramp4(float v,vec3 c0,vec3 c1,vec3 c2,vec3 c3){
  vec3 c=mix(c0,c1,smoothstep(0.18,0.42,v));
  c=mix(c,c2,smoothstep(0.42,0.62,v));
  return mix(c,c3,smoothstep(0.62,0.9,v));
}
// zonal band coordinate for gas giants: latitude warped by turbulence
float bandT(vec3 p,float turb){
  float w=fbm(vec3(p.x*2.0,p.y*5.0,p.z*2.0)+uSeed,5);
  float w2=fbm(vec3(p.x*7.0,p.y*22.0,p.z*7.0)+uSeed+9.0,5);
  return p.y+turb*(0.06*w+0.018*w2);
}
float bandV(float t,float freq){
  float v=0.55*snoise(vec3(0.3,t*freq,uSeed))+0.3*snoise(vec3(1.7,t*freq*2.6,uSeed+3.0))+0.15*snoise(vec3(4.1,t*freq*6.5,uSeed+8.0));
  return 0.5+0.5*v;
}
// Clouds of a gas planet: belts and zones of many widths, whose edges the wind draws out and curls, wildest in some latitudes.
// x: how bright (0 to 1), y: how much of the dark belts' own colour, z: fine structure
vec3 gasFlow(vec3 p,float bands,float wild){
  vec3 q=p; float f=2.2, a=0.05;
  for(int k=0;k<6;k++){
    float wake=0.25+0.75*smoothstep(-0.25,0.5,snoise(vec3(2.0,q.y*3.5,uSeed+5.0)));
    vec3 E=normalize(vec3(q.z,0.0,-q.x)+vec3(1e-5,0.0,0.0));
    vec3 s=vec3(q.x*0.8,q.y*2.4,q.z*0.8)*f+uSeed;
    q=normalize(q+wild*wake*a*(E*snoise(s)*2.6+vec3(0.0,1.0,0.0)*snoise(s+37.0)*0.55));
    f*=2.05; a*=0.52;
  }
  float y=q.y, wide=snoise(vec3(0.3,y*bands*0.5,uSeed)), mid=snoise(vec3(1.7,y*bands*1.5,uSeed+3.0)), thin=snoise(vec3(4.1,y*bands*5.0,uSeed+8.0)), hair=snoise(vec3(7.7,y*bands*14.0,uSeed+4.0));
  float fine=fbm(vec3(q.x*7.0,y*34.0,q.z*7.0)+uSeed,4);
  return vec3(clamp(0.52+0.30*wide+0.24*mid+0.10*thin+0.04*hair+0.10*fine,0.0,1.0),smoothstep(0.1,0.75,0.5+0.55*snoise(vec3(9.1,y*bands*0.7,uSeed+6.0))-0.35*wide),fine);
}
// elliptical storm at (lat, lon) in radians
float spot(vec3 p,float lat0,float lon0,float w,float hgt){
  float lat=asin(clamp(p.y,-1.0,1.0)), lon=atan(p.z,p.x);
  float dl=lon-lon0; dl=atan(sin(dl),cos(dl));
  vec2 d=vec2(dl*cos(lat0)/w,(lat-lat0)/hgt);
  return 1.0-smoothstep(0.55,1.0,length(d));
}

// ---- helpers for dwarf planets / exoplanets ----
float gLand=0.0, gHab=0.0; // set by surface(): land mask and habitability (used for night lights)
float gRel=-99.0;          // relief that goes on below sea level (h is flat there); -99: same as h
vec4 gGround=vec4(0.0);    // what one would stand on: open sea, ice or snow, dry land, molten rock (0..1 each)
vec3 dirLL(float latD,float lonD){ // texture lat/lon in degrees -> unit vector (lon = u*360)
  float la=radians(latD), lo=radians(lonD);
  return vec3(-cos(lo)*cos(la),sin(la),sin(lo)*cos(la));
}
float texU(vec3 p){ return fract(atan(p.z,-p.x)/6.28318530718+1.0); }
// angular-ish local coordinates around centre c (east = increasing u, north), in radians
vec2 localXY(vec3 p,vec3 c){
  vec3 e=normalize(cross(vec3(0.0,1.0,0.0),c)); // increasing u
  vec3 nn=cross(c,e);
  float d=clamp(dot(p,c),-1.0,1.0);
  float k=acos(d)/max(sqrt(1.0-d*d),1e-4);
  return vec2(dot(p,e),dot(p,nn))*k;
}
// 3D cellular noise: returns (F1,F2), cid = integer id of the nearest cell
vec2 voro(vec3 p,out vec3 cid){
  vec3 ip=floor(p), fp=fract(p); float f1=9.0,f2=9.0; cid=ip;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 o=vec3(float(x),float(y),float(z));
    vec3 c=o+hash3(ip+o+uSeed*0.137)-fp;
    float dd=dot(c,c);
    if(dd<f1){f2=f1;f1=dd;cid=ip+o;} else if(dd<f2) f2=dd;
  }
  return sqrt(vec2(f1,f2));
}
vec3 seedHash(float k){ return hash3(vec3(uSeed*0.731+k,uSeed*1.37-k,k*3.1+0.5)); }
// Europa-style lineae, 0..1
float lineae(vec3 p,float s){
  vec3 q=p+0.08*vec3(fbm(p*3.0+1.0+uSeed,2),fbm(p*3.0+7.0+uSeed,2),fbm(p*3.0+13.0+uSeed,2));
  float l=pow(1.0-abs(snoise(q*3.0*s+uSeed)),14.0)+0.8*pow(1.0-abs(snoise(q*6.5*s+uSeed+9.0)),16.0)+0.6*pow(1.0-abs(snoise(q*13.0*s+uSeed+2.0)),16.0);
  return clamp(l,0.0,1.0);
}
// ecumenopolis: day colour, roughness, height and night lights
void city(vec3 p,out vec3 day,out float rough,out float hgt,out vec3 lit){
  vec3 cidA; vec2 fa=voro(p*2.6+uSeed,cidA); vec3 ra=hash3(cidA+7.1);
  vec3 cid; vec2 f=voro(p*8.0+0.25*vec3(snoise(p*3.0+uSeed),snoise(p*3.0+uSeed+5.0),0.0),cid); vec3 r=hash3(cid+3.3);
  float S=mix(28.0,52.0,r.x);
  float a=r.y*6.28318, b=r.z*3.14159;
  mat3 Ry=mat3(cos(a),0.0,-sin(a), 0.0,1.0,0.0, sin(a),0.0,cos(a));
  mat3 Rx=mat3(1.0,0.0,0.0, 0.0,cos(b),sin(b), 0.0,-sin(b),cos(b));
  vec3 pr=Rx*Ry*p, g=pr*S;
  vec3 tf=sqrt(max(1.0-pr*pr,0.0));
  vec3 dist=(0.5-abs(fract(g)-0.5))/(S*max(tf,1e-3));
  dist=mix(vec3(1.0),dist,step(0.4,tf));
  float dmin=min(dist.x,min(dist.y,dist.z));
  float road=1.0-smoothstep(0.0012,0.0024,dmin);
  float hw=1.0-smoothstep(0.02,0.045,f.y-f.x);               // arterial highways along district borders
  vec3 sub=hash3(floor(g*2.0)+cid);                           // building roofs
  float kind=ra.y;                                            // region type
  float park=step(0.92,kind)*step(0.5,r.z), ind=step(kind,0.14);
  float arc=step(0.72,ra.x)*(1.0-smoothstep(0.17,0.2,fa.x));  // megastructure disc at region centre
  float ring=step(0.72,ra.x)*(1.0-smoothstep(0.0,0.02,abs(fa.x-0.27)));
  float big=fbm(p*1.6+uSeed+40.0,4);
  vec3 base=vec3(0.44,0.45,0.47)*(0.72+0.45*r.z+0.25*big);
  base=mix(base,uTint*(0.55+0.5*r.z),0.22+0.25*ra.z);
  base*=0.75+0.45*sub.x;
  base=mix(base,vec3(0.40,0.30,0.24)*(0.8+0.4*sub.y),ind*0.7);
  base=mix(base,vec3(0.16,0.27,0.15)*(0.8+0.4*sub.y),park);
  day=mix(base,vec3(0.13,0.13,0.14),road*(1.0-park*0.7));
  day=mix(day,vec3(0.62,0.62,0.60),hw);
  vec3 metal=vec3(0.78,0.80,0.84)*(0.9+0.1*snoise(p*60.0));
  day=mix(day,metal*(1.0-0.35*step(0.5,fract(fa.x*28.0))),arc);
  day=mix(day,vec3(0.10,0.11,0.13),ring);
  rough=mix(mix(0.55,0.92,road),0.28,arc);
  hgt=0.45+0.12*sub.x*(1.0-road)-0.1*road+0.25*arc+0.05*hw;
  // lights
  vec3 warm=vec3(1.0,0.62,0.26), cool=vec3(0.62,0.80,1.0);
  vec3 lc=r.y>0.62?cool:warm;
  vec3 wh=hash3(floor(g*4.0)+cid*1.3);
  float win=step(0.5,wh.x)*(0.4+0.6*wh.y)*(1.0-road);
  float level=clamp(0.8+0.6*big,0.45,1.1)*(r.z<0.07?0.25:1.0)*(1.0-0.8*park)*(1.0-0.35*ind);
  lit=(road*0.95*lc+win*0.55*mix(lc,vec3(1.0,0.9,0.7),0.4))*level;
  lit+=(1.0-smoothstep(0.01,0.025,f.y-f.x))*vec3(1.0,0.82,0.55)*0.75;
  lit=mix(lit,vec3(0.55,0.85,1.0)*step(0.5,fract(fa.x*28.0+0.25))*0.9,arc);
  lit+=ring*vec3(0.7,0.95,1.0);
}

void surface(vec3 p,out vec3 col,out float h,out float rough){
  rough=1.0; h=0.5;
  float lat=abs(p.y);
  if(uType==0){ // Mercury
    float cr=craters(p,2.5,5);
    float n=fbm(p*2.2+uSeed,6), d=fbm(p*9.0+uSeed,4);
    col=mix(vec3(0.34,0.31,0.29),vec3(0.58,0.55,0.52),0.5+0.9*n);
    col*=1.0+0.3*cr+0.12*d;
    col+=vec3(0.25)*smoothstep(0.35,0.6,cr);
    h=0.5+0.28*cr+0.12*n+0.03*d;
  } else if(uType==1){ // Venus (cloud tops)
    float w=fbm(vec3(p.x*2.0,p.y*4.0,p.z*2.0)+uSeed,5);
    float t=p.y+0.22*w-0.25*abs(p.x)*sign(p.y)*0.0;
    float b=fbm(vec3(p.x*1.4,t*7.0,p.z*1.4)+uSeed+4.0,6);
    float f=fbm(vec3(p.x*6.0,t*24.0,p.z*6.0)+uSeed,4);
    col=mix(vec3(0.78,0.62,0.36),vec3(0.97,0.90,0.70),clamp(0.5+1.1*b+0.25*f,0.0,1.0));
    col=mix(col,vec3(0.86,0.80,0.66),smoothstep(0.7,1.0,lat)*0.6);
  } else if(uType==2){ // Earth
#ifdef REAL_EARTH
    vec2 uv=vec2(texU(p),0.5+asin(clamp(p.y,-1.0,1.0))/3.14159265359);
    col=textureLod(tEarth,uv,uLod).rgb;
    vec2 r=textureLod(tRelief,uv,0.0).rg;
    float d=fbm(p*40.0,4), sea=1.0-smoothstep(0.35,0.65,r.g), bright=min(col.r,min(col.g,col.b));
    col=pow(col,vec3(0.84));   // the picture is dark: as bright as the other planets here
    // the picture leaves out the ice on the Arctic Ocean: added where some lies all year round (its edge is made up)
    float pack=smoothstep(0.978,0.988,p.y+0.008*d)*sea;
    // (made up, faint: what is smaller than the picture's 10 km)
    col*=1.0+0.07*d*(1.0-sea);
    col=mix(col,vec3(0.86,0.90,0.94)*(1.0+0.05*d),pack);
    float ice=max(pack,(1.0-sea)*smoothstep(0.45,0.62,bright)*smoothstep(0.55,0.7,lat));
    rough=mix(mix(0.95,0.38,sea),0.75,ice);
    float km=mix(max(r.r,0.004),min(r.r,-0.004),sea);
    h=0.2+max(r.r,0.0)*0.045; gRel=mix(km,0.004,pack)*0.05;   // slopes eight times as steep as they are; gRel: 1 = 20 km
    gGround=vec4(sea*(1.0-pack),ice,(1.0-ice)*smoothstep(0.42,0.55,col.r)*smoothstep(1.06,1.18,col.r/max(col.g,0.01)),0.0);
#else
    float n=fbm(p*1.45+uSeed,8);
    float m=fbm(p*3.0+uSeed+31.0,5);
    float d=fbm(p*14.0+uSeed+7.0,5);
    float sea=0.07;
    float elev=n-sea;
    if(elev<0.0){
      float depth=clamp(-elev/0.28,0.0,1.0);
      col=mix(vec3(0.06,0.33,0.50),vec3(0.012,0.055,0.20),sqrt(depth));
      col*=0.95+0.1*d;
      rough=0.38; h=0.2;
    } else {
      vec3 veg=mix(vec3(0.24,0.42,0.15),vec3(0.07,0.24,0.08),smoothstep(-0.25,0.3,m));
      float arid=exp(-pow((lat-0.38)/0.17,2.0))*smoothstep(0.2,-0.2,m);
      col=mix(veg,vec3(0.78,0.66,0.45),clamp(arid*1.6,0.0,1.0));
      col=mix(col,vec3(0.47,0.44,0.34),smoothstep(0.68,0.82,lat));
      col=mix(col,vec3(0.40,0.34,0.29),smoothstep(0.10,0.26,elev+0.05*d));
      col=mix(col,vec3(0.95,0.96,0.98),smoothstep(0.80,0.88,lat+elev*0.9+0.05*d));
      col*=0.9+0.25*d;
      col=mix(vec3(0.75,0.72,0.55),col,smoothstep(0.0,0.012,elev)); // beaches
      rough=0.95; h=0.22+elev*1.6+0.05*d;
    }
    float ice=smoothstep(0.90,0.935,lat+0.07*d+0.06*m);
    col=mix(col,vec3(0.93,0.95,0.98),ice); rough=mix(rough,0.75,ice); h=mix(h,0.3+0.03*d,ice);
    gRel=elev*1.6+0.05*d*smoothstep(0.0,0.05,elev);
    gGround=vec4(step(elev,0.0)*(1.0-ice),max(ice,step(0.0,elev)*smoothstep(0.80,0.88,lat+elev*0.9+0.05*d)),
      clamp(exp(-pow((lat-0.38)/0.17,2.0))*smoothstep(0.2,-0.2,m)*1.6,0.0,1.0),0.0);
#endif
  } else if(uType==3){ // Moon
    float mar=smoothstep(0.10,0.30,fbm(p*1.25+uSeed,6)+0.2*p.x-0.03+0.06*fbm(p*6.0+uSeed,3));
    float cr=craters(p,2.5,5)*mix(1.0,0.3,mar);
    float d=fbm(p*10.0+uSeed,4);
    col=mix(vec3(0.63,0.62,0.60),vec3(0.33,0.33,0.35),mar);
    col*=1.0+0.28*cr+0.1*d;
    col+=vec3(0.22)*smoothstep(0.3,0.6,cr);
    h=0.5+0.28*cr-0.06*mar+0.03*d;
  } else if(uType==4){ // Mars
#ifdef REAL_MARS
    vec2 uv=vec2(texU(p),0.5+asin(clamp(p.y,-1.0,1.0))/3.14159265359);
    col=textureLod(tMars,uv,uMarsLod).rgb;
    float d=fbm(p*40.0,4), light=dot(col,vec3(0.3,0.59,0.11));
    float ice=smoothstep(0.50,0.64,min(col.r,min(col.g,col.b)))*smoothstep(0.93,0.965,lat);
    // the three pictures were stretched one by one, which turned the dark rock blue: back to browns
    vec3 soil=vec3(max(col.r,col.g*1.32),col.g*0.94,min(col.b,col.g*0.60));
    col=mix(soil*1.12*(1.0+0.07*d),col*vec3(1.0,1.04,1.02),ice);
    float e=textureLod(tMarsKm,uv,0.0).r+0.03*d-uTerra.x;     // (made up, faint: what is smaller than the map's 10 km)
    ice*=smoothstep(uTerra.w-0.012,uTerra.w+0.004,lat+0.01*d);
    // invented from here on, on the measured heights
    float sea=uTerra2.x*(1.0-smoothstep(-0.008,0.008,e)), veg=0.0;
    if(uTerra.y>0.0){
      float m=fbm(p*5.0+3.0,5), abslat=degrees(asin(clamp(lat,0.0,1.0)));
      float line=uTerra2.y*(1.0-clamp((abslat-30.0)/45.0,0.0,1.0));
      float snow=uTerra.y*smoothstep(-0.5,0.7,e-max(line,0.06)+0.9*d+0.5*m);
      float top=mix(-0.6,6.8,uTerra.z);
      veg=uTerra.z>0.0?smoothstep(0.0,-1.6,e-top+2.6*m)*smoothstep(0.30,0.02,fbm(p*2.3+40.0,5)+0.35*m+0.055*e-0.12):0.0;
      vec3 moss=mix(vec3(0.38,0.42,0.13),vec3(0.13,0.38,0.09),clamp(uTerra.z*0.95-0.12+0.9*m,0.0,1.0));
      col=mix(col,moss*(0.62+0.9*light+0.16*d),veg*0.94);
      ice=max(ice,snow*(1.0-sea));
      col=mix(col,vec3(0.94,0.96,0.99)*(0.96+0.06*d),snow*(1.0-sea));
      float deep=clamp(-e/2.6,0.0,1.0);
      vec3 water=mix(vec3(0.06,0.50,0.55),vec3(0.012,0.17,0.42),smoothstep(0.0,0.35,deep));
      water=mix(water,vec3(0.008,0.055,0.22),smoothstep(0.25,1.0,deep))*(0.95+0.1*d);
      float pack=sea*smoothstep(uTerra.w-0.004,uTerra.w+0.003,lat+0.008*d);
      water=mix(water,vec3(0.86,0.90,0.94)*(1.0+0.05*d),pack);
      col=mix(col,water,sea); ice=max(ice,pack); veg*=1.0-sea; sea*=1.0-pack;
    }
    rough=mix(mix(0.97,0.36,sea),0.75,ice);
    h=0.3+(uTerra2.x>0.5?max(e,0.0):e+uTerra.x+8.2)*0.045; gRel=e*0.05; // as for the Earth: 1 = 20 km
    gGround=vec4(sea,ice,(1.0-ice)*(1.0-sea)*(1.0-veg),0.0);
#else
    float n=fbm(p*1.7+uSeed,7), n2=fbm(p*6.0+uSeed+5.0,5);
    float cr=craters(p,4.0,4);
    col=mix(vec3(0.78,0.43,0.22),vec3(0.38,0.20,0.12),smoothstep(-0.02,0.3,n+0.18*n2));
    col=mix(col,vec3(0.88,0.62,0.40),smoothstep(0.12,0.45,-n)*0.55);
    float canyon=pow(1.0-abs(snoise(p*vec3(2.5,7.0,2.5)+uSeed)),10.0)*smoothstep(0.35,0.0,lat);
    col=mix(col,vec3(0.3,0.15,0.1),canyon*0.6);
    col*=1.0+0.2*cr+0.1*n2;
    float cap=smoothstep(0.87,0.92,lat+0.05*n2);
    col=mix(col,vec3(0.96,0.94,0.92),cap);
    h=0.5+0.3*n+0.16*cr-0.2*canyon+0.03*n2;
    gGround=vec4(0.0,cap,1.0-cap,0.0);
#endif
  } else if(uType==5){ // Jupiter
    float t=bandT(p,1.0);
    float v=bandV(t,8.0);
    col=ramp4(v,vec3(0.50,0.30,0.18),vec3(0.76,0.57,0.40),vec3(0.90,0.83,0.70),vec3(0.96,0.94,0.89));
    float fine=fbm(vec3(p.x*9.0,t*42.0,p.z*9.0)+uSeed,4);
    col*=1.0+0.14*fine;
    float grs=spot(p,-0.38,1.2,0.22,0.11);
    float swirl=0.5+0.5*snoise(vec3(p.x*14.0,p.y*30.0,p.z*14.0)+uSeed);
    col=mix(col,mix(vec3(0.74,0.30,0.16),vec3(0.86,0.50,0.30),swirl*0.6),grs*0.92);
    col=mix(col,vec3(0.96,0.93,0.86),spot(p,-0.58,3.4,0.07,0.04)*0.8);
    col=mix(col,vec3(0.42,0.40,0.42),smoothstep(0.78,1.0,lat)*0.7);
  } else if(uType==6){ // Saturn
    float t=bandT(p,0.45);
    float v=bandV(t,6.5);
    col=ramp4(v,vec3(0.70,0.58,0.40),vec3(0.83,0.72,0.52),vec3(0.91,0.83,0.64),vec3(0.96,0.91,0.76));
    col*=1.0+0.05*fbm(vec3(p.x*8.0,t*40.0,p.z*8.0)+uSeed,4);
    col=mix(col,vec3(0.55,0.60,0.62),smoothstep(0.82,1.0,lat)*0.6);
  } else if(uType==7){ // Uranus
    float t=bandT(p,0.3);
    float v=bandV(t,4.0);
    col=mix(vec3(0.56,0.82,0.86),vec3(0.70,0.90,0.92),v);
    col=mix(col,vec3(0.80,0.93,0.93),smoothstep(0.55,0.95,p.y)*0.5);
  } else if(uType==8){ // Neptune
    float t=bandT(p,0.7);
    float v=bandV(t,5.0);
    col=ramp4(v,vec3(0.10,0.20,0.58),vec3(0.16,0.31,0.74),vec3(0.24,0.42,0.84),vec3(0.36,0.55,0.90));
    col=mix(col,vec3(0.05,0.09,0.30),spot(p,-0.36,2.0,0.2,0.1)*0.85);
    float streak=smoothstep(0.87,0.96,ridged(vec3(p.x*2.5,t*18.0,p.z*2.5)+uSeed,3));
    col=mix(col,vec3(0.92,0.95,1.0),streak*0.45);
  } else if(uType==9){ // Io
    float n=fbm(p*2.4+uSeed,6), n2=fbm(p*5.0+uSeed+3.0,5), d=fbm(p*16.0+uSeed,3);
    col=mix(vec3(0.88,0.80,0.36),vec3(0.82,0.47,0.14),smoothstep(-0.05,0.3,n));
    col=mix(col,vec3(0.94,0.92,0.78),smoothstep(0.1,0.4,n2)*0.8);
    col=mix(col,vec3(0.45,0.52,0.25),smoothstep(0.25,0.5,-n2)*0.35);
    float v=craterLayer(p*5.0)+0.6*craterLayer(p*11.0+5.0);
    col=mix(col,vec3(0.72,0.22,0.08),smoothstep(0.08,0.25,v)*0.8);   // sulfur rings
    col=mix(col,vec3(0.10,0.07,0.05),smoothstep(-0.12,-0.4,v));      // calderas
    col*=1.0+0.1*d;
    h=0.5+0.15*n+0.1*v;
  } else if(uType==10){ // Europa
    float n=fbm(p*2.0+uSeed,5), d=fbm(p*12.0+uSeed,4);
    col=mix(vec3(0.90,0.88,0.82),vec3(0.66,0.52,0.40),smoothstep(0.0,0.4,n)*0.8);
    vec3 q=p+0.08*vec3(fbm(p*3.0+1.0,3),fbm(p*3.0+7.0,3),fbm(p*3.0+13.0,3));
    float l=pow(1.0-abs(snoise(q*3.0+uSeed)),14.0)+0.8*pow(1.0-abs(snoise(q*6.5+uSeed+9.0)),16.0)+0.6*pow(1.0-abs(snoise(q*13.0+uSeed+2.0)),16.0);
    l=clamp(l,0.0,1.0);
    col=mix(col,vec3(0.50,0.29,0.19),l*0.85);
    col*=1.0+0.06*d;
    h=0.5-0.25*l+0.05*d;
  } else if(uType==11){ // Ganymede
    float n=fbm(p*1.8+uSeed,6), d=fbm(p*10.0+uSeed,4);
    float light=smoothstep(-0.02,0.12,n);
    float gr=pow(1.0-abs(snoise(p*vec3(9.0,14.0,9.0)+uSeed)),3.0);
    float cr=craters(p,4.0,4);
    col=mix(vec3(0.33,0.29,0.26),vec3(0.60,0.58,0.55),light);
    col*=1.0-0.18*gr*light+0.1*d;
    col+=vec3(0.32)*smoothstep(0.15,0.5,cr)+vec3(0.12)*smoothstep(-0.2,-0.5,cr);
    h=0.5+0.2*cr-0.08*gr*light+0.04*d;
  } else if(uType==12){ // Callisto
    float n=fbm(p*2.5+uSeed,5), d=fbm(p*12.0+uSeed,4);
    float cr=craters(p,4.0,5);
    col=vec3(0.27,0.23,0.20)*(1.0+0.35*n+0.15*d);
    col+=vec3(0.50,0.47,0.42)*smoothstep(0.1,0.5,abs(cr));
    h=0.5+0.22*cr+0.04*d;
  } else if(uType==13){ // Titan (haze)
    float t=bandT(p,0.5);
    col=mix(vec3(0.78,0.52,0.18),vec3(0.90,0.66,0.28),bandV(t,3.0));
    col=mix(col,vec3(0.62,0.40,0.20),smoothstep(0.5,1.0,p.y)*0.6);
  } else if(uType==14){ // icy moon (Enceladus)
    float d=fbm(p*8.0+uSeed,5);
    float cr=craters(p,5.0,4)*smoothstep(-0.2,0.5,p.y);
    vec3 q=p+0.06*vec3(fbm(p*4.0+1.0,3),fbm(p*4.0+7.0,3),fbm(p*4.0+13.0,3));
    float fr=pow(1.0-abs(snoise(q*5.0+uSeed)),12.0)+0.7*pow(1.0-abs(snoise(q*11.0+uSeed+4.0)),14.0);
    float tiger=pow(1.0-abs(snoise(vec3(q.x*7.0,q.y*2.0,q.z*1.5)+uSeed)),8.0)*smoothstep(-0.55,-0.85,p.y);
    fr=clamp(fr,0.0,1.0);
    col=vec3(0.93,0.95,0.97)*(1.0+0.05*d+0.12*cr);
    col=mix(col,vec3(0.70,0.80,0.90),fr*0.6);
    col=mix(col,vec3(0.30,0.60,0.80),clamp(tiger,0.0,1.0)*0.8);
    h=0.5+0.2*cr-0.2*fr-0.2*tiger;
  } else if(uType==15){ // generic cratered rock/ice
    float n=fbm(p*2.2+uSeed,6), d=fbm(p*11.0+uSeed,4);
    float cr=craters(p,3.0,5);
    col=uTint*(1.0+0.3*n+0.1*d+0.3*cr);
    col+=vec3(0.2)*smoothstep(0.3,0.6,cr);
    h=0.5+0.28*cr+0.1*n;
  } else if(uType==16){ // Triton
    float n=fbm(p*2.0+uSeed,5), d=fbm(p*14.0+uSeed,4);
    float south=smoothstep(0.15,-0.1,p.y+0.2*n);
    vec3 r=hash3(floor(p*18.0)+uSeed);
    float cant=length(fract(p*18.0)-0.5);
    vec3 north=vec3(0.58,0.63,0.67)*(0.85+0.3*smoothstep(0.2,0.5,cant)+0.1*r.x);
    vec3 cap=vec3(0.86,0.76,0.72)*(1.0+0.12*n+0.06*d);
    col=mix(north,cap,south);
    float st=smoothstep(0.75,0.9,ridged(vec3(p.x*6.0,p.y*6.0,p.z*14.0)+uSeed,3))*south;
    col=mix(col,vec3(0.25,0.2,0.2),st*0.6);
    h=0.5+0.15*smoothstep(0.2,0.5,cant)*(1.0-south)+0.05*n;
  } else if(uType==18){ // Pluto
    float n=fbm(p*2.0+uSeed,6), n2=fbm(p*4.5+uSeed+3.0,5), d=fbm(p*12.0+uSeed+5.0,4);
    float u=texU(p);
    // heart (Tombaugh Regio) centred at lon 180, lat +15; classic heart curve, slightly tilted, noisy rim
    vec2 l=localXY(p,dirLL(15.0,180.0));
    l+=0.045*vec2(snoise(p*5.0+uSeed),snoise(p*5.0+uSeed+7.0))+0.015*vec2(d,n2);
    float ca=cos(0.2), sa=sin(0.2);
    vec2 hp=mat2(ca,-sa,sa,ca)*l/0.58;
    float hx=hp.x, hy=hp.y+0.1;
    float hq=hx*hx+hy*hy-1.0;
    float H=hq*hq*hq-hx*hx*hy*hy*hy;
    float heart=1.0-smoothstep(-0.04,0.04,H);
    // Sputnik Planitia: teardrop filling the western (left) lobe down to the tip
    vec2 sp=l-vec2(-0.27,0.02);
    sp=mat2(cos(0.3),-sin(0.3),sin(0.3),cos(0.3))*sp;
    float spm=1.0-smoothstep(0.82,1.0,length(sp/vec2(0.30,0.56)));
    spm*=heart;
    // Cthulhu Macula: dark red whale west of the heart, plus broken dark equatorial patches elsewhere
    float wu=(u-0.27)/0.18;
    float cth=1.0-smoothstep(0.7,1.05,length(vec2(wu,(p.y+0.04+0.10*n2-0.06*wu)/(0.24+0.12*clamp(wu,-1.0,1.0)))));
    cth=max(cth,smoothstep(0.12,0.3,fbm(p*2.6+uSeed+20.0,4)+0.2*n2)*smoothstep(0.30,0.12,abs(p.y+0.05+0.1*n))*0.95);
    cth*=1.0-heart;
    col=mix(vec3(0.72,0.55,0.41),vec3(0.86,0.72,0.58),clamp(0.55+0.9*n+0.25*d,0.0,1.0));
    col=mix(col,vec3(0.70,0.52,0.38),smoothstep(0.35,0.05,abs(p.y))*0.35); // darker, redder toward equator
    float pole=smoothstep(0.62,0.85,p.y+0.08*n2);
    col=mix(col,vec3(0.78,0.79,0.82)*(0.95+0.1*d),pole*0.85);
    col=mix(col,vec3(0.72,0.66,0.60),smoothstep(0.9,1.0,p.y)*0.4);
    col=mix(col,vec3(0.34,0.16,0.10)*(0.85+0.4*n2+0.2*d),cth);
    float cr=heart<0.99?craters(p,3.0,4)*(1.0-heart):0.0;
    col*=1.0+0.22*cr;
    // heart: eastern lobe bright mottled, Sputnik brightest with faint convection cells
    float cell=0.0;
    if(spm>0.0){ vec3 cid; vec2 cv=voro(p*11.0+0.4*vec3(n2),cid); cell=1.0-smoothstep(0.0,0.06,cv.y-cv.x); }
    vec3 eastLobe=vec3(0.95,0.92,0.88)*(0.92+0.12*n2+0.06*d);
    vec3 sput=vec3(0.98,0.97,0.95)*(1.0-0.06*cell+0.02*d);
    col=mix(col,eastLobe,heart*0.95);
    col=mix(col,sput,spm);
    // dark mountain blocks along Sputnik's western rim
    float rim=heart*(1.0-spm)*smoothstep(-0.25,-0.4,l.x)*smoothstep(0.2,0.5,snoise(p*40.0+uSeed));
    col=mix(col,vec3(0.55,0.42,0.34),rim*0.5);
    h=0.5+0.2*cr+0.06*n+0.02*d-0.10*spm+0.04*cell*spm+0.08*rim;
  } else if(uType==19){ // Charon
    float n=fbm(p*2.2+uSeed,5), d=fbm(p*10.0+uSeed,3);
    float south=smoothstep(0.0,-0.25,p.y+0.1*n);
    float cr=craters(p,3.0,4)*mix(1.0,0.45,south);
    col=mix(vec3(0.50,0.49,0.48),vec3(0.68,0.66,0.64),clamp(0.5+0.9*n,0.0,1.0));
    col=mix(col,vec3(0.62,0.60,0.58)*(1.0+0.05*d),south*0.6);
    float belt=exp(-pow((p.y-0.06+0.05*n)/0.13,2.0));
    vec3 q=p+0.05*vec3(snoise(p*4.0+uSeed),0.0,snoise(p*4.0+uSeed+3.0));
    float ch=pow(1.0-abs(snoise(vec3(q.x*2.5,q.y*14.0,q.z*2.5)+uSeed)),14.0)+0.6*pow(1.0-abs(snoise(vec3(q.x*5.0,q.y*22.0,q.z*5.0)+uSeed+4.0)),16.0);
    ch=clamp(ch,0.0,1.0)*belt;
    col=mix(col,vec3(0.24,0.23,0.23),ch*0.8);
    float mord=smoothstep(0.66,0.9,p.y+0.12*fbm(p*3.0+uSeed+8.0,4)+0.03*d);
    col=mix(col,mix(vec3(0.48,0.34,0.28),vec3(0.27,0.13,0.09),smoothstep(0.75,0.95,p.y+0.05*n)),mord);
    col*=1.0+0.25*cr+0.06*d;
    col+=vec3(0.15)*smoothstep(0.3,0.6,cr);
    h=0.5+0.24*cr+0.08*n-0.3*ch;
  } else if(uType==20){ // Ceres
    float n=fbm(p*2.5+uSeed,5), d=fbm(p*12.0+uSeed,4);
    float cr=craters(p,3.0,4);
    col=vec3(0.29,0.28,0.27)*(1.0+0.25*n+0.1*d+0.32*cr);
    col+=vec3(0.08)*smoothstep(0.35,0.6,cr);
    // Occator crater + faculae
    vec3 cO=dirLL(19.8,239.0);
    float aO=acos(clamp(dot(p,cO),-1.0,1.0))/0.095;
    float occ=(aO<1.0?(aO*aO-1.0)*0.5:0.0)+0.35*exp(-pow((aO-1.0)*5.0,2.0));
    vec2 lo=localXY(p,cO)/0.095;
    float fac=1.0-smoothstep(0.14,0.28,length(lo-vec2(0.02,-0.03)));
    fac=max(fac,(1.0-smoothstep(0.05,0.11,length(lo-vec2(0.45,0.22))))*0.85);
    fac=max(fac,(1.0-smoothstep(0.03,0.08,length(lo-vec2(0.55,0.05))))*0.8);
    fac=max(fac,(1.0-smoothstep(0.03,0.08,length(lo-vec2(0.38,0.38))))*0.7);
    fac=max(fac,(1.0-smoothstep(0.1,0.35,length(lo)))*0.25);
    col*=1.0+0.25*occ;
    col=mix(col,vec3(0.96,0.95,0.92),fac);
    // Ahuna Mons: lone bright-streaked dome
    vec2 la=localXY(p,dirLL(-10.5,316.0))/0.035;
    float ah=1.0-smoothstep(0.6,1.0,length(la));
    float streak=0.5+0.5*sin(atan(la.y,la.x)*9.0+3.0*snoise(p*80.0));
    col=mix(col,vec3(0.78,0.77,0.74),ah*(0.45+0.4*streak));
    h=0.5+0.26*cr+0.08*n+0.3*occ+0.5*ah;
  } else if(uType==21){ // Eris
    float n=fbm(p*2.0+uSeed,5), d=fbm(p*9.0+uSeed,4);
    col=vec3(0.95,0.945,0.93)*(1.0-0.07*smoothstep(-0.1,0.5,n)+0.025*d);
    col=mix(col,vec3(0.86,0.87,0.88),smoothstep(0.25,0.55,fbm(p*4.0+uSeed+3.0,4))*0.4);
    float cr=craters(p,3.0,2);
    col*=1.0+0.05*cr;
    rough=0.85; h=0.5+0.08*cr+0.04*n;
  } else if(uType==22){ // Makemake
    float n=fbm(p*2.0+uSeed,5), d=fbm(p*12.0+uSeed,3);
    col=mix(vec3(0.66,0.44,0.30),vec3(0.50,0.31,0.21),smoothstep(-0.2,0.35,n));
    float ice=smoothstep(0.22,0.4,fbm(p*2.2+uSeed+9.0,5)+0.06*d+0.3*abs(p.y)-0.1);
    col=mix(col,vec3(0.94,0.89,0.82)*(0.95+0.08*d),ice);
    col*=1.0+0.08*d;
    float cr=craters(p,3.0,2)*(1.0-ice);
    col*=1.0+0.15*cr;
    h=0.5+0.12*cr+0.08*n-0.04*ice;
  } else if(uType==23){ // Haumea
    float n=fbm(p*2.5+uSeed,5), d=fbm(p*14.0+uSeed,4);
    col=vec3(0.90,0.93,0.97)*(1.0+0.05*n+0.04*d);
    col=mix(col,vec3(0.80,0.86,0.94),smoothstep(0.2,0.5,fbm(p*5.0+uSeed+2.0,4))*0.5);
    vec2 l=localXY(p,dirLL(-8.0,180.0));
    float spt=1.0-smoothstep(0.75,1.0,length((l+0.06*vec2(snoise(p*6.0+uSeed),snoise(p*6.0+uSeed+4.0)))/vec2(0.42,0.30)));
    col=mix(col,vec3(0.45,0.18,0.13)*(0.9+0.25*n),spt*0.9);
    float cr=craters(p,3.5,2);
    col*=1.0+0.06*cr;
    rough=0.55; h=0.5+0.1*cr+0.04*n;
  } else if(uType==24){ // exo: lava world
    vec3 sr=seedHash(1.0);
    vec3 q=p+0.12*vec3(fbm(p*2.0+uSeed,3),fbm(p*2.0+uSeed+5.0,3),fbm(p*2.0+uSeed+9.0,3));
    float n=fbm(q*mix(1.5,2.6,sr.x)+uSeed,6), d=fbm(p*14.0+uSeed,4);
    float crk=pow(ridged(q*mix(2.5,4.0,sr.y)+uSeed+2.0,4),8.0);
    float crk2=pow(1.0-abs(snoise(q*mix(8.0,12.0,sr.z)+uSeed+6.0)),24.0)*smoothstep(0.1,0.4,fbm(p*3.0+uSeed+30.0,3)+0.2);
    float lo=mix(-0.28,-0.12,sr.z);
    float sea=smoothstep(lo,lo-0.12,n);
    float heat=max(max(sea,smoothstep(0.38,0.8,crk)*0.85),crk2*0.6);
    heat*=0.8+0.3*fbm(p*6.0+uSeed+20.0,3)+0.1*d;
    heat=clamp(heat,0.0,1.0);
    vec3 crust=mix(vec3(0.035,0.03,0.03),uTint*0.12,0.5)*(1.0+0.6*d+0.3*n);
    vec3 glow=mix(vec3(0.35,0.03,0.0),vec3(1.0,0.35,0.03),smoothstep(0.1,0.5,heat));
    glow=mix(glow,vec3(1.0,0.85,0.35),smoothstep(0.6,0.95,heat));
    col=mix(crust,glow,smoothstep(0.03,0.25,heat));
    rough=mix(0.9,0.6,heat);
    h=0.55+0.2*n-0.25*heat+0.03*d;
    gGround.w=heat;
  } else if(uType==25){ // exo: desert world
    vec3 sr=seedHash(2.0);
    float n=fbm(p*mix(1.3,2.2,sr.x)+uSeed,6), m=fbm(p*3.5+uSeed+11.0,5), d=fbm(p*14.0+uSeed,4);
    vec3 sand=uTint, rock=uTint*vec3(0.66,0.58,0.52), dark=uTint*vec3(0.34,0.30,0.28);
    vec3 salt=mix(uTint,vec3(0.96,0.95,0.92),0.78);
    float terr=floor((n+0.5)*6.0+0.5*d)/6.0;                    // terraced mesas
    float mesa=smoothstep(0.05,0.12,n);
    col=sand*(0.9+0.18*m+0.06*d);
    col=mix(col,rock*(0.85+0.4*fract(terr*3.0+0.2*d)),mesa);
    col=mix(col,dark,smoothstep(0.35,0.55,n+0.12*d)*0.6);
    vec3 q=p+0.03*vec3(snoise(p*5.0+uSeed),snoise(p*5.0+uSeed+3.0),snoise(p*5.0+uSeed+6.0));
    float erg=smoothstep(-0.05,-0.2,n)*smoothstep(-0.1,0.2,m);
    float dune=pow(0.5+0.5*sin(dot(q,normalize(vec3(0.4,1.0,0.3+sr.y)))*mix(260.0,360.0,sr.z)+4.0*m+3.0*d),3.0);
    col*=1.0-0.18*dune*erg+0.06*erg;
    float canyon=pow(1.0-abs(snoise(q*vec3(2.0,3.5,2.0)+uSeed+4.0)),22.0)+0.6*pow(1.0-abs(snoise(q*6.0+uSeed+8.0)),26.0);
    canyon=clamp(canyon*1.4,0.0,1.0)*smoothstep(-0.1,0.08,n);
    col=mix(col,dark*0.55,canyon*0.85);
    float flat_=smoothstep(0.18,0.3,fbm(p*2.2+uSeed+60.0,3))*smoothstep(-0.02,-0.15,n)*(1.0-erg);
    col=mix(col,salt*(0.95+0.08*d),flat_);
    float cr=craters(p,4.0,2);
    col*=1.0+0.1*cr+0.08*d;
    rough=mix(0.95,0.7,flat_);
    h=0.5+0.15*n+0.15*terr*mesa+0.02*dune*erg-0.3*canyon+0.12*cr-0.05*flat_;
  } else if(uType==26){ // exo: terran world
    vec3 sr=seedHash(3.0);
    float n=fbm(p*mix(1.1,2.1,sr.y)+uSeed,7);
    float m=fbm(p*3.0+uSeed+31.0,5);
    float d=fbm(p*14.0+uSeed+7.0,5);
    float sea=mix(-0.10,0.18,sr.x);
    float elev=n-sea;
    float iceL=uIce>=0.0?mix(1.05,0.55,uIce):mix(0.97,0.86,sr.z);
    vec3 ocean=mix(vec3(0.05,0.30,0.48),vec3(0.06,0.32,0.40),sr.z);
    if(elev<0.0){
      float depth=clamp(-elev/0.28,0.0,1.0);
      col=mix(ocean,vec3(0.012,0.05,0.18),sqrt(depth));
      col*=0.95+0.1*d;
      rough=0.38; h=0.2;
    } else {
      vec3 veg=mix(uTint,uTint*0.45,smoothstep(-0.25,0.3,m));
      float arid=exp(-pow((lat-mix(0.25,0.45,sr.y))/0.16,2.0))*smoothstep(0.1,-0.3,m+0.25*(sr.x-0.5));
      vec3 desert=mix(vec3(0.80,0.66,0.46),vec3(0.70,0.45,0.30),sr.z);
      col=mix(veg,desert,clamp(arid*1.6,0.0,1.0));
      col=mix(col,vec3(0.42,0.37,0.32),smoothstep(0.14,0.30,elev+0.05*d));
      col=mix(col,vec3(0.95,0.96,0.98),smoothstep(0.80,0.88,lat+0.5*(0.92-iceL)+elev*0.9+0.05*d));
      col*=0.9+0.25*d;
      col=mix(vec3(0.75,0.72,0.55),col,smoothstep(0.0,0.012,elev));
      rough=0.95; h=0.22+elev*1.6+0.05*d;
      gLand=1.0; gHab=(1.0-clamp(arid*1.6,0.0,1.0))*(1.0-smoothstep(0.14,0.26,elev))*(1.0-smoothstep(iceL-0.25,iceL-0.1,lat));
    }
    float ice=smoothstep(iceL,iceL+0.035,lat+0.07*d+0.06*m);
    col=mix(col,vec3(0.93,0.95,0.98),ice); rough=mix(rough,0.75,ice); h=mix(h,0.3+0.03*d,ice); gHab*=1.0-ice;
    gRel=elev*1.6+0.05*d*smoothstep(0.0,0.05,elev);
    gGround=vec4(step(elev,0.0)*(1.0-ice),max(ice,step(0.0,elev)*smoothstep(0.80,0.88,lat+0.5*(0.92-iceL)+elev*0.9+0.05*d)),
      clamp(exp(-pow((lat-mix(0.25,0.45,sr.y))/0.16,2.0))*smoothstep(0.1,-0.3,m+0.25*(sr.x-0.5))*1.6,0.0,1.0),0.0);
  } else if(uType==27){ // exo: ocean world
    vec3 sr=seedHash(4.0);
    float n=fbm(p*1.6+uSeed,5), d=fbm(p*12.0+uSeed,4);
    vec3 deep=mix(vec3(0.015,0.07,0.22),uTint*0.25,0.4);
    vec3 shal=mix(vec3(0.10,0.45,0.55),uTint*0.8,0.3);
    float chain=pow(ridged(p*mix(1.5,2.5,sr.x)+uSeed+3.0,3),5.0);
    float isl=chain*(0.55+0.7*fbm(p*7.0+uSeed+5.0,4))*smoothstep(-0.2,0.3,fbm(p*1.2+uSeed+9.0,3))+0.3*fbm(p*5.0+uSeed+8.0,4);
    float shelf=smoothstep(0.25,0.45,isl);
    float land=smoothstep(0.45,0.48,isl);
    col=mix(deep*(0.9+0.15*n),shal,shelf*0.8);
    col=mix(col,mix(vec3(0.25,0.40,0.15),vec3(0.55,0.48,0.34),d+0.5)*(0.85+0.3*d),land);
    rough=mix(0.35,0.95,land);
    float iceL=uIce>=0.0?mix(1.05,0.5,uIce):mix(1.05,0.78,sr.z);
    float ice=smoothstep(iceL,iceL+0.04,lat+0.05*d+0.05*n);
    col=mix(col,vec3(0.90,0.94,0.98),ice); rough=mix(rough,0.7,ice);
    h=0.2+0.4*land+0.1*ice+0.02*d;
    gRel=(isl-0.465)*0.5;
    gGround=vec4((1.0-land)*(1.0-ice),ice,0.0,0.0);
  } else if(uType==28){ // exo: ice world
    vec3 sr=seedHash(5.0);
    float n=fbm(p*2.0+uSeed,5), m=fbm(p*3.5+uSeed+9.0,5), d=fbm(p*12.0+uSeed,4);
    col=mix(vec3(0.93,0.96,1.0),vec3(0.66,0.80,0.95),smoothstep(-0.25,0.45,n));
    float chaos=smoothstep(mix(0.15,0.35,sr.x),0.5,m);
    col=mix(col,uTint*(0.55+0.3*d),chaos*0.75);
    float l=lineae(p,mix(0.7,1.1,sr.y));
    col=mix(col,uTint*0.6,l*0.6);
    float cr=craters(p,4.0,2)*0.6;
    col*=1.0+0.06*d+0.08*cr;
    rough=mix(0.55,0.9,chaos);
    h=0.5-0.25*l+0.04*d+0.1*cr+0.06*chaos;
  } else if(uType==29){ // exo: ecumenopolis
    vec3 lit; city(p,col,rough,h,lit);
  } else if(uType==30){ // exo: hot Jupiter
    vec3 sr=seedHash(6.0);
    vec3 g=gasFlow(p,mix(6.0,10.0,sr.x),1.4);
    col=mix(mix(vec3(0.13,0.03,0.03),vec3(0.36,0.10,0.06),g.x),vec3(0.66,0.30,0.15),smoothstep(0.55,0.95,g.x));
    col=mix(col,col*vec3(0.75,0.6,0.9),g.y*0.6);
    col*=mix(vec3(1.0),uTint*1.7,0.4);
    float hs=dot(p,normalize(dirLL(0.0,195.0)+0.0));
    float hot=smoothstep(-0.1,1.0,hs);
    col=mix(col*0.7,col*1.25+vec3(0.55,0.22,0.06)*hot*hot,hot);
    col+=vec3(0.35,0.12,0.03)*pow(max(hs,0.0),6.0);
  } else if(uType==31){ // exo: gas giant
    vec3 sr=seedHash(7.0);
    vec3 g=gasFlow(p,mix(8.0,16.0,sr.y),mix(0.6,1.5,sr.x));
    col=mix(uTint*0.62,mix(uTint,vec3(0.97,0.95,0.92),0.62),smoothstep(0.1,0.85,g.x));
    col=mix(col,col*mix(vec3(0.92,0.62,0.45),vec3(0.62,0.74,0.95),step(0.75,sr.z)),g.y*0.55);
    for(int i=0;i<3;i++){
      vec3 s=seedHash(10.0+float(i));
      float w=mix(0.06,0.2,s.z*s.z);
      float sp=spot(p,(s.x-0.5)*1.4,s.y*6.283,w,w*0.5);
      float sw=0.5+0.5*snoise(vec3(p.x*14.0,p.y*30.0,p.z*14.0)+uSeed+float(i));
      vec3 sc=s.z>0.5?mix(uTint*vec3(1.1,0.6,0.45),uTint,sw*0.5):vec3(0.96,0.95,0.92);
      col=mix(col,sc,sp*0.85);
    }
    col=mix(col,uTint*0.55,smoothstep(0.80,1.0,lat)*0.6);
  } else if(uType==32){ // exo: ice giant
    vec3 sr=seedHash(8.0);
    vec3 g=gasFlow(p,mix(4.0,7.0,sr.y),0.7);
    col=mix(uTint*0.8,mix(uTint,vec3(1.0),0.24),g.x);
    col=mix(col,mix(uTint,vec3(1.0),0.35),smoothstep(0.6,0.98,lat)*0.4);
    if(sr.z>0.45) col=mix(col,uTint*0.45,spot(p,-0.4+0.3*sr.x,sr.y*6.283,0.18,0.09)*0.8);
    float streak=smoothstep(0.86,0.98,ridged(vec3(p.x*1.6,p.y*15.0+0.4*g.z,p.z*1.6)+uSeed,4))*smoothstep(0.1,0.6,snoise(p*2.3+uSeed));
    col=mix(col,vec3(0.95,0.97,1.0),streak*0.5*sr.z);
  } else if(uType==33){ // rocky generic: airless cratered rock
    vec3 sr=seedHash(9.0);
    float n=fbm(p*2.2+uSeed,5), d=fbm(p*11.0+uSeed,3);
    float mar=smoothstep(0.10,0.30,fbm(p*1.3+uSeed,5)+0.06*d-0.25*sr.x);
    float cr=craters(p,mix(2.0,3.5,sr.y),4)*mix(1.0,0.4,mar);
    col=mix(uTint,uTint*0.55,mar)*(1.0+0.25*n+0.1*d+0.28*cr);
    col+=vec3(0.2)*smoothstep(0.3,0.6,cr);
    h=0.5+0.28*cr+0.1*n-0.05*mar;
  } else { // dark rock (Phobos, Deimos)
    float n=fbm(p*2.5+uSeed,5), d=fbm(p*10.0+uSeed,4);
    float cr=craters(p,2.0,4);
    col=vec3(0.30,0.27,0.24)*(1.0+0.3*n+0.12*d+0.35*cr);
    h=0.5+0.35*cr+0.15*n;
  }
}
#ifdef REAL_CLOUDS
uniform sampler2D tClouds;
#endif
float cloudCover(vec3 p){
#ifdef REAL_CLOUDS
  if(uType==2){ float c=textureLod(tClouds,vec2(texU(p),0.5+asin(clamp(p.y,-1.0,1.0))/3.14159265359),0.0).r; return c*c; }     // as weather satellites saw them
#endif
  vec3 q=p+0.18*vec3(fbm(p*2.5+11.0,4),fbm(p*2.5+23.0,4),fbm(p*2.5+37.0,4));
  float c=fbm(q*vec3(2.6,4.2,2.6)+uSeed,7);
  float fine=fbm(q*18.0+uSeed,4);
  float itcz=0.12*exp(-pow(p.y/0.12,2.0))+0.1*exp(-pow((abs(p.y)-0.7)/0.15,2.0));
  if(uType==27){ // ocean world: thick zonal bands
    float cb=fbm(vec3(q.x*2.0,q.y*9.0,q.z*2.0)+uSeed+3.0,6);
    float bands=0.25*sin(p.y*mix(10.0,16.0,seedHash(4.0).y)+3.0*cb);
    return smoothstep(0.0,0.4,0.6*cb+0.4*c+itcz+0.1*fine+bands+0.08)*0.97;
  }
  if(uType==26) return smoothstep(0.02,0.42,c+itcz+0.12*fine-0.08+0.12*seedHash(3.0).x)*0.95;
  return smoothstep(0.02,0.42,c+itcz+0.12*fine-0.02)*0.95;
}
void ground(vec3 p,out vec3 col,out float h,out float rough){
#ifdef REAL_WORLD
  vec2 uv=vec2(texU(p),0.5+asin(clamp(p.y,-1.0,1.0))/3.14159265359);
  if(uWorld.y<0.5) surface(p,col,h,rough); else { rough=1.0; h=textureLod(tWorldKm,uv,0.0).r*uWorld.x+0.012*fbm(p*40.0,4); }
  col=pow(textureLod(tWorld,uv,uWorld.z).rgb,vec3(1.0/2.2))*(1.0+0.05*fbm(p*300.0,3));
  if(uWorld.y>0.5) gRel=h;
#else
  surface(p,col,h,rough);
#endif
}
void main(){
  float phi=vUv.x*6.28318530718, th=(1.0-vUv.y)*3.14159265359;
  float st=sin(th), ct=cos(th), sp=sin(phi), cp=cos(phi);
  vec3 p=vec3(-cp*st,ct,sp*st);
  if(uPatch>0.5) p=normalize(uC+uE*(vUv.x*2.0-1.0)+uN*(vUv.y*2.0-1.0));
  vec3 col; float h; float rough;
  if(uMode==0){
    ground(p,col,h,rough);
    gl_FragColor=vec4(pow(clamp(col,0.0,1.0),vec3(2.2)),rough);
  } else if(uMode==1){
    ground(p,col,h,rough);
    gl_FragColor=vec4(h,h,h,1.0);
  } else if(uMode==2){
    gl_FragColor=vec4(1.0,1.0,1.0,cloudCover(p));
  } else if(uMode==4){ // relief, packed into 24 bits (range -2..2)
    ground(p,col,h,rough);
    float v=clamp((gRel>-90.0?gRel:h)*0.25+0.5,0.0,0.999999);
    vec3 e=fract(v*vec3(1.0,255.0,65025.0)); e-=e.yzz*vec3(1.0/255.0,1.0/255.0,0.0);
    gl_FragColor=vec4(e,1.0);
  } else if(uMode==5){ // colour as seen (not linearised)
    ground(p,col,h,rough);
    gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
  } else if(uMode==6){
    ground(p,col,h,rough);
    gl_FragColor=clamp(gGround,0.0,1.0);
  } else { // night lights (exo_city, exo_terran)
    vec3 lit=vec3(0.0);
    if(uType==29){ vec3 dc; city(p,dc,rough,h,lit); }
    else if(uType==26){
      ground(p,col,h,rough);
      if(gLand*gHab>0.01){
        vec3 dc; city(p,dc,rough,h,lit);
        float pop=smoothstep(0.05,0.45,fbm(p*5.0+uSeed+50.0,5)+0.15*fbm(p*20.0+uSeed,3));
        lit*=gLand*gHab*pop*1.3;
      }
    }
    gl_FragColor=vec4(pow(clamp(lit,0.0,1.0),vec3(2.2)),1.0);
  }
}
`;

// height map -> tangent-space normal map (cheap: 4 texture taps instead of re-evaluating the surface)
const NORMAL_FRAG = /* glsl */ `
uniform sampler2D tH; uniform vec2 uPx; uniform float uBump; varying vec2 vUv;
void main(){
  float st=max(sin((1.0-vUv.y)*3.14159265359),0.03);
  float hl=texture2D(tH,vUv-vec2(uPx.x,0.0)).r, hr=texture2D(tH,vUv+vec2(uPx.x,0.0)).r;
  float hd=texture2D(tH,vUv-vec2(0.0,uPx.y)).r, hu=texture2D(tH,vUv+vec2(0.0,uPx.y)).r;
  float du=(hr-hl)/(2.0*uPx.x*6.28318530718*st), dv=(hu-hd)/(2.0*uPx.y*3.14159265359);
  gl_FragColor=vec4(normalize(vec3(-du*uBump,-dv*uBump,1.0))*0.5+0.5,1.0);
}`;

export function createBaker(renderer) {
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const common = {
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  };
  const uniforms = { uMode: { value: 0 }, uSeed: { value: 0 }, uTint: { value: new THREE.Vector3(0.6, 0.6, 0.6) }, uIce: { value: -1 },
    tMars: { value: null }, tMarsKm: { value: null }, uMarsLod: { value: 0 }, uTerra: { value: new THREE.Vector4(0, 0, 0, 0.9) }, uTerra2: { value: new THREE.Vector2(0, 12) },
    tEarth: { value: null }, tRelief: { value: null }, tClouds: { value: null }, uLod: { value: 0 },
    tWorld: { value: null }, tWorldKm: { value: null }, uWorld: { value: new THREE.Vector3() },
    uPatch: { value: 0 }, uC: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() } };
  let mars = null;        // Mars as measured, likewise (setMars)
  let globe = null;       // the real Earth's maps, once they are there (setGlobe)
  const mats = new Map(); // one specialised program per texture type
  const worlds = new Map(); // worlds as they were mapped, by name (setWorld)
  const matFor = (type, mapped = false) => {
    const key = mapped ? `${type} mapped` : type;
    if (!mats.has(key)) mats.set(key, new THREE.ShaderMaterial({ ...common, fragmentShader: BAKE_FRAG, defines: { uType: type, ...(type === TEX.earth && globe && { REAL_EARTH: '', ...(globe.clouds && { REAL_CLOUDS: '' }) }), ...(type === TEX.mars && mars && { REAL_MARS: '' }), ...(mapped && { REAL_WORLD: '' }) }, uniforms }));
    return mats.get(key);
  };
  const nmat = new THREE.ShaderMaterial({
    ...common, fragmentShader: NORMAL_FRAG,
    uniforms: { tH: { value: null }, uPx: { value: new THREE.Vector2() }, uBump: { value: 0.03 } },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), nmat);
  quad.frustumCulled = false;
  scene.add(quad);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function render(material, w, opts) {
    const rt = new THREE.WebGLRenderTarget(w, w / 2, { depthBuffer: false, ...opts });
    rt.texture.wrapS = THREE.RepeatWrapping;
    const before = renderer.getRenderTarget(); quad.material = material;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(before);
    return rt;
  }
  const final = (srgb) => ({
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
  });
  const finish = (rt) => { rt.texture.anisotropy = aniso; return rt.texture; };

  // The measured maps are only needed while something is painted from them. A few seconds later they leave the graphics card
  // (100 MB and more, a lot for a telephone); three brings them back by itself when they are asked for again.
  let resting = 0;
  const rest = () => { for (const k of ['tEarth', 'tRelief', 'tClouds', 'tMars']) uniforms[k].value?.dispose(); };
  function use(def, size = 0) {
    const u = uniforms;
    if (def.tex === 'earth' || def.tex === 'mars') { clearTimeout(resting); resting = setTimeout(rest, 4000); }
    if (globe && def.tex === 'earth') uniforms.uLod.value = size ? Math.max(0, Math.log2(globe.wide / size)) : 0;
    if (mars && def.tex === 'mars') {
      const t = def.terra; u.uMarsLod.value = size ? Math.max(0, Math.log2(mars.wide / size)) : 0;
      u.uTerra.value.set((t?.wet ? t.seaM : 0) / 1000, t?.warm ?? 0, t?.green ?? 0, t?.iceFrom ?? 0.9); u.uTerra2.value.set(t?.wet ? 1 : 0, (def.snowM ?? 12000) / 1000);
    }
    u.uSeed.value = def.seed || 0;
    if (def.tint) u.uTint.value.set(...def.tint); else u.uTint.value.set(0.6, 0.6, 0.6);
    u.uIce.value = def.ice ?? -1;
    const w = worlds.get(def.name);
    if (w) { u.tWorld.value = w.map; u.tWorldKm.value = w.km ?? null; u.uWorld.value.set(def.radiusKm * 1000 / Math.min(20000, 12 * def.radiusKm), w.km ? 1 : 0, size ? Math.max(0, Math.log2(w.map.image.width / size)) : 0); }
    return matFor(TEX[def.tex], !!w);
  }

  const HEIGHTS = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  function slopes(def, hrt, size) { const u = nmat.uniforms; u.tH.value = hrt.texture; u.uPx.value.set(1 / size, 2 / size); u.uBump.value = def.bump || 0.03; }

  // Returns { map (rgb = albedo, a = roughness), normalMap?, clouds?, lights? (sRGB night-side emissive) }
  // flat: no picture of the slopes; clouds: how wide theirs is
  function bake(def, size, { flat = false, clouds = size } = {}) {
    const u = uniforms, mat = use(def, size);
    u.uMode.value = 0;
    const rt = render(mat, size, final(true)), out = { map: finish(rt), rt };
    if (!flat && !GAS.has(def.tex)) {
      u.uMode.value = 1;
      const hrt = render(mat, size, HEIGHTS); slopes(def, hrt, size);
      out.nrt = render(nmat, size, final(false)); out.normalMap = finish(out.nrt);
      hrt.dispose();
    }
    if (def.clouds) { u.uMode.value = 2; out.clouds = finish(render(mat, clouds, final(false))); }
    if (def.tex === 'exo_city' || (def.tex === 'exo_terran' && def.lights)) {
      u.uMode.value = 3; out.lights = finish(render(mat, size, final(true)));
    }
    return out;
  }

  // The colours alone once more, into the picture that is already there (Mars changing colour, src/solar/terraform.js)
  // to: { rt, nrt } from bake(); relief: the slopes, too
  bake.again = (def, to, relief) => {
    const size = to.rt.width, mat = use(def, size), before = renderer.getRenderTarget(), draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(scene, cam); };
    uniforms.uMode.value = 0; draw(mat, to.rt);
    if (relief && to.nrt) { uniforms.uMode.value = 1; const hrt = render(mat, size, HEIGHTS); slopes(def, hrt, size); draw(nmat, to.nrt); hrt.dispose(); }
    renderer.setRenderTarget(before);
  };
  // one more layer of clouds for a world that had none
  bake.clouds = (def, size) => { const mat = use(def, size); uniforms.uMode.value = 2; return finish(render(mat, size, final(false))); };

  // The same pattern again, but only a square around one spot, read back for the ground there (src/surface/site.js).
  // at: { c, e, n } unit vectors to the spot, east and north, in the globe's own axes; half: half the square's width
  // in radii. Returns n x n values, row 0 in the south, column 0 in the west: rgb 0..1 as seen from orbit, relief
  // (sea level at 0 on worlds with a sea), and sea / ice / dry / hot, 0..1 each.
  bake.patch = (def, at, half, n) => {
    const u = uniforms, mat = use(def), rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const before = renderer.getRenderTarget(), read = (mode) => {
      const px = new Uint8Array(4 * n * n);
      u.uMode.value = mode; quad.material = mat;
      renderer.setRenderTarget(rt); renderer.render(scene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, n, n, px);
      return px;
    };
    u.uPatch.value = 1; u.uC.value.set(...at.c); u.uE.value.set(...at.e).multiplyScalar(half); u.uN.value.set(...at.n).multiplyScalar(half);
    const c = read(5), h = read(4), g = read(6), N = n * n;
    u.uPatch.value = 0; renderer.setRenderTarget(before); rt.dispose();
    const out = { n, half, mapped: worlds.has(def.name), real: !!globe && def.tex === 'earth', measured: (!!globe && def.tex === 'earth') || (!!mars && def.tex === 'mars') || !!worlds.get(def.name)?.km, rgb: new Float32Array(3 * N), relief: new Float32Array(N), ground: new Float32Array(4 * N) };
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) out.rgb[3 * i + k] = c[4 * i + k] / 255;
      out.relief[i] = 4 * (h[4 * i] / 255 + h[4 * i + 1] / 65025 + h[4 * i + 2] / 16581375 - 0.5);
      for (let k = 0; k < 4; k++) out.ground[4 * i + k] = g[4 * i + k] / 255;
    }
    return out;
  };

  // The same square as a picture that stays on the graphics card: mode 0 the colours, 2 the clouds.
  bake.view = (def, at, half, n, mode = 0) => {
    const u = uniforms, mat = use(def), rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, ...final(mode === 0) }), before = renderer.getRenderTarget();
    u.uPatch.value = 1; u.uC.value.set(...at.c); u.uE.value.set(...at.e).multiplyScalar(half); u.uN.value.set(...at.n).multiplyScalar(half);
    u.uMode.value = mode; quad.material = mat; const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(before); renderer.toneMapping = tm;
    u.uPatch.value = 0; rt.texture.anisotropy = aniso; return rt;
  };

  // The Earth is painted from maps instead of made up. g: from loadGlobe in src/earth/data.js
  bake.setGlobe = (g) => {
    globe = { ...g, wide: g.colour.width }; bake.coverAt = g.coverAt;
    const colour = new THREE.Texture(g.colour), n = g.width * g.height, px = new Uint16Array(2 * n), half = THREE.DataUtils.toHalfFloat;
    Object.assign(colour, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace, flipY: false, needsUpdate: true });
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) {
      const i = y * g.width + x, o = 2 * ((g.height - 1 - y) * g.width + x);
      px[o] = half(g.metres[i] / 1000); px[o + 1] = half(g.land[i] / 255);
    }
    const relief = new THREE.DataTexture(px, g.width, g.height, THREE.RGFormat, THREE.HalfFloatType);
    Object.assign(relief, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, needsUpdate: true });
    if (g.clouds) {
      const c = uniforms.tClouds.value = new THREE.Texture(g.clouds);
      Object.assign(c, { minFilter: THREE.LinearFilter, generateMipmaps: false, wrapS: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace, flipY: false, needsUpdate: true });
    }
    uniforms.tEarth.value = colour; uniforms.tRelief.value = relief;
    mats.get(TEX.earth)?.dispose(); mats.delete(TEX.earth);
  };
  // Mars as well. g: from loadMars in src/earth/data.js
  bake.setMars = (g) => {
    mars = { ...g, wide: g.colour.width };
    const colour = new THREE.Texture(g.colour), px = new Uint16Array(g.width * g.height), half = THREE.DataUtils.toHalfFloat;
    Object.assign(colour, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace, flipY: false, needsUpdate: true });
    for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) px[(g.height - 1 - y) * g.width + x] = half(g.metres[y * g.width + x] / 1000);
    const relief = new THREE.DataTexture(px, g.width, g.height, THREE.RedFormat, THREE.HalfFloatType);
    Object.assign(relief, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, needsUpdate: true });
    uniforms.tMars.value = colour; uniforms.tMarsKm.value = relief;
    mats.get(TEX.mars)?.dispose(); mats.delete(TEX.mars);
  };
  bake.hasMars = () => !!mars; bake.marsKm = () => uniforms.tMarsKm.value;
  // a world by name, as mapped: { map, km } from src/solar/worlds.js; null: made up again
  bake.setWorld = (name, w) => { if (w) worlds.set(name, w); else worlds.delete(name); };
  return bake;
}
