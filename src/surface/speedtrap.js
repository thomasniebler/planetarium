// The speed camera on Mars (invented, letters and all). Outside built-up areas Germany allows 100 km/h, and nowhere is
// further outside than here. The fines are the real ones for cars outside towns; the rest is a joke.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glareTexture } from './car-model.js';

export const LIMIT = 100;
// over by up to so many km/h: euros, points in the central register, months without a licence (Bußgeldkatalog, as of 2026)
const RATES = [[10, 20, 0, 0], [15, 40, 0, 0], [20, 60, 0, 0], [25, 100, 1, 0], [30, 150, 1, 0], [40, 200, 1, 0], [50, 320, 2, 1], [60, 480, 2, 1], [70, 600, 2, 2], [Infinity, 700, 2, 3]];
// what a measured speed costs: 3 km/h are taken off for errors of the device, above 100 km/h 3 per cent. null: nothing
export function fineFor(kmh) {
  const v = Math.floor(kmh), counted = v - Math.ceil(v <= 100 ? 3 : v * 0.03), over = counted - LIMIT;
  if (over <= 0) return null;
  const [, euros, points, months] = RATES.find((r) => over <= r[0]);
  return { measured: v, counted, over, euros, points, months };
}

const SIGN = 120, BOX = 220;                  // metres ahead of the driver
const MISSED = 400, CAUGHT = 3000;            // how far off the next one is put up
const REMARKS = [
  'You have two weeks to object, in person, at the counter. It is on another planet and closes at noon.',
  'You are the only traffic on this planet. That makes you all of the problem.',
  'The photo costs extra. It is a nice photo.',
  'Dust on the number plate is no excuse. Neither is having no number plate.',
  'The camera was not hidden. It was standing behind a hill for private reasons.',
];

function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function at(g, x, y, z) { return g.toNonIndexed().translate(x, y, z); }

// the grey box on its post that every German driver knows; it looks to +z
export function createBox(low, office = 'Außenstelle Mars', colour = [1.6, 0.4, 0.25]) {
  const g = new THREE.Group(), Mat = low ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial, pbr = (o) => (low ? {} : o);
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = !low; g.add(m); return m; };
  const grey = new Mat({ color: 0x7d8580, ...pbr({ roughness: 0.6, metalness: 0.35 }) }), dark = new Mat({ color: 0x0b0d10, ...pbr({ roughness: 0.12, metalness: 0.2 }) });
  const B = THREE.BoxGeometry, C = THREE.CylinderGeometry;
  add(mergeGeometries([at(new C(0.075, 0.075, 2.3, 16), 0, 0.75, 0), at(new C(0.2, 0.2, 0.05, 16), 0, 0.02, 0), at(new B(0.56, 0.86, 0.46), 0, 2.3, 0), at(new B(0.66, 0.05, 0.6), 0, 2.76, 0.03), at(new B(0.6, 0.03, 0.06), 0, 2.31, 0.24), at(new C(0.1, 0.075, 0.14, 16), 0, 1.83, 0),
    ...[[0, 2.66, 0.46, 0.02], [0, 2.38, 0.46, 0.02], [-0.22, 2.52, 0.02, 0.3], [0.22, 2.52, 0.02, 0.3]].map(([x, y, w, h]) => at(new B(w, h, 0.05), x, y, 0.24)), at(new THREE.TorusGeometry(0.112, 0.018, 12, 40), 0, 2.135, 0.245)]), grey);
  add(mergeGeometries([at(new B(0.42, 0.26, 0.03), 0, 2.52, 0.232), at(new C(0.1, 0.1, 0.05, 32).rotateX(Math.PI / 2), 0, 2.135, 0.225),
    // the door at the side, with its lock and hinges
    ...[[2.67, 0.38, 0.006], [1.95, 0.38, 0.006]].map(([y, d, h]) => at(new B(0.004, h, d), 0.281, y, 0)), ...[-0.19, 0.19].map((z) => at(new B(0.004, 0.726, 0.006), 0.281, 2.31, z)), at(new C(0.016, 0.016, 0.012, 16).rotateZ(Math.PI / 2), 0.283, 2.31, 0.14)]), dark);
  // the front lens, coated
  add(at(new THREE.SphereGeometry(0.16, 32, 10, 0, Math.PI * 2, 0, 0.6).rotateX(Math.PI / 2), 0, 2.135, 0.116), new Mat({ color: 0x1c1430, ...pbr({ roughness: 0.05, metalness: 0.6 }) }));
  add(at(new THREE.PlaneGeometry(0.44, 0.11), 0, 1.93, 0.2335), new Mat({ map: canvasTexture(512, 128, (x) => {
    x.fillStyle = '#e9e6da'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#1b1d20'; x.textAlign = 'center'; x.font = '700 50px system-ui, sans-serif'; x.fillText('ORDNUNGSAMT', 256, 60); x.font = '500 34px system-ui, sans-serif'; x.fillText(office, 256, 104);
  }) }));
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glareTexture(), color: new THREE.Color(...colour), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
  flash.position.set(0, 2.52, 0.4); flash.scale.setScalar(16); flash.visible = false; g.add(flash);
  return { group: g, flash };
}
export function createSign(low, limit = LIMIT) {
  const g = new THREE.Group(), Mat = low ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.8, 10).translate(0, 1.1, 0), new Mat({ color: 0x8a8f94 }));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40).translate(0, 2.35, 0.045), new Mat({ map: canvasTexture(256, 256, (x) => {
    x.fillStyle = '#c4161c'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#f4f4f0'; x.beginPath(); x.arc(128, 128, 98, 0, 7); x.fill();
    x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 98px "Arial Narrow", Arial, sans-serif'; x.fillText(String(limit), 128, 134, 170);
  }) }));
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 40).rotateX(Math.PI / 2).translate(0, 2.35, 0.032), post.material);
  g.add(post, face, back); g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = !low; });
  return g;
}

// the picture as such devices take it: grey, coarse, pulled to full contrast, with the reading in a bar
export function develop(shot, bar) {
  const c = document.createElement('canvas'); c.width = 480; c.height = 320; const x = c.getContext('2d', { willReadFrequently: true });
  const h = Math.min(shot.height, shot.width / 1.5), W = h * 1.5; x.drawImage(shot, (shot.width - W) / 2, (shot.height - h) / 2, W, h, 0, 0, 480, 320);
  const d = x.getImageData(0, 0, 480, 320), a = d.data, hist = new Uint32Array(256), n = 480 * 320;
  for (let i = 0; i < a.length; i += 4) { a[i] = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]; hist[a[i]]++; }
  const level = (k) => { let q = 0, s = 0; while (q < 255 && (s += hist[q]) < k * n) q++; return q; }, lo = level(0.01), hi = Math.max(lo + 24, level(0.99));
  for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = 245 * Math.min(1, Math.max(0, (a[i] - lo) / (hi - lo))) + 14 * (Math.random() - 0.5);
  x.putImageData(d, 0, 0);
  x.fillStyle = '#000'; x.fillRect(0, 0, 480, 26); x.fillStyle = '#fff'; x.font = '600 16px ui-monospace, monospace'; x.fillText(bar, 10, 19);
  return c;
}

// hooks: H(x, z) ground height, photo(eye, target) → a canvas or null, say(text, s), puff(point, colours, n, speed),
// event(e)
export function createSpeedTrap({ scene, low, hooks }) {
  let box = null, sign = null, on = false, up = false, flash = 0, wait = 0, due = null, letter = null, gone = 0, caught = null, open = null, light = null;
  const record = { count: 0, euros: 0, points: 0 }, v = new THREE.Vector3(), w = new THREE.Vector3();

  // beside the way the driver is going, looking back at them
  function putUp(p, dx, dz) {
    caught = null;
    if (!box) { box = createBox(low); sign = createSign(low); }
    for (const [o, far, side] of [[sign, SIGN, 7], [box.group, BOX, 6]]) {
      const x = p[0] + dx * far - dz * side, z = p[2] + dz * far + dx * side;
      o.position.set(x, hooks.H(x, z), z); o.rotation.set(0, Math.atan2(-dx, -dz), 0); scene.add(o);
    }
    up = true; wait = 0;
  }
  function takeDown() { if (box) scene.remove(box.group, sign); up = false; }

  // An objection goes to Würzburg and back at the speed of light, in real minutes; the answer finds one anywhere.
  function object() {
    const f = open; if (!f) return false;
    open = null;
    if (!light) { hooks.say('There is no Earth left to object to. The fine stands.', 6); closeLetter(); return true; }
    const min = (light / 60).toFixed(1);
    hooks.say(`Your objection is on its way. At the speed of light it takes ${min} minutes to Earth today, and the answer as long again.`, 8);
    closeLetter(); hooks.event({ type: 'objection', answerInS: Math.round(2 * light) });
    setTimeout(() => sheet(`<h3 style="margin:6px 0 8px;font-size:18px;color:inherit">Your objection</h3>
      <p style="margin:0 0 6px">It took ${min} minutes to reach Earth. It was read for four seconds. This answer took ${min} minutes back.</p><p style="margin:0 0 8px;font-size:16px;font-weight:700">Rejected.</p>`, f.no), 2000 * light + 4000);
    return true;
  }

  function sheet(html, no) {
    closeLetter();
    const el = letter = document.createElement('section'); el.id = 'speed-letter'; el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;left:16px;top:84px;width:min(560px,calc(100vw - 24px));box-sizing:border-box;padding:16px 20px 12px;z-index:6;background:#f3f0e6;color:#1d1f22;font:13px/1.45 system-ui,"Segoe UI",sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.55);transform:translateY(-12px) rotate(-.6deg);opacity:0;transition:opacity .5s,transform .5s;cursor:pointer';
    el.innerHTML = `<div style="display:flex;justify-content:space-between;gap:12px;font-size:11.5px;color:#5a5d60"><span>Ordnungsamt Würzburg, Außenstelle Mars</span><span>No. MARS-${String(no).padStart(4, '0')}</span></div>${html}
      <p style="margin:0;font-size:11px;color:#5a5d60">Invented: there is no such office, and nobody wants your money. The rates and the light time are real.</p>`;
    el.addEventListener('click', closeLetter); document.body.append(el);
    requestAnimationFrame(() => { el.style.opacity = 1; el.style.transform = 'rotate(-.6deg)'; });
    clearTimeout(gone); gone = setTimeout(closeLetter, 18000);
    return el;
  }
  function showLetter({ fine, photo, height, no }) {
    const licence = record.points >= 8 ? `With ${record.points} points your licence is withdrawn. As nobody up here can take it from you, please withdraw it yourself.` : height > 3 ? `You passed ${Math.round(height)} m above the camera. The limit also applies up there.` : REMARKS[(record.count - 1) % REMARKS.length];
    const row = (a, b) => `<tr><td style="padding:1px 14px 1px 0;color:#5a5d60">${a}</td><td style="font-weight:600">${b}</td></tr>`;
    const el = sheet(`<h3 style="margin:6px 0 8px;font-size:18px;color:inherit">Bußgeldbescheid <span style="font-weight:400;font-size:13px">(a speeding fine)</span></h3>
      <div style="display:flex;gap:16px;flex-wrap:wrap"><div data-photo></div><table style="border-collapse:collapse;font-size:13px;align-self:flex-start">
      ${row('Measured', `${fine.measured} km/h`)}${row('Less tolerance', `${fine.counted} km/h`)}${row('Allowed', `${LIMIT} km/h`)}${row('Too fast by', `${fine.over} km/h`)}
      ${row('Fine', `€${fine.euros}`)}${row('Points', `${fine.points} (now ${record.points})`)}${fine.months ? row('Driving ban', `${fine.months} month${fine.months > 1 ? 's' : ''}`) : ''}</table></div>
      <p style="margin:10px 0 8px">${licence}</p><button type="button" style="margin:0 0 8px;padding:5px 12px;font:600 13px system-ui,sans-serif;color:#1d1f22;background:#dcd7c6;border:1px solid #a9a491;border-radius:4px;cursor:pointer">Object${matchMedia('(pointer: coarse)').matches ? '' : ' (O)'}</button>`, no);
    open = { no }; el.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); object(); });
    if (photo) { photo.style.cssText = 'display:block;width:240px;height:160px'; el.querySelector('[data-photo]').append(photo); }
  }
  function closeLetter() { letter?.remove(); letter = open = null; }

  return {
    // the camera, for those who look around, shoot or drive into it (null: none is up)
    get at() { return up ? box.group.position : null; },
    get group() { return box?.group; },
    get record() { return { ...record }; },
    object,
    // lightS: how long light takes to the Earth, null: there is none any more
    start(here, lightS) { this.stop(); on = here; light = lightS; record.count = record.euros = record.points = 0; },
    stop() { takeDown(); closeLetter(); on = false; due = caught = null; flash = 0; },
    carry(M, Q) { if (up) for (const o of [box.group, sign]) { o.position.applyMatrix4(M); o.quaternion.premultiply(Q); } },
    // it has been shot or run over: the next one will be put up further on
    destroy() { if (!up) return; hooks.puff(v.copy(box.group.position).setY(box.group.position.y + 2.2), [0x7d8580, 0x3a3f42, 0xffcc66], 90, 4); takeDown(); wait = 15; },
    // car: { p, v } while someone drives, else null
    update(dt, car) {
      if (!on) return;
      if (due && (due.t -= dt) < 0) { showLetter(due); due = null; }
      if (flash > 0) { flash = Math.max(0, flash - dt / 0.35); box.flash.material.opacity = flash; box.flash.visible = flash > 0; }
      wait -= dt;
      if (!car) return;
      const speed = Math.hypot(car.v[0], car.v[2]);
      if (!up || Math.hypot(car.p[0] - box.group.position.x, car.p[2] - box.group.position.z) > (caught ? CAUGHT : MISSED)) { if (speed > 12 && !(wait > 0 && !up)) putUp(car.p, car.v[0] / speed, car.v[2] / speed); return; }
      if (wait > 0) return;
      // in its field of view and coming closer?
      const b = box.group; v.set(car.p[0], car.p[1], car.p[2]).sub(b.position); w.set(0, 0, 1).applyQuaternion(b.quaternion);
      const height = v.y, ahead = v.x * w.x + v.z * w.z, aside = Math.abs(v.x * w.z - v.z * w.x), closing = -(car.v[0] * w.x + car.v[2] * w.z);
      if (ahead < 8 || ahead > 34 || aside > 35 || Math.abs(height) > 90 || closing < 5) return;
      const fine = fineFor(speed * 3.6); if (!fine) return;
      wait = 8; caught = true;
      const shot = hooks.photo(w.set(0, 2.52, 0.4).applyQuaternion(b.quaternion).add(b.position), new THREE.Vector3(...car.p));
      flash = 1; box.flash.material.opacity = 1; box.flash.visible = true;
      record.count++; record.euros += fine.euros; record.points += fine.points;
      due = { t: 4, no: record.count, fine, height, photo: shot && develop(shot, `MARS  LIMIT ${LIMIT}  MEASURED ${fine.measured} km/h`) };
      hooks.say('Flash. Was that a speed camera? On Mars?', 4);
      hooks.event({ type: 'fine', kmh: fine.measured, over: fine.over, euros: fine.euros, points: fine.points });
    },
  };
}
