// What stands on the stands: worlds in the making, from the plywood up. The maps are the ones the page has anyway
// (public/worlds, public/earth); what is still missing on them is invented, and so is everything they stand on.
import * as THREE from 'three';
import { worldMaterial, PRIMER, note, picture, write, FONTS } from './paint.js';

const PI = Math.PI;
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const mesh = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o; };

export function createPlanets({ load, mats, ply, low, bright }) {
  const group = new THREE.Group(), moving = [], solids = [], things = [], seg = low ? [48, 32] : [96, 64];
  const ball = (r) => new THREE.SphereGeometry(r, ...seg);
  const cyl = (r, h, n = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
  // a heavy foot, a pole, a cradle
  function stand(x, z, top, r = 0.42) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(mesh(cyl(r, 0.07, 32, r * 0.92), mats.iron, 0, 0.035), mesh(cyl(0.05, top - 0.05, 16), mats.steel, 0, (top + 0.05) / 2), mesh(cyl(0.05, 0.16, 20, 0.2), mats.iron, 0, top - 0.06));
    group.add(g); return g;
  }
  const tag = (lines, x, y, z, turn = 0, o = {}) => { const n = note(lines, { width: 0.42, aspect: 1.35, ...o }); n.position.set(x, y, z); n.rotation.y = turn; group.add(n); return n; };
  const place = (o, x, y, z) => { o.position.set(x, y, z); group.add(o); return o; };
  const look = (x, y, z, r, use, lines) => things.push({ x, y, z, r, use, lines });

  // ---- the Earth, one half painted, the other primed and pencilled in
  {
    const x = -5.4, z = -6.2, r = 1.35, y = 2.15, m = worldMaterial({ map: load('earth/colour.jpg'), head: PRIMER, code: /* glsl */`
      float a = (uv.x - 0.53) * 6.28318, ragged = 0.22 * noise3(d * 5.0) + 0.10 * noise3(d * vec3(30.0, 8.0, 30.0)), side = sin(a) + ragged - 0.12, done = smoothstep(-0.015, 0.015, side);
      float sea = smoothstep(0.02, 0.10, col.b - col.r);
      vec3 paint = mix(col * 1.5, vec3(0.012, 0.075, 0.20) + col * 0.6, sea); paint *= 0.9 + 0.2 * noise3(d * vec3(60.0, 14.0, 60.0));
      rough = mix(0.92, mix(0.62, 0.16, sea), done);                       // the sea is still wet
      col = mix(primer(d, uv), paint, done);` });
    const o = mesh(ball(r), m, x, y, z); o.rotation.set(0, 0.5, 0.41, 'ZXY'); let turn = 0; group.add(o); stand(x, z, y - r, 0.6); moving.push((dt) => { turn += dt; o.rotation.y = 0.55 + 0.8 * Math.sin(turn * 0.07); });      // (there and back: the painter wants to reach both halves)
    solids.push({ x, z, r: r * 0.72, y0: 0, y1: y - 0.8 }, { x, z, r: r * 0.97, y0: y - 0.95, y1: y + 0.95 });
    tag(['EARTH', 'coat 2 of 3', 'oceans: STILL WET'], x + 0.75, 0.92, z + 1.18, 0.35);
    look(x, y, z, 2.6, 'Touch the paint', ['It is wet. You now have a bit of the Pacific on your finger.', 'The other half is pencilled in. Somebody has written “fjords??” and underlined it twice.', 'A sticky note says: “Do NOT ask about Australia. It was a Friday.”']);
  }
  // ---- Jupiter on the lathe: the stripes are put on while it turns
  {
    const x = 6.3, z = -7.2, r = 1.55, y = 2.05, u = { uDone: { value: 0.2 } }, m = worldMaterial({ map: load('worlds/jupiter.avif'), head: PRIMER, uniforms: u, code: /* glsl */`
      float edge = uDone + 0.012 * sin(uv.x * 6.28318 * 3.0) + 0.02 * noise3(d * 14.0), done = smoothstep(edge + 0.006, edge - 0.006, d.y), wet = done * smoothstep(edge - 0.45, edge, d.y);
      vec3 base = vec3(0.70, 0.66, 0.58) * (0.92 + 0.12 * noise3(d * vec3(6.0, 80.0, 6.0))); base = mix(base, vec3(0.2, 0.18, 0.2), 0.45 * line(d.y * 11.0, 0.3));
      col = mix(base, col * col * 1.35 + col * 0.25, done); rough = mix(0.9, mix(0.55, 0.12, wet), done);` });
    const o = mesh(ball(r), m), spin = new THREE.Group(); spin.add(o); spin.rotation.z = -PI / 2; place(spin, x, y, z);
    const bed = mesh(box(4.7, 0.5, 0.9), mats.green, x, 0.25, z); group.add(bed);
    for (const s of [-1, 1]) group.add(mesh(box(0.55, 2.0, 0.75), mats.green, x + s * 2.05, 1.45, z), mesh(cyl(0.16, 0.5).rotateZ(PI / 2), mats.steel, x + s * 1.72, y, z), mesh(cyl(0.34, 0.12).rotateZ(PI / 2), mats.iron, x + s * 2.4, y, z));
    group.add(mesh(box(0.34, 0.24, 0.02), mats.black, x - 2.05, 1.95, z + 0.385), mesh(new THREE.SphereGeometry(0.035, 12, 8), bright(0x46ff6a, 3), x - 2.13, 1.97, z + 0.4, false), mesh(new THREE.SphereGeometry(0.035, 12, 8), bright(0xff4030, 1.2), x - 1.98, 1.97, z + 0.4, false));
    // the brush on its slide, always where the paint ends (the ball lies on its side: its north is at +x)
    const slide = new THREE.Group(); slide.add(mesh(box(0.12, 1.5, 0.12), mats.steel, 0, 1.1, r + 0.42), mesh(cyl(0.028, 0.5, 12).rotateX(PI / 2), mats.wood, 0, 0, r + 0.2), mesh(cyl(0.06, 0.16, 12, 0.03).rotateX(PI / 2), mats.bristle, 0, 0, r - 0.02), mesh(cyl(0.05, 0.08, 16, 0.045).rotateX(PI / 2), mats.steel, 0, 0, r + 0.1));
    slide.children[0].position.y = -0.7; group.add(mesh(cyl(0.035, 3.4).rotateZ(PI / 2), mats.steel, x, 0.72, z + r + 0.42), slide);
    let t = 17;
    moving.push((dt, k) => { t += dt; o.rotation.y += 0.9 * dt; const q = (t / 46) % 1, s = Math.min(1, q / 0.86); u.uDone.value = -1.02 + 2.05 * s * s * (3 - 2 * s); const h = Math.max(-0.96, Math.min(0.96, u.uDone.value)), w = Math.sqrt(1 - h * h) * r; slide.position.set(x + h * r, y, z + w - r); });
    solids.push({ min: [x - 2.45, 0, z - 0.5], max: [x + 2.45, 0.55, z + 0.5] }, { min: [x - 2.45, 0, z - 0.5], max: [x - 1.7, 2.5, z + 0.5] }, { min: [x + 1.7, 0, z - 0.5], max: [x + 2.45, 2.5, z + 0.5] }, { x, z, r: r * 0.95, y0: 0.5, y1: 3.5 }, { min: [x - 1.7, 0, z + r + 0.34], max: [x + 1.7, 0.85, z + r + 0.5] });
    tag(['JUPITER', 'stripes: by hand', 'Great Red Spot:', 'NOT A STAIN. LEAVE IT.'], x + 2.05, 1.3, z + 0.385);
    look(x, y, z, 3.1, 'Watch the stripes', ['Forty-three stripes, all by hand. When the last one is dry, somebody always finds a smudge and starts again.', 'The Great Red Spot was a coffee cup. By now it is on every photo, so it stays.', 'The dial goes up to “Neptune”. Nobody has dared.']);
  }
  // ---- Planet Nine: a plywood skeleton nobody has ever picked up
  {
    const x = -8.6, z = -13.2, r = 1.25, y = 1.95, g = new THREE.Group(), T = 0.028;
    const ring = (R, d) => { const s = new THREE.Shape().absarc(0, 0, R, 0, 2 * PI); s.holes.push(new THREE.Path().absarc(0, 0, Math.max(0.05, R - d), 0, 2 * PI, true)); return new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false, curveSegments: low ? 20 : 40 }).translate(0, 0, -T / 2); };
    const rib = ring(r, 0.17); for (let i = 0; i < 7; i++) { const o = mesh(rib, mats.ply); o.rotation.y = i * PI / 7; g.add(o); }
    for (const h of [-0.75, -0.3, 0.3, 0.75]) { const o = mesh(ring(Math.sqrt(r * r - h * h * r * r) * 0.985, 0.12), mats.ply, 0, h * r); o.rotation.x = PI / 2; g.add(o); }
    // three panels of its skin are on
    const skin = new THREE.MeshStandardMaterial({ map: ply, color: 0xcfc3aa, roughness: 0.8, side: THREE.DoubleSide });
    for (const [a, b] of [[0, 1], [1, 1], [0, 2]]) g.add(mesh(new THREE.SphereGeometry(r + 0.012, 12, 8, a * PI / 7 + 0.9, PI / 7, b * 0.62 + 0.1, 0.6), skin));
    g.rotation.set(0.12, 0.3, 0.1); place(g, x, y, z); stand(x, z, y - r, 0.5);
    solids.push({ x, z, r: r * 0.6, y0: 0, y1: y - 0.7 }, { x, z, r: r * 0.95, y0: y - 0.8, y1: y + 0.8 });
    tag(['PLANET NINE', 'ordered 4.5 billion years ago', 'never picked up'], x + 0.95, 0.95, z + 0.75, 0.7);
    look(x, y, z, 2.4, 'Read the delivery note', ['“Deliver to: far out, behind Neptune. Customer was not at home.” There are eleven of these stickers.', 'It is hollow. That would explain why nobody can find its gravity.', 'Somebody has started to screw Pluto’s old name plate onto it.']);
  }
  // ---- Saturn, while the ring is being fitted
  {
    const x = 7.6, z = -14.6, r = 1.15, y = 1.95, g = new THREE.Group(), m = worldMaterial({ map: load('worlds/saturn.avif'), code: 'col *= col * 0.55 + 0.75; col *= 0.94 + 0.1 * noise3(d * vec3(5.0, 70.0, 5.0));', roughness: 0.5 });
    const o = mesh(ball(r), m); o.scale.y = 0.91; g.add(o); g.rotation.z = 0.12; place(g, x, y, z); stand(x, z, y - r * 0.92, 0.5);
    const rg = new THREE.RingGeometry(r * 1.24, r * 2.2, low ? 64 : 128, 1), P = rg.attributes.position, U = rg.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, (Math.hypot(P.getX(i), P.getY(i)) / r - 1.24) / 0.96, 0.5);
    const tex = load('worlds/saturn-rings.png'), disc = mesh(rg.rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.28, side: THREE.DoubleSide, roughness: 0.75, color: 0xfff2dd }));
    const hung = new THREE.Group(); hung.add(disc); const H = 7.1; hung.position.set(x, y + 1.35, z); group.add(hung);
    const links = [0, 1, 2].map((i) => { const c = mesh(cyl(0.012, 1, 6), mats.steel); group.add(c); return { c, a: i * 2 * PI / 3 + 0.4 }; }), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), hook = new THREE.Vector3(x, H - 1.1, z);
    group.add(mesh(box(0.35, 0.3, 0.35), mats.yellow, x, H - 0.95, z), mesh(cyl(0.02, 0.8, 8), mats.steel, x, H - 0.4, z));
    let t = 0;
    moving.push((dt) => {
      t += dt; hung.position.y = y + 1.15 + 0.35 * Math.sin(t * 0.22); hung.rotation.set(0.1 * Math.sin(t * 0.7), t * 0.07, 0.12 + 0.07 * Math.sin(t * 0.53)); hung.updateMatrix();
      for (const l of links) { v.set(Math.cos(l.a) * r * 2.1, 0, Math.sin(l.a) * r * 2.1).applyMatrix4(hung.matrix); l.c.position.copy(v).add(hook).multiplyScalar(0.5); l.c.scale.y = v.distanceTo(hook); l.c.quaternion.setFromUnitVectors(up, v.sub(hook).normalize()); }
    });
    solids.push({ x, z, r: r * 0.6, y0: 0, y1: y - 0.7 }, { x, z, r: r * 0.97, y0: y - 0.8, y1: y + 0.8 });
    tag(['SATURN', 'ring size: 270,000 km', 'if it does not fit: DO NOT PUSH'], x - 0.95, 0.95, z + 0.75, -0.7);
    look(x, y, z, 2.7, 'Hold the ring for a moment', ['You hold it. It is very wide and astonishingly thin. “A bit left,” says a voice from nowhere.', 'The instructions say the ring clicks into place. They do not say how loudly.', 'Left over in the box: 146 moons and one screw.']);
  }
  // ---- the Moon, still being hit with a hammer
  {
    const x = -2.9, z = -3.7, r = 0.62, y = 1.35, m = worldMaterial({ map: load('worlds/moon.avif'), code: /* glsl */`
      float done = smoothstep(-0.02, 0.02, d.x + 0.3 * noise3(d * 3.0) - 0.1); vec3 plaster = vec3(0.60, 0.59, 0.56) * (0.9 + 0.12 * noise3(d * 50.0));
      vec2 q = vec2(uv.x * 9.0, uv.y * 5.0), c = floor(q); vec2 o = fract(q) - 0.5 - 0.25 * vec2(hash3(vec3(c, 1.0)) - 0.5, hash3(vec3(c, 2.0)) - 0.5); float l = length(o), R = 0.13 + 0.16 * hash3(vec3(c, 3.0));
      plaster = mix(plaster, vec3(0.16, 0.16, 0.2), 0.7 * (1.0 - smoothstep(0.0, 1.2, abs(l - R) / max(fwidth(l), 1e-4) - 0.6)) * step(abs(uv.y - 0.5), 0.4)); col = mix(plaster, col * 1.15, done); rough = 0.93;` });
    const o = mesh(ball(r), m, x, y, z); o.rotation.y = -0.6; group.add(o); stand(x, z, y - r, 0.3); solids.push({ x, z, r: 0.3, y0: 0, y1: 0.8 }, { x, z, r: r * 0.95, y0: y - r * 0.8, y1: y + r * 0.8 });
    tag(['MOON', 'craters: 1,214 of 9,137'], x + 0.42, 0.62, z + 0.44, 0.5, { width: 0.32 });
    look(x, y, z, 1.7, 'Add a crater', ['Tock. That makes 1,215. You are a natural.', 'Tock. That one will be named after somebody in 1651.', 'Tock. Careful: the far side is a separate order.'], );
  }
  // ---- the shelf of shame: returns
  {
    const x = -8.4, z = -20.4;
    group.add(mesh(box(5.6, 0.5, 1.5), mats.dark, x, 0.25, z)); solids.push({ min: [x - 2.8, 0, z - 0.75], max: [x + 2.8, 0.5, z + 0.75] });
    const sign = mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshStandardMaterial({ map: picture(1024, 196, (g, w, h) => { g.fillStyle = '#7d1b16'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f0dfb8'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24); write(g, ['RETURNS & COMPLAINTS'], { x: 40, y: 20, w: w - 80, h: h - 40, font: FONTS.stencil, colour: '#f0dfb8', max: 110 }); }), roughness: 0.7 }), x, 3.35, z - 0.3); group.add(sign);
    for (const s of [-1.15, 1.15]) group.add(mesh(cyl(0.008, 3.6, 6), mats.steel, x + s, 5.4, z - 0.3));
    const earth = load('earth/colour.jpg'), grade = 'col = mix(col * 1.5, vec3(0.012, 0.075, 0.20) + col * 0.6, smoothstep(0.02, 0.10, col.b - col.r));';
    const cube = mesh(box(1, 1, 1, 1), worldMaterial({ map: earth, code: `${grade} rough = 0.45;` }), x - 1.85, 1.3, z); cube.rotation.set(0.5, 0.6, 0.3); group.add(cube);
    // flat: north in the middle, the south all around the rim, on the back of (what else) a tray
    const flat = new THREE.Group(), face = mesh(cyl(0.72, 0.05, 64), worldMaterial({ map: earth, dir: 'vec3(sin(atan(vObj.x, vObj.z)) * cos(1.5707963 - 3.0 * length(vObj.xz) / 0.72), sin(1.5707963 - 3.0 * length(vObj.xz) / 0.72), cos(atan(vObj.x, vObj.z)) * cos(1.5707963 - 3.0 * length(vObj.xz) / 0.72))', code: `${grade} if (length(vObj.xz) > 0.69) col = vec3(0.75, 0.82, 0.88); rough = 0.5;` }));
    flat.add(face); flat.position.set(x, 1.28, z); flat.rotation.x = 1.15; group.add(flat, mesh(cyl(0.03, 0.8, 10), mats.steel, x, 0.85, z - 0.12));
    const nut = mesh(new THREE.TorusGeometry(0.46, 0.22, low ? 20 : 36, low ? 40 : 80), worldMaterial({ map: load('worlds/io.avif'), code: 'col *= 1.1; rough = 0.35;' }), x + 1.85, 1.2, z); nut.rotation.set(0.25, 0.4, 0); group.add(nut);
    for (const [dx, h] of [[-1.85, 0.75], [1.85, 0.6]]) group.add(mesh(cyl(0.03, h, 10), mats.steel, x + dx, 0.5 + h / 2 - 0.05, z));
    moving.push((dt) => { cube.rotateY(0.3 * dt); face.rotateY(0.25 * dt); nut.rotateZ(0.35 * dt); });
    tag(['“Corners fall off', 'when it spins.”'], x - 1.85, 0.32, z + 0.76, 0, { width: 0.4, aspect: 1.9 }); tag(['“Not as described.”', '(1 star. Not even that,', 'it was dark.)'], x, 0.32, z + 0.76, 0, { width: 0.42, aspect: 1.6 }); tag(['“Hungry again', 'after an hour.”'], x + 1.85, 0.32, z + 0.76, 0, { width: 0.4, aspect: 1.9 });
    look(x - 1.85, 1.2, z, 1.9, 'Spin the cube', ['It has six horizons and every one of them is too close.', 'On this one, the weather gets stuck in the corners.']);
    look(x, 1.2, z, 1.9, 'Look over the edge', ['You look over the edge. There is a tray.', 'It was built once, to settle an argument. It did not settle the argument.']);
    look(x + 1.85, 1.2, z, 1.9, 'Smell the doughnut', ['Sulphur. It is Io’s paint. Somebody was hungry and in a hurry.', 'You could sail around it in two different ways and be wrong both times.']);
  }
  // ---- a star, not for sale yet: half of it is still boarded up
  {
    const x = 10.2, z = -21.2, r = 0.95, y = 2.3, u = { uHot: { value: 1 } }, m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uHot: u.uHot },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 p, n, e; void main() { p = position; vec4 q = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = -q.xyz; gl_Position = projectionMatrix * q;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `#include <logdepthbuf_pars_fragment>\nvarying vec3 p, n, e; uniform float uTime, uHot;
        vec3 q3(vec3 v) { v = vec3(dot(v, vec3(127.1, 311.7, 74.7)), dot(v, vec3(269.5, 183.3, 246.1)), dot(v, vec3(113.5, 271.9, 124.6))); return fract(sin(v) * 43758.5453); }
        float cells(vec3 x) { vec3 i = floor(x), f = fract(x); float a = 9.0, b = 9.0; for (int c = 0; c < 27; c++) { vec3 g = vec3(float(c % 3), float((c / 3) % 3), float(c / 9)) - 1.0, o = 0.5 + 0.45 * sin(uTime * 0.7 + 6.28 * q3(i + g)), r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
        void main() {
        #include <logdepthbuf_fragment>
        float mu = max(dot(normalize(n), normalize(e)), 0.0), g = smoothstep(0.02, 0.32, cells(p * 7.0)); vec3 c = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.78, 0.36), g) * (0.4 + 0.6 * sqrt(mu)); gl_FragColor = vec4(c * uHot, 1.0); }` });
    const star = mesh(ball(r), m, x, y, z, false); star.receiveShadow = false; group.add(star); u.uHot.value = bright.hot(2.6);
    const ico = new THREE.IcosahedronGeometry(1.35, 1), edges = new THREE.EdgesGeometry(ico, 1).attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), bars = new THREE.InstancedMesh(cyl(0.022, 1, 6), mats.steel, edges.count / 2), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    for (let i = 0; i < edges.count; i += 2) { a.fromBufferAttribute(edges, i); b.fromBufferAttribute(edges, i + 1); M.compose(a.clone().add(b).multiplyScalar(0.5), Q.setFromUnitVectors(up, b.clone().sub(a).normalize()), new THREE.Vector3(1, a.distanceTo(b), 1)); bars.setMatrixAt(i / 2, M); }
    const cage = new THREE.Group(); cage.add(bars); const pos = ico.attributes.position, keep = []; for (let i = 0; i < pos.count; i += 3) { a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2), mid = a.clone().add(b).add(c); if (mid.y - 0.8 * mid.z + 0.4 * mid.x < -0.9 || (i / 3) % 11 === 4) for (const q of [a, b, c]) keep.push(...q.clone().multiplyScalar(1.01).toArray()); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(keep.flatMap((_, i) => (i % 9 === 0 ? [0, 0, 1, 0, 0.5, 1] : [])), 2)); pg.computeVertexNormals();
    cage.add(mesh(pg, new THREE.MeshStandardMaterial({ color: 0x8a6a3a, metalness: 0.9, roughness: 0.38, side: THREE.DoubleSide }))); bars.castShadow = false; cage.position.set(x, y, z); group.add(cage); stand(x, z, y - 1.32, 0.7);
    const light = new THREE.PointLight(0xffa050, 38, 14, 1.8); light.position.set(x - 0.1, y, z + 0.1); group.add(light);
    let t = 0; moving.push((dt) => { t += dt; m.uniforms.uTime.value = t; star.rotation.y += 0.1 * dt; cage.rotation.y -= 0.05 * dt; light.intensity = 38 * (1 + 0.05 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 11.9)); });
    solids.push({ x, z, r: 1.36, y0: 0, y1: y + 1.2 });
    tag(['STAR, 1 pc.', 'keep away from children,', 'curtains and planets'], x - 0.95, 0.95, z + 1.05, -0.5);
    look(x, y, z, 2.9, 'Warm your hands', ['Pleasant. The half with the panels on is what astronomers will one day call “excess infrared”.', 'It has been left on over the weekend. That is about ten per cent of its life, for a big one.']);
  }
  // ---- something heavy in a crate
  {
    const x = 11.6, z = -11.2, side = picture(512, 512, (g, w) => { g.fillStyle = '#9a7748'; g.fillRect(0, 0, w, w); for (let i = 0; i < 5; i++) { g.fillStyle = ['#94703f', '#a37f4e', '#8d6a3c', '#9f7b49', '#977244'][i]; g.fillRect(0, i * 103, w, 98); g.fillStyle = 'rgba(40,24,8,.6)'; g.fillRect(0, i * 103 + 98, w, 5); } write(g, ['BLACK HOLE', '1 pc.', 'DO NOT OPEN', 'no refunds,', 'no light either'], { x: 46, y: 60, w: 420, h: 400, font: FONTS.stencil, colour: 'rgba(30,18,8,.86)', max: 74 }); });
    const m = new THREE.MeshStandardMaterial({ map: side, roughness: 0.85 }), o = mesh(box(1.5, 1.5, 1.5), m, x, 0.75, z); o.rotation.y = -0.35; group.add(o);
    const edge = mesh(new THREE.BoxGeometry(0.02, 1.5, 0.02), mats.black, 0, 0, 0); o.add(edge);
    // the lid has slipped: what comes out of the gap is not light
    const lid = mesh(box(1.6, 0.07, 1.6), mats.ply, x + 0.12, 1.56, z + 0.1); lid.rotation.set(0.03, -0.13, 0.05); group.add(lid);
    solids.push({ min: [x - 0.95, 0, z - 0.95], max: [x + 0.95, 1.6, z + 0.95] });
    look(x, 1, z, 2.1, 'Open the crate a little', ['You open it a little. It opens you a little. You close it again.', 'Inside is a smaller crate. It weighs four million Suns. The carrier has filed a complaint.', 'There is nothing to see. That is how you can tell it is the real one.']);
  }
  return { group, solids, things, update(dt, g) { for (const f of moving) f(dt, g); } };
}
