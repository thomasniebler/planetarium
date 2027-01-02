// Draws the invented galaxies beyond the surveys (beyond.js) round the camera, in a colour no measured galaxy has, and
// keeps them coming while it flies (beyond-stream.js). Off until somebody asks for it; then it costs a worker and the dots.
import * as THREE from 'three';
import { REL_GLSL } from './relativity.js';
import { EQ2SCENE as E } from './skymath.js';
import { CLASSES, allowed, bubbleAt, findGalaxy, nameOf } from './beyond.js';
import { createStream } from './beyond-stream.js';

const MPC = 1000;      // kpc, the page's unit
// how large the dots of a class are (kpc) and how much light they get: a choice for the eye. The small class shines most, for its
// threads are the ones close enough to be seen as threads
const SIZE = [90, 230, 640], LIGHT = [28, 7, 3];

export function createBeyond({ scene, rel, low = false }) {
  const reach = low ? 2 : 3, stream = createStream({ reach });      // (Low sees less far: the same galaxies, fewer of them)
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const parts = CLASSES.map(({ cell }, l) => {
    const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1000 }, uMin: { value: 3.3 }, uSize: { value: SIZE[l] }, uGain: { value: 0 }, uReach: { value: reach * cell * MPC }, ...rel },
      vertexShader: /* glsl */ `uniform float uScale, uMin, uSize, uGain, uReach; attribute float aTint; varying float vA; varying vec3 vCol; ${REL_GLSL}
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0); float D, far = length(mv.xyz); mv.xyz = aberrate(mv.xyz, D);
          gl_Position = projectionMatrix * mv;
          float px = uSize * uScale / max(far, 1e-3);
          float q = far / uReach;
          vA = uGain * min(1.3, 0.16 * pow(q, -1.8)) * (1.0 - smoothstep(0.6, 1.0, q));      // near ones stand out, the last ones fade, so that none pops up
          vCol = mix(vec3(0.78, 0.36, 1.0), vec3(0.3, 0.95, 0.95), aTint * aTint);
          gl_PointSize = clamp(px, uMin, 28.0);
          if (vA < 0.0008 || mv.z > 0.0) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
        }`,
      fragmentShader: 'varying float vA; varying vec3 vCol; void main(){ vec2 c = gl_PointCoord - 0.5; float d2 = dot(c, c) * 4.0; if (d2 > 1.0) discard; gl_FragColor = vec4(vCol * min(vA, 1.5) * exp(-d2 * 3.0), 1.0); }',
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    points.frustumCulled = false; points.matrixAutoUpdate = false; points.renderOrder = 1; group.add(points);
    return { l, cell, points, size: 0, n: 0, anchor: [0, 0, 0], keys: [] };
  });
  let hidden = null, on = false, at = [0, 0, 0];

  // all cells of a class in one list, relative to the camera's own cell
  function fill(part, set) {
    set.changed = false; part.n = 0; part.keys = []; if (!set.centre) return;
    let n = 0; for (const g of set.cells.values()) n += g.n;
    if (n > part.size) {
      part.size = Math.ceil(n * 1.3); part.points.geometry.dispose(); const g = part.points.geometry = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * part.size), 3)); g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(part.size), 1));
    }
    part.anchor = set.centre.map((i) => (i + 0.5) * part.cell); part.n = n; if (!n) return;
    const { position, aTint } = part.points.geometry.attributes; let j = 0;
    for (const g of set.cells.values()) {
      const o = g.c.map((i, k) => i * part.cell - part.anchor[k]), gone = hidden && hidden.level === part.l && hidden.c.join() === g.c.join() ? hidden.k : -1; part.keys.push([j, g]);
      for (let i = 0; i < g.n; i++, j++) { for (let k = 0; k < 3; k++) position.array[3 * j + k] = o[k] + g.at[3 * i + k]; if (g.id[i] === gone) position.array[3 * j] = 1e6; aTint.array[j] = g.tint[i]; }
    }
    part.points.geometry.setDrawRange(0, n); position.needsUpdate = aTint.needsUpdate = true;
  }
  const keyAt = (part, j) => { let lo = 0, hi = part.keys.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (part.keys[m][0] <= j) lo = m; else hi = m - 1; } const [from, g] = part.keys[lo]; return nameOf(part.l, g.c, g.id[j - from]); };

  return {
    get on() { return on; },
    // plain data for the panel and for scripts; bubble: the invented name of the empty bubble one is in, out there
    get state() { const s = stream.state; return { on, invented: true, ...s, most: stream.most, bubble: on && allowed(...at) ? bubbleAt(at) : null }; },
    find: (name) => { const g = findGalaxy(name); return g && { ...g, centre: g.at.map((x) => x * 1e6) }; },
    // the nearest one to a place (pc from the Sun), for the pace of the ship and for drawing it close up
    nearest() { const n = on ? stream.nearest(at) : null; return n && { key: nameOf(n.level, n.c, n.k), d: n.d * 1e6 }; },
    // a dot steps aside while its galaxy is drawn close up; returns the way back
    hide(name) { hidden = findGalaxy(name); const again = (l) => { if (l !== undefined) stream.sets[l].changed = true; }; again(hidden?.level); return () => { const l = hidden?.level; hidden = null; again(l); }; },
    sources: () => (group.visible ? parts.filter((p) => p.n).map((p) => { const a = p.points.geometry.attributes.position.array; return { n: p.n, origin: p.anchor.map((x) => x * 1e6), key: (j) => keyAt(p, j),
      at: (j, q) => { for (let k = 0; k < 3; k++) q[k] = a[3 * j + k] * 1e6; }, cost: (j, d) => (d > 0.9e6 * reach * p.cell ? null : 1.5 + 1.5 * Math.log10(1 + d / 1e7)) }; }) : []),
    // cam: pc from the Sun; z: how far the clock is turned back
    update({ want, cam, sunWorld, fade, pxScale, pixelRatio, brightness, z }) {
      const away = Math.hypot(...cam), f = want ? fade * Math.min(1, Math.max(0, (away - 1.5e6) / 6e6)) * (1 - Math.min(1, z / 5)) : 0;
      if (!want) { if (on) { stream.stop(); for (const p of parts) fill(p, stream.sets[p.l]); } on = false; group.visible = false; return; }
      on = true; for (let k = 0; k < 3; k++) at[k] = cam[k] / 1e6;
      group.visible = f > 0.002; if (!group.visible) return;      // (too close to home: nothing is worked out either)
      stream.update(at);
      for (const p of parts) {
        if (stream.sets[p.l].changed) fill(p, stream.sets[p.l]);
        p.points.visible = p.n > 0; if (!p.n) continue;
        const w = [0, 1, 2].map((r) => MPC * (E[r][0] * p.anchor[0] + E[r][1] * p.anchor[1] + E[r][2] * p.anchor[2])), u = p.points.material.uniforms;
        p.points.matrix.set(E[0][0] * MPC, E[0][1] * MPC, E[0][2] * MPC, sunWorld.x + w[0], E[1][0] * MPC, E[1][1] * MPC, E[1][2] * MPC, sunWorld.y + w[1], E[2][0] * MPC, E[2][1] * MPC, E[2][2] * MPC, sunWorld.z + w[2], 0, 0, 0, 1);
        p.points.matrixWorldNeedsUpdate = true; u.uScale.value = pxScale; u.uMin.value = 3.3 * pixelRatio; u.uGain.value = f * LIGHT[p.l] * (0.5 + brightness);
      }
    },
  };
}
