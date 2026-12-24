// The Sun on the ground with shadows in two steps: a sharp map for the first few dozen metres and a wide one behind it, side
// by side in one texture (three's SunLight, one texture unit whatever the distance). Each step is a circle around its slice
// of the picture, moved in whole texels, so that nothing crawls while one turns or walks.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js';

const RISE = 700;        // m towards the Sun in which things still throw their shadow into the picture: towers, the ship
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

// Middle and radius of the smallest sphere round the slice a..b of a view (distances along its axis; t2: tan² of half its diagonal)
export function sliceSphere(a, b, t2) {
  const m = (a + b) / 2 * (1 + t2);
  return m >= b ? [b, b * Math.sqrt(t2)] : [m, Math.sqrt((b - m) ** 2 + b * b * t2)];
}

class GroundShadow extends SunLightShadow {
  constructor({ size = 1024, near = 28, far = 260 } = {}) {
    super(); this.mapSize.set(size, size); this.near = near; this.far = far; this.radius = 1.4;
    this.bias = 0; this.normalBias = 0.02;
    this.r = new THREE.Vector3(); this.u = new THREE.Vector3(); this.m = new THREE.Matrix4(); this.at = new THREE.Vector3(); this.ahead = new THREE.Vector3();
  }
  copy(from) { super.copy(from); this.near = from.near; this.far = from.far; return this; }
  updateMatrices(light, view) {
    if (!view?.isPerspectiveCamera) return;
    const d = light.position, { r, u, m, at, ahead } = this;
    r.crossVectors(Math.abs(d.y) > 0.99 ? X : Y, d).normalize(); u.crossVectors(d, r);
    m.makeBasis(r, u, d);
    const e = view.projectionMatrix.elements, t2 = 1 / (e[0] * e[0]) + 1 / (e[5] * e[5]), edge = (Math.ceil(this.radius) + 2) / this.mapSize.x;
    ahead.setFromMatrixColumn(view.matrixWorld, 2).negate();
    const steps = [[0, this.near], [this.near * 0.85, this.far]];
    steps.forEach(([a, b], i) => {
      let [c, R] = sliceSphere(a, b, t2); R = Math.ceil(R * 4) / 4;            // (a steady size, whatever rounding does)
      at.setFromMatrixPosition(view.matrixWorld).addScaledVector(ahead, c);
      const texel = 2 * R / (this.mapSize.x * (1 - 2 * edge)), px = Math.round(at.dot(r) / texel) * texel, py = Math.round(at.dot(u) / texel) * texel, pz = at.dot(d);
      const cam = this.getCamera(i), top = R + RISE;
      cam.position.copy(r).multiplyScalar(px).addScaledVector(u, py).addScaledVector(d, pz + top);
      cam.quaternion.setFromRotationMatrix(m);
      cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 0; cam.far = top + R;
      cam.coordinateSystem = this.camera.coordinateSystem; cam._reversedDepth = this.camera.reversedDepth;
      cam.userData.far = i > 0;
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      this._viewports[i].set(i + edge, edge, 1 - 2 * edge, 1 - 2 * edge);
      const M = this.getMatrix(i); this._updateMatrix(cam, M, this.getFrustum(i), this._viewports[i]);
      M.elements[14] -= (0.02 + texel * (i ? 0.9 : 1.2)) / cam.far;           // how far a thing has to stand off to throw a shadow: about a texel
      this._cascadeData[i].set(i ? a : -1e10, b, i ? b * 0.75 : a + (b - a) * 0.85, 0);
    });
  }
}

// far: m, how far the shadows reach; near: m, the sharp part; size: pixels of one step
export function createSun(opts) {
  const sun = new SunLight(0xffffff, 2.5);
  sun.shadow = new GroundShadow(opts); sun.castShadow = true;
  return sun;
}

// Small things in great numbers (grass, people): only into the sharp step, in the wide one nobody could tell them apart
export function nearOnly(mesh) {
  const g = mesh.isInstancedMesh ? mesh : mesh.geometry, key = mesh.isInstancedMesh ? 'count' : 'instanceCount'; let n = 0;
  mesh.onBeforeShadow = (r, o, camera, shadowCamera) => { n = g[key]; if (shadowCamera.userData.far) g[key] = 0; };
  mesh.onAfterShadow = () => { g[key] = n; };
  return mesh;
}
