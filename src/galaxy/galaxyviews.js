// Close-ups of the nearby galaxies: survey photographs placed where the galaxies are, at their real size.
//
// A disc galaxy is drawn as a tilted disc. Seen from the Sun it looks exactly like the photograph; from anywhere
// else it is the photograph's disc, turned. How it is turned follows from the photo: the long axis stays, and
// the short axis was foreshortened by the tilt, cos i = axis ratio (a disc is not infinitely thin, hence q0).
// Which edge is nearer to us cannot be read off a photo; that side is a guess. Elliptical galaxies are round
// balls of stars and are drawn as a picture that always faces the camera.
// The four galaxies that are simulated (Andromeda, Triangulum and the Magellanic Clouds) get photos too; while
// the photo shows, their simulated stars step back.
import * as THREE from 'three';
import { REL_GLSL } from './relativity.js';
import { eqDir, RAD, sceneToEq } from './skymath.js';

const ASSETS = `${import.meta.env.BASE_URL}sky/`;
// not in the sky catalogue, because the simulation draws them (Local Volume Database positions)
const SIMULATED = {
  'Andromeda (M31)': [10.6847, 41.269, 776], 'Triangulum (M33)': [23.4621, 30.6599, 859],
  'Large Magellanic Cloud': [80.894, -69.756, 49.6], 'Small Magellanic Cloud': [13.187, -72.828, 62.4],
};
const Q0 = 0.2; // intrinsic thickness of a disc, as a fraction of its width
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function createGalaxyViews({ sky, rel }) {
  const list = await (await fetch(`${ASSETS}galaxies.json`)).json();
  const loader = new THREE.TextureLoader();
  const material = () => new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uOpacity: { value: 0 }, ...rel },
    vertexShader: `varying vec2 vUv; varying vec3 vTint; ${REL_GLSL}
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); vTint = dopplerTint(D, 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform sampler2D map; uniform float uOpacity; varying vec2 vUv; varying vec3 vTint;
      void main(){
        if (vUv.x < 0.0 || vUv.x > 1.0 || vUv.y < 0.0 || vUv.y > 1.0) discard;
        gl_FragColor = vec4(texture2D(map, vUv).rgb * vTint * uOpacity, 1.0);
      }`,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });

  // the bulge of a disc galaxy: a soft warm glow, which matters when the disc is seen edge-on
  const glowMat = () => new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, ...rel },
    vertexShader: `varying vec2 vUv; ${REL_GLSL}
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uOpacity; varying vec2 vUv;
      void main(){ float r2 = dot(vUv - 0.5, vUv - 0.5) * 4.0; gl_FragColor = vec4(vec3(1.0, 0.86, 0.66) * exp(-r2 * 7.0) * (1.0 - r2) * uOpacity, 1.0); }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const square = new THREE.PlaneGeometry(2, 2);
  // a picture at `c`, R across (half-width), facing the camera; its "up" as close to `north` as possible
  function billboard(mesh, c, R, rel, dc, north, camUp) {
    const z = rel.map((x) => -x / dc);
    const nd = north[0] * z[0] + north[1] * z[1] + north[2] * z[2];
    let y = north.map((x, k) => x - nd * z[k]);
    if (Math.hypot(...y) < 1e-3) y = camUp;
    const yl = Math.hypot(...y); y = y.map((x) => x / yl);
    const x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
    // the plane spans -1..1 (the picture's x runs to the west, which is screen right seen from the Sun)
    mesh.matrix.set(x[0] * R, y[0] * R, z[0], c[0], x[1] * R, y[1] * R, z[1], c[1], x[2] * R, y[2] * R, z[2], c[2], 0, 0, 0, 1);
  }

  const views = [];
  for (const e of list) {
    const sim = SIMULATED[e.name];
    const it = sim ? null : sky.find(e.name);
    if (!sim && !it) continue;
    const [ra, dec, distKpc] = sim ?? [0, 0, 0];
    const los = sim ? eqDir(ra, dec) : it.local.map((x) => x / it.distPc), dist = sim ? distKpc * 1000 : it.distPc;
    const center = los.map((x) => x * dist);
    // the sky plane at the galaxy: north and east
    const a = Math.atan2(los[1], los[0]), d = Math.asin(los[2]);
    const east = [-Math.sin(a), Math.cos(a), 0], north = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)];
    const R = dist * Math.tan((e.fov / 2) * RAD);   // half the width of the picture, parsecs
    const pa = e.pa * RAD;
    const M = [0, 1, 2].map((k) => Math.cos(pa) * north[k] + Math.sin(pa) * east[k]);   // long axis on the sky
    const m = [0, 1, 2].map((k) => -Math.sin(pa) * north[k] + Math.cos(pa) * east[k]);  // short axis on the sky
    const disc = e.type !== 'elliptical';
    let cosI = Math.sqrt(Math.max(0, (e.q * e.q - Q0 * Q0) / (1 - Q0 * Q0)));
    if (e.type === 'irregular') cosI = Math.max(cosI, Math.cos(50 * RAD)); // lumpy dwarfs are thick: do not stretch them much
    const sinI = Math.sqrt(1 - cosI * cosI);
    const n = 24, geo = new THREE.PlaneGeometry(2, 2, n, n), pos = geo.attributes.position, uv = geo.attributes.uv;
    // the picture: x to the west (east is left), y to the north, in units of R from the centre
    const tex = (p) => [0.5 - 0.5 * (p[0] * east[0] + p[1] * east[1] + p[2] * east[2]), 0.5 + 0.5 * (p[0] * north[0] + p[1] * north[1] + p[2] * north[2])];
    if (disc) {
      // a disc of radius R / cos i along the short axis: its projection covers the whole photo
      for (let k = 0; k < pos.count; k++) {
        const u = pos.getX(k), v = pos.getY(k) / Math.max(cosI, 0.12);
        const sky2 = [0, 1, 2].map((j) => u * M[j] + v * cosI * m[j]);
        const p = [0, 1, 2].map((j) => center[j] + R * (sky2[j] + v * sinI * los[j]));
        pos.setXYZ(k, p[0], p[1], p[2]);
        const t = tex(sky2); uv.setXY(k, t[0], t[1]);
      }
      pos.needsUpdate = true; uv.needsUpdate = true;
    }
    const meshes = [];
    // a disc has some depth: fainter copies just above and below give it a body when seen edge-on
    // (seen face-on they lie on top of each other and add up to the photo's brightness)
    const layers = disc ? [[0, 0.4], [0.008, 0.2], [-0.008, 0.2], [0.018, 0.1], [-0.018, 0.1]] : [[0, 1]];
    const normal = disc ? [0, 1, 2].map((j) => -m[j] * sinI + los[j] * cosI) : [0, 0, 0];
    for (const [off, gain] of layers) {
      const mesh = new THREE.Mesh(geo, material());
      mesh.frustumCulled = false; mesh.visible = false; mesh.matrixAutoUpdate = false;
      if (disc) mesh.matrix.makeTranslation(normal[0] * off * R, normal[1] * off * R, normal[2] * off * R);
      mesh.renderOrder = -4; mesh.userData.gain = gain;
      sky.group.add(mesh); meshes.push(mesh);
    }
    let bulge = null;
    if (disc && e.type !== 'irregular') {
      bulge = new THREE.Mesh(square, glowMat());
      bulge.frustumCulled = false; bulge.visible = false; bulge.matrixAutoUpdate = false; bulge.renderOrder = -3;
      sky.group.add(bulge);
    }
    const view = { entry: e, item: it, name: e.name, simulated: !!sim, center, los, north, normal, R, disc, meshes, bulge, texture: null, loading: false, opacity: 0 };
    if (it) {
      it.view = view;
      it.sizePc = Math.max(it.sizePc, 1.2 * R); // the marker and the flight follow the picture's size
      it.flightPc = 2.4 * R;
    }
    views.push(view);
  }

  // --- the faint dwarfs: no photo is worth showing, so they are made up from what is measured about them: a cloud of
  // stars with the measured half-light radius, flattening and orientation (Plummer profile), old and reddish, with
  // some young blue stars where radio telescopes found gas. Built the first time one comes close.
  const dwarfMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1 }, uOpacity: { value: 0 }, uPx: { value: 1 }, ...rel },
    vertexShader: `attribute vec4 aCol; uniform float uScale; uniform float uPx; varying vec4 vCol; ${REL_GLSL}
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float D; mv.xyz = aberrate(mv.xyz, D); gl_Position = projectionMatrix * mv;
        float px = aCol.a * uScale / max(-mv.z, 1e-9);
        vCol = vec4(aCol.rgb, min(1.0, px * px / (1.6 * 1.6)));
        gl_PointSize = clamp(px, 1.6 * uPx, 6.0 * uPx); if (mv.z > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uOpacity; varying vec4 vCol;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d2 = dot(c, c) * 4.0; if (d2 > 1.0) discard;
        gl_FragColor = vec4(vCol.rgb * exp(-d2 * 3.0) * vCol.a * uOpacity, 1.0); }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const rhPc = (it) => it.distPc * Math.tan(((it.rh ?? 0) / 60) * RAD);
  const dwarfs = sky.items.filter((it) => it.kind === 'gal' && !it.view && it.rh).map((it) => ({ it, a: rhPc(it), points: null }));
  function hashRand(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
  function buildDwarf(dw) {
    const { it, a } = dw, rnd = hashRand(it.name), los = it.local.map((x) => x / it.distPc);
    const ra = Math.atan2(los[1], los[0]), dec = Math.asin(los[2]);
    const east = [-Math.sin(ra), Math.cos(ra), 0], north = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)];
    const pa = (it.pa ?? rnd() * 180) * RAD, flat = 1 - Math.min(it.ell ?? 0.3, 0.8);
    const M = [0, 1, 2].map((k) => Math.cos(pa) * north[k] + Math.sin(pa) * east[k]);
    const m = [0, 1, 2].map((k) => -Math.sin(pa) * north[k] + Math.cos(pa) * east[k]);
    const depth = flat + (1 - flat) * rnd(); // along the line of sight nobody knows: between the two measured axes
    const lum = Math.pow(10, -0.4 * ((it.mv ?? -8) - 4.83));
    const n = Math.round(Math.min(2500, Math.max(250, 120 * Math.log10(lum) ** 1.4)));
    const pos = new Float32Array(3 * n), col = new Float32Array(4 * n);
    for (let i = 0; i < n; i++) {
      let r;
      do { r = a / Math.sqrt(Math.pow(Math.max(rnd(), 1e-6), -2 / 3) - 1); } while (r > 6 * a);
      const z = 2 * rnd() - 1, ph = 2 * Math.PI * rnd(), s = Math.sqrt(1 - z * z);
      const u = r * s * Math.cos(ph), v = r * s * Math.sin(ph) * flat, w = r * z * depth;
      for (let k = 0; k < 3; k++) pos[3 * i + k] = it.local[k] + u * M[k] + v * m[k] + w * los[k];
      const young = it.gas && rnd() < 0.25 && r < 2 * a, bright = Math.pow(rnd(), 3);
      const c = young ? [0.6, 0.75, 1.0] : [1.0, 0.78 + 0.15 * rnd(), 0.55 + 0.25 * rnd()];
      col.set([c[0] * (0.25 + bright), c[1] * (0.25 + bright), c[2] * (0.25 + bright), a * 0.05 * (young ? 1.6 : 1) * (0.6 + bright)], 4 * i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
    const pts = new THREE.Points(g, dwarfMat.clone());
    pts.frustumCulled = false; pts.renderOrder = -4;
    sky.group.add(pts);
    // and the light of the many stars too faint to draw one by one
    dw.glow = new THREE.Mesh(square, glowMat());
    dw.glow.frustumCulled = false; dw.glow.matrixAutoUpdate = false; dw.glow.renderOrder = -5;
    dw.north = north;
    sky.group.add(dw.glow);
    return pts;
  }

  const tmp = new THREE.Vector3(), up = new THREE.Vector3();
  return {
    views,
    // fade: how much of today's sky is shown (simulated galaxies: fadeNear, the others fadeFar)
    update({ camera, fadeNear, fadeFar, show, pxScale, pixelRatio, visibility = () => 1 }) {
      const cam = sky.state.camLocal;
      const fwd = sceneToEq(camera.getWorldDirection(tmp).toArray());
      const camUp = sceneToEq(up.set(0, 1, 0).applyQuaternion(camera.quaternion).toArray());
      const halfView = 0.5 * Math.hypot(camera.aspect, 1) * camera.fov * RAD;
      const out = {};
      for (const v of views) {
        const rel = [v.center[0] - cam[0], v.center[1] - cam[1], v.center[2] - cam[2]];
        const dc = Math.max(Math.hypot(...rel), 1e-9), px = (v.R * pxScale) / dc / pixelRatio;
        const off = Math.acos(Math.max(-1, Math.min(1, (rel[0] * fwd[0] + rel[1] * fwd[1] + rel[2] * fwd[2]) / dc)));
        const inView = off < halfView + Math.atan(v.R / dc) + 0.05;
        const fade = v.simulated ? fadeNear : fadeFar;
        // in when it is worth a picture; out again only when the camera is deep inside it
        const want = show && inView ? fade * smooth(12, 50, px) * smooth(0.04, 0.25, dc / v.R) : 0;
        if (want > 0.002 && !v.texture && !v.loading) {
          v.loading = true;
          loader.load(`${ASSETS}${v.entry.file}`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; v.texture = t; v.meshes.forEach((mh) => { mh.material.uniforms.map.value = t; }); });
        }
        v.opacity += ((v.texture ? want : 0) - v.opacity) * 0.15;
        if (v.opacity < 0.002) v.opacity = want > 0 ? v.opacity : 0;
        const vis = v.opacity > 0.002;
        v.meshes.forEach((mh) => { mh.visible = vis; mh.material.uniforms.uOpacity.value = 0.85 * v.opacity * mh.userData.gain * visibility(v.name); });
        if (vis && !v.disc) billboard(v.meshes[0], v.center, v.R, rel, dc, v.north, camUp);
        if (v.bulge) {
          // strongest edge-on, where the disc itself is only a line
          const edge = 1 - Math.abs(rel[0] * v.normal[0] + rel[1] * v.normal[1] + rel[2] * v.normal[2]) / dc;
          v.bulge.visible = vis;
          if (vis) { billboard(v.bulge, v.center, 0.16 * v.R, rel, dc, v.north, camUp); v.bulge.material.uniforms.uOpacity.value = 0.9 * v.opacity * edge * edge * visibility(v.name); }
        }
        if (v.simulated) out[v.name] = v.opacity;
      }
      for (const dw of dwarfs) {
        const l = dw.it.local, dc = Math.max(Math.hypot(l[0] - cam[0], l[1] - cam[1], l[2] - cam[2]), 1e-9), px = (dw.a * pxScale) / dc / pixelRatio;
        const want = show ? fadeFar * smooth(6, 30, px) : 0;
        if (want > 0.002 && !dw.points) dw.points = buildDwarf(dw);
        dw.it.view2 = want;
        if (!dw.points) continue;
        dw.points.visible = dw.glow.visible = want > 0.002;
        if (dw.points.visible) {
          billboard(dw.glow, l, 3 * dw.a, [l[0] - cam[0], l[1] - cam[1], l[2] - cam[2]], dc, dw.north, camUp);
          dw.glow.material.uniforms.uOpacity.value = 0.22 * want * visibility(dw.it.name);
        }
        const u = dw.points.material.uniforms;
        u.uOpacity.value = want * visibility(dw.it.name); u.uScale.value = pxScale; u.uPx.value = pixelRatio;
      }
      return out; // how much each simulated galaxy is replaced by its photo
    },
  };
}
