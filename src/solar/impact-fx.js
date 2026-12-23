// What planet billiards looks like: glowing pieces with trails, dust in the colours of the two worlds, a shock ring, and a
// crust that cools down. All of the look is invented; where the pieces are comes from shards.js.
// Everything is placed by the caller each frame, because the scene's origin moves. Cheap on purpose (phones): a hit costs two
// draw calls, all the pieces together one, all the trails together one.
import * as THREE from 'three';
import { NOISE_GLSL } from '../textures.js';
import { MAX_SHARDS } from './shards.js';

const BURSTS = 3, CRUSTS = 3, COMETS = 4, LINKS = 36, TICK = 0.045, LIFE = 7, COOL = 26; // seconds
const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

export function createImpactFx({ scene, U, LOG_V, LOG_F, LOW }) {
  // --- trails: ribbons that face the camera -----------------------------------------------------------
  function ribbons(strips, links) {
    const n = strips * links * 2, geo = new THREE.BufferGeometry(), index = [], side = new Float32Array(n), along = new Float32Array(n);
    const pos = new Float32Array(3 * n), tan = new Float32Array(3 * n), col = new Float32Array(3 * n), wide = new Float32Array(n);
    for (let s = 0; s < strips; s++) for (let k = 0; k < links; k++) {
      const a = 2 * (s * links + k); side[a] = -1; side[a + 1] = 1; along[a] = along[a + 1] = k / (links - 1);
      if (k) index.push(a - 2, a - 1, a, a - 1, a + 1, a);
    }
    for (const [name, array, size] of [['position', pos, 3], ['aTan', tan, 3], ['aCol', col, 3], ['aWide', wide, 1], ['aSide', side, 1], ['aAlong', along, 1]]) geo.setAttribute(name, new THREE.BufferAttribute(array, size));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { uPx: { value: 0.001 }, uFlow: { value: 0 }, uDash: { value: 0 } },
      vertexShader: `${LOG_V} attribute vec3 aTan; attribute vec3 aCol; attribute float aWide; attribute float aSide; attribute float aAlong; uniform float uPx; varying vec3 vC; varying vec2 vS;
        void main(){ vC=aCol; vS=vec2(aSide,aAlong);
          vec4 mv=modelViewMatrix*vec4(position,1.0); vec3 t=mat3(modelViewMatrix)*aTan; vec3 n=cross(normalize(t+vec3(1e-9,0.0,0.0)),normalize(mv.xyz)); float l=length(n);
          if(l>1e-4) mv.xyz+=n/l*aSide*aWide*uPx*max(-mv.z,0.0);
          gl_Position=projectionMatrix*mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOG_F} uniform float uFlow; uniform float uDash; varying vec3 vC; varying vec2 vS;
        void main(){
          #include <logdepthbuf_fragment>
          float core=1.0-abs(vS.x), a=mix(pow(1.0-vS.y,1.6),0.45+0.55*smoothstep(0.35,0.6,abs(fract(vS.y*uDash-uFlow)-0.5)*2.0),step(0.5,uDash));
          gl_FragColor=vec4((vC*core*core*1.3+vec3(1.0,0.95,0.85)*pow(core,6.0)*0.8*(1.0-vS.y))*a,1.0);
        }` }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh);
    const c = new THREE.Color();
    return { mesh, links, commit() { for (const k of ['position', 'aTan', 'aCol', 'aWide']) geo.attributes[k].needsUpdate = true; },
      // at(k, out): point k of the strip, 0 = its head (scene units); count: how many there are
      strip(s, count, at, colour, width, fade = 1) {
        const p = [0, 0, 0], q = [0, 0, 0];
        for (let k = 0; k < links; k++) {
          const a = 6 * (s * links + k), here = Math.min(k, count - 1);
          if (count < 2) { for (let v = 0; v < 2; v++) wide[a / 3 + v] = 0; continue; }
          at(here, p); at(Math.min(here + 1, count - 1), q); if (here === count - 1) { at(here - 1, q); for (let j = 0; j < 3; j++) q[j] = 2 * p[j] - q[j]; }
          c.set(colour).multiplyScalar(fade);
          for (let v = 0; v < 2; v++) {
            for (let j = 0; j < 3; j++) { pos[a + 3 * v + j] = p[j]; tan[a + 3 * v + j] = p[j] - q[j]; }
            col[a + 3 * v] = c.r; col[a + 3 * v + 1] = c.g; col[a + 3 * v + 2] = c.b; wide[a / 3 + v] = k < count ? width : 0;
          }
        }
      } };
  }
  const tails = ribbons(MAX_SHARDS + COMETS, LINKS);
  const trail = () => ({ on: false, buf: new Float64Array(3 * LINKS), head: 0, count: 0, due: 0, colour: '#fff', width: 3, age: 0 });
  const shardTrails = Array.from({ length: MAX_SHARDS }, trail), comets = Array.from({ length: COMETS }, () => ({ ...trail(), body: -1 }));
  const pushPoint = (t, p) => { t.head = (t.head + LINKS - 1) % LINKS; t.buf.set(p, 3 * t.head); t.count = Math.min(LINKS, t.count + 1); };

  // --- the pieces --------------------------------------------------------------------------------------
  const rock = new THREE.IcosahedronGeometry(1, 2), P = rock.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = 0.8 + 0.22 * Math.sin(3.1 * x + 1) * Math.cos(2.7 * y) + 0.14 * Math.sin(5.3 * z + 2 * x); P.setXYZ(i, x * f, y * f * 0.86, z * f * 1.08); }
  rock.computeVertexNormals();
  const heat = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHARDS), 1), tint = new THREE.InstancedBufferAttribute(new Float32Array(3 * MAX_SHARDS), 3);
  rock.setAttribute('aHeat', heat); rock.setAttribute('aTint', tint);
  const LAVA = `float cracks(vec3 p){ float a=1.0-abs(snoise(p)), b=1.0-abs(snoise(p*2.3+4.0)); return pow(a,11.0)+0.45*pow(b,14.0); }
    vec3 glow(float t){ return vec3(1.6,0.10,0.02)*smoothstep(0.0,0.35,t)+vec3(0.9,0.62,0.06)*smoothstep(0.3,0.75,t)+vec3(0.3,0.6,0.7)*smoothstep(0.75,1.2,t); }`;
  const rocks = new THREE.InstancedMesh(rock, new THREE.ShaderMaterial({ uniforms: { uSun: { value: new THREE.Vector3() } },
    vertexShader: `${LOG_V} attribute float aHeat; attribute vec3 aTint; uniform vec3 uSun; varying vec3 vN; varying vec3 vP; varying vec3 vL; varying vec3 vT; varying float vH;
      void main(){ vH=aHeat; vT=aTint; vP=position; mat4 m=modelMatrix*instanceMatrix; vN=normalize(mat3(m)*normal); vec4 w=m*vec4(position,1.0); vL=normalize(uSun-w.xyz); gl_Position=projectionMatrix*viewMatrix*w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `${LOG_F} varying vec3 vN; varying vec3 vP; varying vec3 vL; varying vec3 vT; varying float vH;
      ${NOISE_GLSL} ${LAVA}
      void main(){
        #include <logdepthbuf_fragment>
        float c=cracks(vP*1.7+vT*9.0), t=vH*(0.16+1.0*c);
        vec3 stone=(vT*0.3+0.05)*(0.6+0.4*snoise(vP*4.0));
        gl_FragColor=vec4(stone*(0.05+0.95*max(dot(normalize(vN),vL),0.0))+glow(t),1.0);
        #include <colorspace_fragment>
      }` }), MAX_SHARDS);
  rocks.frustumCulled = false; rocks.visible = false; scene.add(rocks);

  // --- hits ---------------------------------------------------------------------------------------------
  const DUST = LOW ? 500 : 1500;
  const dustGeo = new THREE.BufferGeometry(), dir = new Float32Array(3 * DUST), rnd = new Float32Array(3 * DUST);
  let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < DUST; i++) {
    const flat = i % 3 === 0, z = (random() * 2 - 1) * (flat ? 0.12 : 1), a = random() * 6.2832, r = Math.sqrt(1 - z * z); // a third of it in a disc
    dir.set([r * Math.cos(a), z, r * Math.sin(a)], 3 * i); rnd.set([(flat ? 0.6 : 0.1) + 0.6 * random() ** (flat ? 1 : 2), random(), random()], 3 * i);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dir, 3)); dustGeo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 3));
  const quad = new THREE.PlaneGeometry(2, 2);
  const bursts = Array.from({ length: BURSTS }, () => {
    const uniforms = { uT: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uDots: { value: 1 }, uPower: { value: 1 }, uSeed: { value: random() * 9 } };
    const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({ ...add, uniforms,
      vertexShader: `${LOG_V} attribute vec3 aRnd; uniform float uT; uniform float uDots; uniform float uPower; uniform vec3 uA; uniform vec3 uB; varying vec3 vC;
        void main(){ float life=0.35+0.65*aRnd.y, k=clamp(uT/life,0.0,1.0);
          vec3 p=position*aRnd.x*(1.0-exp(-3.2*uT))*(0.7+0.5*uPower);
          vec3 hot=mix(vec3(1.0,0.93,0.75),vec3(1.0,0.45,0.08),smoothstep(0.0,0.16,k)), cool=aRnd.z<0.5?uA:uB;
          vC=mix(hot,cool,smoothstep(0.1,0.42,k))*(1.0-k)*(1.0-k)*(0.6+aRnd.z);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); gl_PointSize=uDots*(1.6+4.5*aRnd.z*aRnd.z)*(1.0-0.5*k);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOG_F} varying vec3 vC; void main(){
          #include <logdepthbuf_fragment>
          float d=length(gl_PointCoord-0.5)*2.0; gl_FragColor=vec4(vC*max(0.0,1.0-d*d),1.0); }` }));
    const flare = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...add, uniforms, depthTest: false,
      vertexShader: `${LOG_V} varying vec2 vU; void main(){ vU=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOG_F} uniform float uT; uniform float uPower; uniform float uSeed; uniform vec3 uA; uniform vec3 uB; varying vec2 vU;
        ${NOISE_GLSL}
        void main(){
          #include <logdepthbuf_fragment>
          float r0=length(vU); if(r0>1.0) discard;
          vec2 u=vU/max(r0,1e-3); float a=atan(vU.y,vU.x), n=snoise(vec3(u*1.6,uSeed+uT)), n2=snoise(vec3(vU*5.0,uSeed-uT*2.0)), r=r0*(1.0+0.10*n+0.05*n2); // torn, not drawn with a compass
          float e=1.0-exp(-3.6*uT), edge=smoothstep(1.0,0.7,r);
          float rays=0.55+0.45*sin(a*7.0+uSeed*5.0)*sin(a*11.0-uSeed*3.0)+0.25*sin(a*23.0+uSeed);
          float core=exp(-r*r*(26.0+500.0*uT))*2.6*exp(-9.0*uT)+exp(-r*5.0)*rays*1.1*exp(-7.0*uT);
          float w=0.012+0.05*e, ring=exp(-pow((r-0.92*e)/w,2.0))*exp(-3.4*uT), inner=exp(-pow((r-0.66*e)/(w*1.8),2.0))*exp(-4.2*uT);
          float cloud=smoothstep(-0.35,0.9,n2+0.5*n)*smoothstep(0.95*e,0.25*e,r)*exp(-4.0*uT);
          vec3 c=mix(uA,uB,0.5+0.5*n)*cloud*0.9+mix(vec3(1.0,0.45,0.12),vec3(1.0,0.88,0.66),clamp(core*0.8,0.0,1.0))*core+vec3(0.25,0.75,1.0)*ring*(0.55+0.45*n2)+vec3(0.75,0.25,1.0)*exp(-pow((r-0.86*e)/w,2.0))*exp(-3.4*uT)*0.6+mix(uA,uB,0.5+0.5*sin(a*3.0+uSeed))*inner*0.8;
          gl_FragColor=vec4(c*edge*uPower,1.0);
        }` }));
    for (const o of [dust, flare]) { o.visible = false; o.frustumCulled = false; o.renderOrder = 6; scene.add(o); }
    return { dust, flare, uniforms, age: 99, body: 0, size: 1 };
  });

  // --- a crust that glows and cools ----------------------------------------------------------------------
  const ball = new THREE.SphereGeometry(1.016, 48, 32);
  const crusts = Array.from({ length: CRUSTS }, () => {
    const mesh = new THREE.Mesh(ball, new THREE.ShaderMaterial({ ...add, uniforms: { uHeat: { value: 0 }, uSeed: { value: random() * 20 } },
      vertexShader: `${LOG_V} varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOG_F} uniform float uHeat; uniform float uSeed; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        ${NOISE_GLSL} ${LAVA}
        void main(){
          #include <logdepthbuf_fragment>
          float t=uHeat*(0.2+1.05*cracks(vP*2.1+uSeed)), rim=pow(1.0-max(dot(normalize(vN),normalize(vV)),0.0),2.5);
          gl_FragColor=vec4(glow(t)*smoothstep(0.0,0.12,uHeat)+vec3(1.0,0.35,0.08)*rim*uHeat,1.0);
        }` }));
    mesh.visible = false; mesh.renderOrder = 4;
    return { mesh, age: 99, body: -1 };
  });

  // --- where a throw would go -----------------------------------------------------------------------------
  const aim = ribbons(1, 160); aim.mesh.material.uniforms.uDash.value = 40; aim.mesh.material.depthTest = false;
  const ringMark = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: '#ff4fd8', ...add, depthTest: false, side: THREE.DoubleSide }));
  ringMark.visible = false; ringMark.renderOrder = 7; scene.add(ringMark);

  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), col = new THREE.Color();
  let clock = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');   // then without the glare
  const vivid = (c) => { const h = {}; col.set(c).getHSL(h); return col.setHSL(h.h, Math.min(1, h.s * 1.5 + 0.25), 0.55); }; // the catalogue's colours are pale
  return {
    // body: the one that is left; a, b: colours of both; size: how far the dust goes (scene units); power: 0.5 … 1.5
    hit(body, a, b, size, power, group) {
      const f = bursts.reduce((x, y) => (y.age > x.age ? y : x));
      f.age = 0; f.body = body; f.size = size; f.uniforms.uA.value.copy(vivid(a)); f.uniforms.uB.value.copy(vivid(b)); f.uniforms.uPower.value = calm.matches ? 0.25 : power;
      if (group && power >= 0.5) { const c = crusts.find((x) => x.body === body) ?? crusts.reduce((x, y) => (y.age > x.age ? y : x)); c.age = 0; c.body = body; group.add(c.mesh); }
    },
    comet(body, colour) { const c = comets.find((x) => x.body === body) ?? comets.reduce((x, y) => (y.age > x.age ? y : x)); Object.assign(c, { on: true, body, count: 0, age: 0, colour: `#${vivid(colour).getHexString()}`, width: 5 }); },
    // a new piece s with the colour of what it came from
    piece(s, colour) { const t = shardTrails[s]; Object.assign(t, { on: true, count: 0, age: 0, spin: random() * 6 }); col.set(colour); tint.setXYZ(s, col.r, col.g, col.b); tint.needsUpdate = true;
      t.colour = ['#ffb020', '#ff5a1f', '#ff2f7d', `#${vivid(colour).getHexString()}`][s % 4]; t.width = 3; },
    // path in AU (physics axes) or null; mark: { p: [x, y, z] in AU, r: scene units } or null
    aim: null,
    reset() {
      for (const b of bursts) { b.age = 99; b.dust.visible = b.flare.visible = false; }
      for (const c of crusts) { c.age = 99; c.body = -1; c.mesh.visible = false; c.mesh.removeFromParent(); }
      for (const t of [...shardTrails, ...comets]) { t.on = false; t.count = 0; t.age = 99; } for (const c of comets) c.body = -1;
      this.aim = null; tails.mesh.visible = rocks.visible = aim.mesh.visible = ringMark.visible = false;
    },
    // dt: real seconds, 0 while paused · origin: as in system.js · mag: how much bodies are enlarged
    update(dt, { sim, camera, origin, mag, posOf, sunPos, pixelRatio, height, live }) {
      clock += dt;
      const px = 2 * Math.tan((camera.fov * Math.PI) / 360) / height, S = sim.shards, scenePos = (p, k, out) => { out[0] = p[k] * U - origin[0]; out[1] = p[k + 2] * U - origin[1]; out[2] = -p[k + 1] * U - origin[2]; return out; };
      let any = false;
      for (const b of bursts) {
        b.age += dt; const on = b.age < LIFE; b.dust.visible = b.flare.visible = on; if (!on) continue;
        b.uniforms.uT.value = b.age / LIFE; b.uniforms.uDots.value = pixelRatio * Math.min(2, Math.max(1, height / 700));
        b.dust.position.copy(posOf(b.body)); b.dust.scale.setScalar(b.size); b.flare.position.copy(b.dust.position); b.flare.quaternion.copy(camera.quaternion); b.flare.scale.setScalar(b.size * 1.5);
      }
      for (const c of crusts) { c.age += dt; c.mesh.visible = c.age < COOL && c.body >= 0; c.mesh.material.uniforms.uHeat.value = 1.15 * Math.max(0, 1 - c.age / COOL) ** 1.6; }

      rocks.visible = !!S?.count; rocks.material.uniforms.uSun.value.copy(sunPos);
      const p = [0, 0, 0];
      shardTrails.forEach((t, s) => {
        const here = !!S && S.mass[s] > 0 && live;
        if (!here) { t.on = false; t.count = 0; tails.strip(s, 0); rocks.setMatrixAt(s, m4.makeScale(0, 0, 0)); return; }
        any = true; t.age += dt; t.due += dt; const a = 3 * s, f = 3 * S.from[s];
        // the trail is drawn as seen from the body it came off: with the way round the Sun in it, all would point the same way
        const rel = [0, 1, 2].map((k) => S.pos[a + k] - sim.pos[f + k]);
        if (t.due > TICK || !t.count) { t.due = 0; pushPoint(t, rel); }
        tails.strip(s, t.count + 1, (k, out) => { if (k === 0) return scenePos(S.pos, a, out); const q = 3 * ((t.head + k - 1) % LINKS); for (let j = 0; j < 3; j++) out[j] = t.buf[q + j] + sim.pos[f + j]; const [x, y, z] = out; out[0] = x * U - origin[0]; out[1] = z * U - origin[1]; out[2] = -y * U - origin[2]; return out; },
          t.colour, t.width, Math.max(0.25, 1 - t.age / 40));
        scenePos(S.pos, a, p); v3.fromArray(p);
        const r = Math.max(S.radius[s] * U * mag, 2.2 * px * camera.position.distanceTo(v3));
        q4.setFromEuler(e3.set(t.spin + clock * 0.9, t.spin * 2 + clock * 0.6, 0)); rocks.setMatrixAt(s, m4.compose(v3, q4, s3.setScalar(r))); heat.setX(s, 0.22 + 1.05 * Math.exp(-t.age / 9));
      });
      rocks.instanceMatrix.needsUpdate = true; heat.needsUpdate = true;
      comets.forEach((t, c) => {
        t.age += dt; t.due += dt;
        if (!t.on || t.age > 60 || !sim.alive[t.body] || !live) { t.on = false; tails.strip(MAX_SHARDS + c, 0); return; }
        any = true; const a = 3 * t.body; if (t.due > TICK || !t.count) { t.due = 0; pushPoint(t, [sim.pos[a], sim.pos[a + 1], sim.pos[a + 2]]); }
        tails.strip(MAX_SHARDS + c, t.count + 1, (k, out) => (k === 0 ? scenePos(sim.pos, a, out) : scenePos(t.buf, 3 * ((t.head + k - 1) % LINKS), out)), t.colour, t.width);
      });
      tails.mesh.visible = any; if (any) { tails.mesh.material.uniforms.uPx.value = px; tails.commit(); }

      const A = this.aim; aim.mesh.visible = !!A; ringMark.visible = !!A?.mark;
      if (A) {
        const n = Math.min(aim.links, A.steps + 1);
        aim.strip(0, n, (k, out) => scenePos(A.path, 3 * Math.round((k * A.steps) / (n - 1)), out), A.mark ? '#ff4fd8' : '#4fd8ff', 3.5);
        aim.mesh.material.uniforms.uPx.value = px; aim.mesh.material.uniforms.uFlow.value = (performance.now() / 700) % 1; aim.commit();
        if (A.mark) { scenePos(A.mark.p, 0, p); ringMark.position.fromArray(p); ringMark.quaternion.copy(camera.quaternion); ringMark.scale.setScalar(Math.max(A.mark.r * 1.5, 16 * px * camera.position.distanceTo(ringMark.position))); }
      }
    },
  };
}
