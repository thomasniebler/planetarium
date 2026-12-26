// The car and the teapot, built from code (metres; x = forwards, y = up, z = right). Loaded when one of them comes
// close enough to be more than a point.
import * as THREE from 'three';
import { TeapotGeometry } from 'three/addons/geometries/TeapotGeometry.js';

const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const std = (color, roughness = 0.6, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });

// Paint that knows where on the thing it is: `glsl` may change diffuseColor or discard, from the position `vAt`.
function shaped(mat, glsl) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <color_fragment>', `#include <color_fragment>\n${glsl}`);
  };
  mat.customProgramCacheKey = () => glsl;
  return mat;
}

// --- the car ------------------------------------------------------------------------------------------
// Stations along a first-generation Roadster: x, half width, underside, shoulder height, height of the middle
const BODY = [
  [1.97, 0.30, 0.30, 0.42, 0.43], [1.90, 0.56, 0.19, 0.50, 0.51], [1.62, 0.79, 0.14, 0.64, 0.61], [1.17, 0.87, 0.15, 0.735, 0.70], [0.75, 0.86, 0.14, 0.73, 0.79],
  [0.40, 0.84, 0.13, 0.71, 0.83], [0.00, 0.85, 0.13, 0.72, 0.83], [-0.40, 0.88, 0.13, 0.77, 0.86], [-0.75, 0.915, 0.14, 0.83, 0.95], [-1.18, 0.925, 0.17, 0.85, 0.92],
  [-1.60, 0.88, 0.21, 0.84, 0.86], [-1.86, 0.79, 0.29, 0.81, 0.82], [-1.95, 0.70, 0.42, 0.74, 0.75],
];
const AXLES = [1.17, -1.18], WHEEL_R = 0.315;

function bodyGeometry(nx = 96, nr = 26) {
  const spline = (k) => new THREE.CatmullRomCurve3(BODY.map((s) => new THREE.Vector3(s[0], s[k], 0)), false, 'centripetal');
  const lines = [1, 2, 3, 4].map(spline), pos = [], idx = [], p = new THREE.Vector3();
  for (let i = 0; i <= nx; i++) {
    const t = i / nx, x = lines[0].getPoint(t, p).x, [w, b, sh, c] = lines.map((l) => l.getPoint(t, p).y);
    const half = new THREE.CatmullRomCurve3([[0, b], [0.7 * w, b], [0.95 * w, b + 0.05], [w, b + 0.45 * (sh - b)], [0.985 * w, sh - 0.12 * (sh - b)], [0.86 * w, sh], [0.6 * w, sh * 0.45 + c * 0.55], [0.3 * w, c - 0.004], [0, c]]
      .map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
    for (let k = 0; k <= 2 * nr; k++) { half.getPoint(k <= nr ? k / nr : 2 - k / nr, p); pos.push(x, p.y, k <= nr ? p.z : -p.z); }
  }
  const row = 2 * nr + 1;
  for (let i = 0; i < nx; i++) for (let k = 0; k < 2 * nr; k++) { const a = i * row + k; idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row); }
  for (const i of [0, nx]) for (let k = 1; k < 2 * nr; k++) idx.push(i * row, i * row + k, i * row + k + 1); // nose and tail closed
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function sign(text, w, h, px, color, back) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round((512 * h) / w);
  const x = c.getContext('2d'); x.fillStyle = back; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = color; x.font = `700 ${px}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

function limb(points, r, mat) {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 20, r, 12), mat);
}

function starman() {
  const g = new THREE.Group(), suit = std('#eceef0', 0.7), dark = std('#23262b', 0.6), z = -0.35;
  const torso = mesh(new THREE.CapsuleGeometry(0.165, 0.30, 8, 20), suit, -0.32, 0.72, z); torso.rotation.z = 0.24; torso.scale.set(0.85, 1, 1.12); g.add(torso);
  for (const s of [-1, 1]) { const stripe = mesh(new THREE.CapsuleGeometry(0.012, 0.3, 4, 8), dark, -0.185, 0.73, z + s * 0.085); stripe.rotation.z = 0.24; g.add(stripe); }
  g.add(mesh(new THREE.SphereGeometry(0.155, 32, 24), std('#f4f5f6', 0.35), -0.37, 1.09, z));
  const visor = mesh(new THREE.SphereGeometry(0.158, 32, 20, 0, Math.PI * 2, 0, 1.02), new THREE.MeshPhysicalMaterial({ color: '#07090c', roughness: 0.08, clearcoat: 1 }), -0.366, 1.085, z);
  visor.rotation.z = -Math.PI / 2 + 0.05; visor.scale.set(0.86, 1, 1.02); g.add(visor);
  g.add(limb([[-0.36, 0.87, z + 0.17], [-0.22, 0.70, z + 0.25], [0.02, 0.76, z + 0.14], [0.10, 0.80, z + 0.10]], 0.052, suit));     // right hand on the wheel
  g.add(limb([[-0.36, 0.87, z - 0.17], [-0.26, 0.80, z - 0.36], [-0.12, 0.80, z - 0.49], [0.08, 0.80, z - 0.46]], 0.052, suit));    // left arm on the door
  for (const [x, y, dz] of [[0.12, 0.81, 0.09], [0.10, 0.80, -0.45]]) g.add(mesh(new THREE.SphereGeometry(0.055, 16, 12), dark, x, y, z + dz));
  for (const s of [-0.1, 0.1]) g.add(limb([[-0.30, 0.50, z + s], [0.05, 0.60, z + s], [0.40, 0.42, z + s]], 0.075, suit));
  return g;
}

function wheel(side) {
  const g = new THREE.Group(), rubber = std('#141416', 0.9), rim = std('#b9bdc2', 0.3, 0.8);
  const tyre = mesh(new THREE.TorusGeometry(WHEEL_R - 0.062, 0.062, 14, 48), rubber); tyre.scale.z = 1.7; g.add(tyre);
  const hoop = mesh(new THREE.TorusGeometry(0.215, 0.012, 10, 48), rim, 0, 0, side * 0.075); g.add(hoop);
  g.add(mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 32).rotateX(Math.PI / 2), std('#1b1c1f', 0.7), 0, 0, 0));
  for (let k = 0; k < 7; k++) { const spoke = mesh(new THREE.BoxGeometry(0.19, 0.03, 0.022).translate(0.115, 0, 0), rim, 0, 0, side * 0.07); spoke.rotation.z = (k * 2 * Math.PI) / 7; g.add(spoke); }
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 20).rotateX(Math.PI / 2), rim, 0, 0, side * 0.07));
  return g;
}

export function buildRoadster() {
  const g = new THREE.Group(), black = std('#121315', 0.75), glass = new THREE.MeshPhysicalMaterial({ color: '#b8c8d0', roughness: 0.05, transparent: true, opacity: 0.16, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  const arch = AXLES.map((x) => `length(vAt.xy - vec2(${x}, ${WHEEL_R - 0.01})) < 0.365`).join(' || ');
  const paint = shaped(new THREE.MeshPhysicalMaterial({ color: '#a5131a', roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }), `
    if (abs(vAt.z) > 0.52 && (${arch})) discard;                                                  // wheel arches
    vec2 tub = abs(vec2(vAt.x + 0.10, vAt.z)) - vec2(0.42, 0.56);
    if (vAt.y > 0.6 && length(max(tub, 0.0)) < 0.13) discard;                                       // the open cockpit
    if (vAt.x > 1.6 && vAt.y < 0.33 && abs(vAt.z) < 0.42 && vAt.y > 0.2) diffuseColor.rgb = vec3(0.01);  // front intake
    if (vAt.x < -0.45 && vAt.x > -0.72 + 0.3 * (vAt.y - 0.4) && abs(vAt.z) > 0.7 && vAt.y > 0.38 && vAt.y < 0.68) diffuseColor.rgb = vec3(0.01); // side intakes
    if (vAt.x < -1.80 && vAt.y < 0.42) diffuseColor.rgb = vec3(0.012);                              // rear diffuser
    float door = min(abs(vAt.x - 0.42), abs(vAt.x + 0.42 + 0.12 * (vAt.y - 0.4)));
    if (door < 0.004 && abs(vAt.z) > 0.6 && vAt.y > 0.24) diffuseColor.rgb *= 0.12;                 // door gaps
    if (abs(vAt.x - 0.42) < 0.42 && vAt.y < 0.19) diffuseColor.rgb *= 0.25;`);
  g.add(mesh(bodyGeometry(), paint));
  // inside
  g.add(mesh(new THREE.BoxGeometry(1.12, 0.05, 1.3), black, -0.08, 0.30, 0), mesh(new THREE.BoxGeometry(0.05, 0.5, 1.3), black, -0.66, 0.6, 0));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(1.12, 0.42, 0.04), black, -0.08, 0.52, s * 0.69));
  const dash = mesh(new THREE.CapsuleGeometry(0.10, 1.12, 8, 20).rotateX(Math.PI / 2), black, 0.44, 0.76, 0); dash.scale.set(1.5, 1, 1); g.add(dash);
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.22, 0.16), black, -0.1, 0.42, 0));
  for (const s of [-1, 1]) {
    const back = mesh(new THREE.CapsuleGeometry(0.17, 0.42, 6, 16), std('#1d1e21', 0.8), -0.54, 0.72, s * 0.35); back.scale.set(0.42, 1, 1.15); back.rotation.z = 0.24; g.add(back);
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.14, 0.42), std('#1d1e21', 0.8), -0.22, 0.42, s * 0.35));
  }
  const panic = sign('DON’T PANIC!', 0.24, 0.10, 66, '#ffd9a0', '#1c0d04'); panic.position.set(0.275, 0.80, 0.02); panic.rotation.y = -Math.PI / 2; g.add(panic);
  const steer = mesh(new THREE.TorusGeometry(0.165, 0.016, 10, 40), std('#1a1b1d', 0.6), 0.14, 0.76, -0.35); steer.rotation.set(0, Math.PI / 2, 0); steer.rotateX(0.35); g.add(steer);
  g.add(starman());
  const plate = sign('STARMAN', 0.46, 0.11, 78, '#e9e9e9', '#17181a'); plate.position.set(-1.957, 0.60, 0); plate.rotation.y = -Math.PI / 2; g.add(plate);
  // windscreen: curved glass in a dark frame
  const N = 20, sp = [], si = [], top = [], foot = [];
  for (let k = 0; k <= N; k++) {
    const u = (k / N) * 2 - 1, a = [0.74 - 0.24 * u * u, 0.775, 0.70 * u], b = [0.20 - 0.17 * u * u, 1.125 - 0.035 * u * u, 0.57 * u];
    sp.push(...a, ...b); foot.push(a); top.push(b); if (k < N) si.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
  g.add(mesh(sg, glass), limb(top, 0.013, black), limb([foot[0], top[0]], 0.017, black), limb([foot[N], top[N]], 0.017, black));
  for (const s of [-1, 1]) {
    // headlights, tail lights, mirrors, wheels
    const lamp = mesh(new THREE.SphereGeometry(0.13, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#cfd6da', roughness: 0.12, metalness: 0.5, clearcoat: 1 }), 1.60, 0.625, s * 0.60); lamp.scale.set(1.5, 0.45, 0.62); lamp.rotation.z = -0.36; g.add(lamp);
    for (const [dz, r] of [[0.62, 0.052], [0.49, 0.040]]) g.add(mesh(new THREE.CylinderGeometry(r, r, 0.05, 24).rotateZ(Math.PI / 2), std('#a3080c', 0.25, 0, { emissive: '#2a0002' }), -1.94, 0.635, s * dz * 0.93));
    const mirror = mesh(new THREE.SphereGeometry(0.085, 20, 14), paint.clone(), 0.42, 0.90, s * 0.88); mirror.material.onBeforeCompile = () => {}; mirror.material.customProgramCacheKey = () => 'mirror'; mirror.scale.set(0.65, 0.7, 1); g.add(mirror);
    g.add(limb([[0.44, 0.76, s * 0.76], [0.42, 0.86, s * 0.86]], 0.014, black));
    for (const x of AXLES) {
      const w = wheel(s); w.position.set(x, WHEEL_R - 0.01, s * 0.80); g.add(w);
      g.add(mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.38, 32, 1, true).rotateX(Math.PI / 2), std('#08090a', 1, 0, { side: THREE.DoubleSide }), x, WHEEL_R - 0.01, s * 0.70));
      g.add(mesh(new THREE.CircleGeometry(0.385, 32), std('#08090a', 1, 0, { side: THREE.DoubleSide }), x, WHEEL_R - 0.01, s * 0.52));
    }
  }
  // It never left the rocket: car, adapter and the spent second stage of the Falcon Heavy fly as one.
  const stage = new THREE.Group(), white = std('#d9dadb', 0.55), carbon = std('#26282b', 0.7);
  stage.position.set(-0.15, 0.2, 0); stage.rotation.z = -0.62;
  stage.add(mesh(new THREE.CylinderGeometry(0.42, 0.62, 0.5, 40), carbon, 0, -0.25, 0), mesh(new THREE.CylinderGeometry(0.62, 1.83, 1.35, 64), carbon, 0, -1.175, 0),
    mesh(new THREE.CylinderGeometry(1.83, 1.83, 10.5, 64), white, 0, -7.1, 0), mesh(new THREE.CylinderGeometry(1.835, 1.835, 0.25, 64), carbon, 0, -2.3, 0),
    mesh(new THREE.CylinderGeometry(0.35, 1.55, 2.9, 48, 1, true), std('#4a4644', 0.45, 0.7, { side: THREE.DoubleSide }), 0, -13.8, 0));
  g.add(stage);
  g.children.forEach((c) => { c.position.y -= 0.55; }); // turn about its middle, not about the road
  return g;
}

// --- the teapot -----------------------------------------------------------------------------------------
// Martin Newell's (Utah, 1975): the teapot every graphics program has drawn once. In china, with a blue rim.
export function buildTeapot() {
  const china = shaped(new THREE.MeshPhysicalMaterial({ color: '#f3f1ea', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide }), `
    { float h = vAt.y / 0.07, a = atan(vAt.z, vAt.x), r = length(vAt.xz) / 0.07, blue = 0.0;
      blue += smoothstep(0.035, 0.02, abs(h - 0.42)) + smoothstep(0.018, 0.008, abs(h - 0.33));
      blue += smoothstep(0.03, 0.018, abs(h + 0.86));
      if (r < 1.75) { // a garland round the belly
        float n = 9.0, t = fract(a * n / 6.28318) - 0.5, wave = 0.10 * sin(a * n);
        blue += smoothstep(0.022, 0.010, abs(h + 0.26 - wave));
        for (int k = 0; k < 6; k++) { float q = float(k) * 1.0472; vec2 c = vec2(t * 1.05 - 0.085 * cos(q), h + 0.22 - 0.085 * sin(q)); blue += smoothstep(0.052, 0.040, length(c)); }
        blue -= 1.5 * smoothstep(0.045, 0.032, length(vec2(t * 1.05, h + 0.22)));
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.055, 0.32), clamp(blue, 0.0, 1.0)); }`);
  const g = new THREE.Group();
  g.add(mesh(new TeapotGeometry(0.07, 14, true, true, true, true), china));
  return g;
}

// --- a picosatellite ------------------------------------------------------------------------------------------
// A cube of 10 cm, as the students of Würzburg build them, with its aerials out. Drawn four times as large.
export function buildCubeSat() {
  const g = new THREE.Group(), s = 0.4, frame = std('#b9bec6', 0.35, 0.8), cell = std('#14255e', 0.25, 0.3), gold = std('#c79a3a', 0.4, 0.8);
  g.add(mesh(new THREE.BoxGeometry(s, s, s), frame));
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) for (const k of [-0.5, 0.5]) {
    const w = 0.4 * s, p = mesh(new THREE.BoxGeometry(x ? 0.006 : w, y ? 0.006 : x ? 0.8 * s : 0.8 * s, z ? 0.006 : w), y ? gold : cell, x * s / 2, y * s / 2, z * s / 2);
    if (y) p.scale.set(1, 1, 1.9); if (x) p.position.z += k * 0.45 * s; else p.position.x += k * 0.45 * s; g.add(p);
  }
  for (const [x, z] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) { const a = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.7, 6), frame, x * 0.36, -0.3, z * 0.36); a.rotation.set(z * 0.75, 0, -x * 0.75); g.add(a); }
  return g;
}

export const BUILD = [buildRoadster, buildTeapot, buildCubeSat];
