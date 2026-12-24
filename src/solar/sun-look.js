// How the Sun looks: a boiling surface with cells, spots and bright patches, a darker edge, and the corona around it.
//
// Its brightness follows how large it is in the picture. From far away it is far brighter than anything else and burns
// out to white; close up one looks through a filter, or there would be nothing to see but white. The true ratio (a
// sunlit planet is some 100,000 times dimmer) fits into no picture. Low quality keeps the plain disc and its soft glow.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';
import { HDR } from '../common/picture.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// color: another star's, instead of the Sun's own
export function sunMaterial({ LOG_V, LOG_F, LOW, time, color = null }) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uTint: { value: new THREE.Vector3(...(color ?? [1, 1, 1])) }, uGiant: { value: 0 }, uHdr: HDR, uHot: { value: 0 } },
    defines: { ...(LOW && { LOW: 1 }), ...(color && { STAR: 1 }) },
    vertexShader: `${LOG_V} varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `${LOG_F} uniform float uTime, uGiant, uHdr, uHot; uniform vec3 uTint; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      ${NOISE_GLSL}
      #ifdef STAR
      #define STARK 1.0
      #else
      #define STARK 0.0
      #endif
      void main(){
        #include <logdepthbuf_fragment>
        float t=uTime*0.04;
        #ifdef LOW
        float n=fbm(vP*3.0+vec3(0.0,t,0.0),3);
        float g=snoise(vP*26.0+vec3(t*3.0,0.0,t*2.0))*0.6, spots=0.0;
        #else
        float n=fbm(vP*3.0+vec3(0.0,t,0.0),5);
        float g=snoise(vP*26.0+vec3(t*3.0,0.0,t*2.0))*0.5+snoise(vP*60.0-vec3(0.0,t*4.0,0.0))*0.25;
        float spots=smoothstep(0.42,0.6,fbm(vP*5.0+vec3(t*0.5),4));
        #endif
        // a giant has a few huge bubbles of rising gas instead of millions of small ones, and no such spots
        float cells=uGiant>0.0?fbm(vP*1.7+vec3(t*0.6,0.0,t*0.4),4):0.0;
        float v=0.62-0.14*uGiant+0.5*mix(n,cells*1.5,uGiant)+0.16*g*(1.0-0.75*uGiant)-0.5*spots*(1.0-uGiant);
        vec3 c=mix(vec3(1.0,0.36,0.03),vec3(1.0,0.78,0.30),clamp(v,0.0,1.0));
        c=mix(c,vec3(1.0,0.97,0.85),smoothstep(0.85,1.25,v));
        #ifdef STAR
        c=vec3(0.5+0.42*clamp(v,0.0,1.3));
        #endif
        float mu=max(dot(normalize(vN),normalize(vV)),0.0);
        float edge=mix(0.45+0.75*pow(mu,0.5),0.16+0.94*pow(mu,0.75),uGiant);
        c*=edge*uTint*1.25;
        #ifndef LOW
        if(uHdr>0.5){
          // threads of hot gas between the cells, brighter towards the edge (faculae)
          float f=1.0-abs(snoise(vP*11.0+n*1.5+vec3(0.0,t*1.5,0.0)));
          c+=mix(vec3(0.45,0.24,0.07),vec3(0.2),STARK)*uTint*pow(f,5.0)*(0.3+0.5*(1.0-mu))*(1.0-uGiant)*(1.0-spots);
          c=mix(c*0.8,mix(vec3(1.0,0.95,0.86),vec3(1.0),STARK)*uTint*(13.0+2.0*n)*(0.7+0.3*edge),uHot);
        }
        #endif
        gl_FragColor=vec4(c,1.0);
      }`,
  });
}

// A sheet facing the camera, eight solar radii wide, that carries the corona: streamers along the Sun's magnetic field,
// longer near its equator, fading with distance. The disc covers its middle (the sheet stands behind it).
const REACH = 8;
export function createCorona({ LOG_V, LOG_F, time, star = false }) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * REACH, 2 * REACH), new THREE.ShaderMaterial({
    uniforms: { uTime: time, uTint: { value: new THREE.Vector3(1, 1, 1) }, uK: { value: 0 }, uAxis: { value: 0 }, uStar: { value: star ? 1 : 0 } },
    vertexShader: `${LOG_V} varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `${LOG_F} uniform float uTime, uK, uAxis, uStar; uniform vec3 uTint; varying vec2 vP; ${NOISE_GLSL}
      void main(){
        #include <logdepthbuf_fragment>
        float r=length(vP); if(r>${REACH.toFixed(1)}||r<0.9) discard;
        vec2 d=vP/r; float ca=cos(uAxis), sa=sin(uAxis), lat=abs(dot(d,vec2(-sa,ca)));       // 0: over the equator, 1: over a pole
        float t=uTime*0.012+uStar*37.3*uTint.r, h=r-1.0;
        float s=0.5+0.5*snoise(vec3(d*2.2,t+h*0.10)), f=0.5+0.5*snoise(vec3(d*8.0,t*1.6+h*0.16)), q=0.5+0.5*snoise(vec3(d*24.0,t*2.0+h*0.2));
        float ray=(0.30+0.9*s*s)*(0.62+0.38*f)*(0.84+0.16*q);
        ray*=mix(1.25,0.55,smoothstep(0.25,0.95,lat));
        float fall=0.55*exp(-max(h,0.0)*7.0)+0.62/pow(max(r,1.0),2.3)*ray*ray*1.5;
        fall*=smoothstep(${REACH.toFixed(1)},3.5,r);
        // the thin red rim, and loops of gas standing on it
        float loops=smoothstep(0.35,0.9,snoise(vec3(d*5.5,t*2.0)))*smoothstep(0.16,0.0,h)*0.9;
        vec3 c=mix(mix(vec3(1.0,0.90,0.76),vec3(1.0,0.62,0.30),exp(-max(h,0.0)*2.2))*fall+vec3(1.0,0.26,0.10)*loops, vec3(fall), uStar);
        gl_FragColor=vec4(c*uTint*uK,1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.renderOrder = 1; m.visible = false;
  return m;
}

// Sets everything for this picture. R: radius as drawn, dist: from the camera, fovY in degrees; k: how far it is shown
export function lightSun({ mesh, glow, corona, camera, at, R, axis, k, aging = false }) {
  const dist = camera.position.distanceTo(at), share = R / Math.max(dist, R) / Math.tan(camera.fov * Math.PI / 360);     // of half the height of the picture
  const u = mesh.material.uniforms;
  u.uHot.value = aging ? 0 : 1 - smooth(0.035, 0.2, share);
  if (!corona) return;
  corona.visible = k > 0.003 && share > 0.004;
  if (!corona.visible) return;
  corona.position.copy(at); corona.quaternion.copy(camera.quaternion); corona.scale.setScalar(R);
  const cu = corona.material.uniforms; cu.uK.value = k * (HDR.used ? 1 + 0.6 * u.uHot.value : 0.5); cu.uTint.value.copy(u.uTint.value);
  const a = tmp.copy(axis).applyQuaternion(tmpQ.copy(camera.quaternion).invert()); cu.uAxis.value = Math.atan2(-a.x, a.y);
  // the old round glow stays as a faint veil: the bloom does the rest
  if (HDR.used) glow.material.opacity *= 0.16;
}
const tmp = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
