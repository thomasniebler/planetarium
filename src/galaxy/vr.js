// Virtual reality (WebXR), experimental. The page keeps steering its own camera exactly as on a flat screen; the
// headset then looks around from that camera. Head turns are passed on one to one. Head movement and the distance
// between the eyes are scaled to the scene, so that the thing in focus seems to float an arm's length away and the
// stars around it have real depth: the view of a giant whose eyes are light-years apart.
//
// three.js works out the two eye cameras from the headset on its own, in metres. Here they are replaced just before
// drawing (scene.onBeforeRender) by ones placed in the scene's units; the matrices stay rigid (no scaling), so every
// shader that reads distances from the view matrix keeps working.
import * as THREE from 'three';

const q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

// Where an eye is in the scene. pose: { position, orientation } of the eye in the headset's reference space (metres);
// unitsPerMetre: how much scene one metre of head movement covers (0: no movement and no depth, only turning).
export function eyeMatrix(out, camPos, camQuat, pose, unitsPerMetre) {
  q.set(pose.orientation.x, pose.orientation.y, pose.orientation.z, pose.orientation.w).premultiply(camQuat);
  v.set(pose.position.x, pose.position.y, pose.position.z).multiplyScalar(unitsPerMetre).applyQuaternion(camQuat).add(camPos);
  return out.compose(v, q, one);
}

export function createVR({ renderer, scene, camera }) {
  const state = { supported: false, presenting: false, scale: 0 };
  const virt = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: camera.fov };
  let poses = null, head = null, session = null;

  navigator.xr?.isSessionSupported?.('immersive-vr').then((ok) => { state.supported = ok; state.onSupport?.(ok); }).catch(() => {});

  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, cam, target) {
    before.call(this, r, s, cam, target);
    if (!state.presenting || !cam.isArrayCamera || !poses) return;
    cam.cameras.forEach((eye, i) => {
      if (!poses[i]) return;
      eyeMatrix(eye.matrixWorld, virt.pos, virt.quat, poses[i], state.scale);
      eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    });
    if (head) { eyeMatrix(cam.matrixWorld, virt.pos, virt.quat, head, state.scale); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); }
  };

  return {
    state,
    async enter() {
      if (session) return;
      session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local'] });
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local');
      virt.pos.copy(camera.position); virt.quat.copy(camera.quaternion); virt.fov = camera.fov;
      session.addEventListener('end', () => {
        state.presenting = false; session = null; poses = null; renderer.xr.enabled = false;
        camera.position.copy(virt.pos); camera.quaternion.copy(virt.quat); camera.fov = virt.fov; camera.updateProjectionMatrix();
        state.onEnd?.();
      });
      await renderer.xr.setSession(session);
      state.presenting = true;
    },
    leave() { session?.end(); },
    // At the start of a frame: three.js has overwritten the page's camera with the headset's pose; put it back.
    begin() {
      if (!state.presenting) return;
      camera.position.copy(virt.pos); camera.quaternion.copy(virt.quat); camera.fov = virt.fov;
    },
    // Thumbsticks, as [x, y] per hand (empty without controllers): { left, right }
    sticks() {
      const out = { left: [0, 0], right: [0, 0] };
      if (!session) return out;
      for (const src of session.inputSources) {
        const a = src.gamepad?.axes; if (!a || a.length < 2) continue;
        const x = a.length >= 4 ? a[2] : a[0], y = a.length >= 4 ? a[3] : a[1];
        const dead = (t) => (Math.abs(t) < 0.15 ? 0 : t);
        out[src.handedness === 'left' ? 'left' : 'right'] = [dead(x), dead(y)];
      }
      return out;
    },
    // Just before drawing: remember where the page wants the camera and where the headset is.
    // unitsPerMetre: see eyeMatrix
    end(xrFrame, unitsPerMetre) {
      if (!state.presenting) return;
      virt.pos.copy(camera.position); virt.quat.copy(camera.quaternion); virt.fov = camera.fov;
      state.scale = unitsPerMetre;
      const pose = xrFrame?.getViewerPose(renderer.xr.getReferenceSpace());
      if (pose) { head = pose.transform; poses = pose.views.map((view) => view.transform); }
    },
  };
}
