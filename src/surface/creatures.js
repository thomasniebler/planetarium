// Creatures: harmless procedural cartoon aliens (wander, get curious, flee when you shoot near them, hop higher on
// low-g worlds) and the Lanternfolk of the city worlds (the Order of the Slow Lantern): tall, pale-glowing porcelain
// beings with a halo ring and a small floating lantern, who drift slowly, greet you, and are unreasonably kind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './noise.js';

function painted(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([color.r, color.g, color.b], 3 * i);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const at = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  return geo;
};

// One species = one merged geometry (body, eyes, legs, antennae with vertex colours) -> one draw call per creature.
function speciesGeometry(R, base, float) {
  const parts = [];
  const hsl = {}; base.getHSL(hsl);
  const body = new THREE.Color().setHSL((hsl.h + (R() - 0.5) * 0.5 + 1) % 1, 0.55 + 0.35 * R(), 0.45 + 0.2 * R());
  const accent = new THREE.Color().setHSL((hsl.h + 0.5 + (R() - 0.5) * 0.3) % 1, 0.7, 0.55);
  const shape = Math.floor(R() * 4);   // 0 blob, 1 capsule, 2 pear (cone), 3 wide flat
  const H = 0.5 + R() * 0.9;           // body height (m)
  const legH = float ? 0 : (R() < 0.25 ? 0 : 0.15 + R() * 0.35);
  let bodyGeo, topY, rad;
  if (shape === 0) { rad = H * 0.55; bodyGeo = at(new THREE.SphereGeometry(rad, 14, 10), 0, legH + rad, 0); topY = legH + 2 * rad; }
  else if (shape === 1) { rad = H * 0.3; bodyGeo = at(new THREE.CapsuleGeometry(rad, H * 0.5, 4, 12), 0, legH + H * 0.55, 0); topY = legH + H * 1.1; }
  else if (shape === 2) { rad = H * 0.45; bodyGeo = at(new THREE.SphereGeometry(rad, 14, 10), 0, legH + H * 0.5, 0, 0, 0, 0, 1, 1.35, 1); topY = legH + H * 1.1; }
  else { rad = H * 0.7; bodyGeo = at(new THREE.SphereGeometry(rad, 16, 8), 0, legH + H * 0.3, 0, 0, 0, 0, 1, 0.55, 1); topY = legH + H * 0.7; }
  parts.push(painted(bodyGeo, body));
  // belly patch
  parts.push(painted(at(new THREE.SphereGeometry(rad * 0.7, 10, 8), 0, legH + (topY - legH) * 0.42, rad * 0.38, 0, 0, 0, 1, 1, 0.6), accent));
  // eyes (1..5) on the front, some on stalks
  const eyes = 1 + Math.floor(R() * 5), stalks = R() < 0.35;
  const eyeR = 0.06 + R() * 0.09 * (eyes === 1 ? 2 : 1);
  for (let i = 0; i < eyes; i++) {
    const a = eyes === 1 ? 0 : (i / (eyes - 1) - 0.5) * 1.4;
    let ex = Math.sin(a) * rad * 0.8, ey = topY - rad * 0.35 - Math.abs(a) * 0.05, ez = Math.cos(a) * rad * 0.8;
    if (stalks) {
      ey = topY + 0.18; ex *= 0.6; ez *= 0.5;
      parts.push(painted(at(new THREE.CylinderGeometry(0.02, 0.025, 0.3, 5), ex, topY + 0.02, ez), body));
    }
    parts.push(painted(at(new THREE.SphereGeometry(eyeR, 10, 8), ex, ey, ez), new THREE.Color(1, 1, 1)));
    parts.push(painted(at(new THREE.SphereGeometry(eyeR * 0.5, 8, 6), ex * 1.04, ey, ez + eyeR * 0.65), new THREE.Color(0.02, 0.02, 0.03)));
  }
  // legs or tentacles
  const legs = legH > 0 ? [2, 3, 4, 6][Math.floor(R() * 4)] : 0;
  for (let i = 0; i < legs; i++) {
    const a = i / legs * Math.PI * 2 + 0.3;
    parts.push(painted(at(new THREE.CylinderGeometry(0.04, 0.06, legH + 0.1, 6), Math.cos(a) * rad * 0.5, legH / 2, Math.sin(a) * rad * 0.5), accent));
    parts.push(painted(at(new THREE.SphereGeometry(0.08, 6, 4), Math.cos(a) * rad * 0.5, 0.03, Math.sin(a) * rad * 0.5 + 0.04, 0, 0, 0, 1, 0.5, 1.4), accent));
  }
  if (legH === 0 && !float) {   // tentacle skirt
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      parts.push(painted(at(new THREE.ConeGeometry(0.07, 0.35, 5), Math.cos(a) * rad * 0.6, 0.12, Math.sin(a) * rad * 0.6, Math.PI, 0, 0), accent));
    }
  }
  if (float) {                 // jellyfish-ish dangly bits for floaters
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      parts.push(painted(at(new THREE.CylinderGeometry(0.02, 0.01, 1.2, 4), Math.cos(a) * rad * 0.5, -0.5, Math.sin(a) * rad * 0.5), accent));
    }
  }
  // antennae with blobs
  if (R() < 0.6) {
    for (const sx of [-1, 1]) {
      parts.push(painted(at(new THREE.CylinderGeometry(0.015, 0.02, 0.4, 4), sx * rad * 0.3, topY + 0.15, -rad * 0.1, 0, 0, sx * 0.4), body));
      parts.push(painted(at(new THREE.SphereGeometry(0.06, 8, 6), sx * (rad * 0.3 + 0.08), topY + 0.34, -rad * 0.1), accent));
    }
  }
  // a little smile
  parts.push(painted(at(new THREE.TorusGeometry(rad * 0.25, 0.015, 4, 10, Math.PI), 0, topY - rad * 0.75, rad * 0.93, Math.PI, 0, 0), new THREE.Color(0.1, 0.03, 0.03)));
  const geo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return { geo, height: topY + (stalks ? 0.3 : 0), radius: Math.max(rad, topY / 2), eyes, color: body, accent, hop: 0.5 + R() };
}

export const ALIEN_LAST = [
  'Blorp!', 'Tell my 14 mothers I loved them. Most of them.', 'Worth it for the view!', 'I was two days from retirement!',
  'Not the antennae!', 'Pfffft.', 'My insurance covers lasers, right? RIGHT?', 'Squee!', 'I regret nothing. Except standing here.',
  'You could have just said hello!', 'Wheee—', 'I am made of 70% confetti, it turns out.', 'Rude!', 'Ow, my everything!',
  'Bloop bleep. (This is very offensive in my language.)', 'I left the stove on anyway.',
];
export const ALIEN_HELLO = [
  'It blinks at you with all {eyes} eyes and offers you a pebble.', 'It says "blip?" and pats your boot.',
  'It sniffs your spacesuit and sneezes glitter.', 'It hums a tune that sounds suspiciously like your ringtone.',
  'It tries to trade you a very small rock for your entire ship.', 'It does a little dance. You are not sure it is friendly. It is.',
];

export const WISE_NAME = 'the Order of the Slow Lantern';
export const WISE_HELLO = [
  'Welcome, traveller. We heard your ship land three districts away. It sounded brave.',
  'Ah, a visitor. Sit, if you like. The bench is warm; we asked it nicely.',
  'Hello. You look like someone who has come a long way to stand exactly here.',
  'Greetings. Your boots carry dust from {n} worlds. That is a good number.',
];
export const WISE_TALK = [
  'Would you like tea? It steeps at exactly the temperature of patience. (You sip it. It is perfect.)',
  'A riddle: what has a horizon but no edge? — Every world you will ever stand on.',
  'A riddle: what grows lighter the more of it you give away? — Kindness. Also, oddly, cargo.',
  'Your landing was elegant. Well — confident. Confidence is a kind of elegance.',
  'Here: a lantern-seed. Plant it nowhere; carry it everywhere. (It weighs nothing. Literally: we checked.)',
  'We measure our city not in towers but in conversations. You are now in {m} of them.',
  'The light you see from your home star left it eight minutes ago. Mine left me this morning. Same thing, really.',
  'Shooting things is a way of asking a question. We find asking works too.',
  'May your orbits be stable and your snacks un-squashed.',
];
export const WISE_LAST = [
  'Ah. A lesson in impermanence. I will be back after tea.', 'I forgive you. Please check your safety catch.',
  'A brief flash, as all things are. Be kind to the next one.', 'I become light. You become someone who did that. Think on it.',
  'Oh! That tickled. Farewell, small one.', 'Every ending is a door. This one was a laser. Still a door.',
  'No hard feelings. I have no feelings that are hard.',
];
export const WISE_MISS = [
  'The Lanterner watches the scorch mark with interest. "Aim is a kind of attention," they say.',
  '"You are practising," a Lanterner observes kindly. "Practise on the rock. It has volunteered."',
];

function wiseGeometry() {
  const porcelain = new THREE.Color(0.86, 0.9, 0.95), gold = new THREE.Color(1.0, 0.82, 0.4), sash = new THREE.Color(0.35, 0.55, 0.8);
  // a tall, slender, tapering body of turned porcelain (lathe profile), floating – no legs
  const prof = [[0.0, 0.25], [0.18, 0.3], [0.32, 0.6], [0.28, 1.2], [0.2, 1.7], [0.24, 1.95], [0.18, 2.1], [0.0, 2.12]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const parts = [painted(new THREE.LatheGeometry(prof, 14), porcelain)];
  // long smooth head (elongated egg) with two narrow gold eye slits
  parts.push(painted(at(new THREE.SphereGeometry(0.17, 14, 10), 0, 2.38, 0, 0, 0, 0, 1, 1.45, 1), porcelain));
  for (const sx of [-1, 1]) parts.push(painted(at(new THREE.BoxGeometry(0.085, 0.018, 0.04), sx * 0.065, 2.42, 0.15, 0, 0, sx * -0.15), gold));
  // a diagonal sash of woven light (no robes)
  parts.push(painted(at(new THREE.TorusGeometry(0.27, 0.03, 4, 18), 0, 1.25, 0, Math.PI / 2 + 0.5, 0, 0, 1, 1, 0.85), sash));
  // slender arms
  for (const sx of [-1, 1]) {
    parts.push(painted(at(new THREE.CapsuleGeometry(0.045, 0.75, 3, 6), sx * 0.32, 1.45, 0.05, 0.2, 0, sx * 0.18), porcelain));
  }
  const geo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return geo;
}

const SYL = ['ae', 'lo', 'ven', 'ti', 'ra', 'sul', 'mi', 'oth', 'ka', 'el', 'yr', 'nai', 'so', 'ren', 'il'];
const wiseName = (R) => {
  const n = () => { let s = ''; for (let i = 0, k = 2 + Math.floor(R() * 2); i < k; i++) s += SYL[Math.floor(R() * SYL.length)]; return s; };
  const a = n(); return a[0].toUpperCase() + a.slice(1) + ' of the ' + ['Ninth Stair', 'Quiet Bridge', 'Long Noon', 'Second Kettle', 'Far Window'][Math.floor(R() * 5)];
};

export function createCreatures({ spec, H, low, platformR, greet, ok = () => true }) {
  const group = new THREE.Group();
  const R = rng(spec.seed * 3 + 11);
  const list = [];
  const float = spec.kind === 'gas';
  const base = new THREE.Color().fromArray(spec.colors?.ground2 || spec.colors?.ground || [0.5, 0.5, 0.5]);
  const nAliens = Math.min(low ? 20 : 40, spec.life?.aliens || 0);
  const species = [];
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x222222 });
  if (nAliens > 0) for (let i = 0, k = 1 + Math.floor(R() * 3); i < k; i++) species.push(speciesGeometry(rng(spec.seed * 7 + i * 101), base, float));
  for (let i = 0; i < nAliens; i++) {
    const sp = species[i % species.length];
    const m = new THREE.Mesh(sp.geo, mat);
    let x, z, y0 = 0;
    if (i === 0 && !float) [x, z] = greet.alien;        // one friendly greeter in front of the landing site
    else {
      for (let k = 0; k < 12; k++) {
        const a = R() * Math.PI * 2, d = float ? platformR + 6 + R() * 50 : 14 + Math.pow(R(), 0.8) * 180;
        x = Math.cos(a) * d; z = Math.sin(a) * d;
        if (float || ok(x, z)) break;
      }
    }
    if (float) { y0 = (i === 0 ? 3 : -6 + R() * 22); if (i === 0) [x, z] = greet.floater; }
    m.position.set(x, float ? y0 : H(x, z), z);
    m.rotation.y = R() * Math.PI * 2;
    group.add(m);
    list.push({
      kind: 'alien', obj: m, sp, home: new THREE.Vector2(x, z), target: new THREE.Vector2(x, z), y0, speed: 0.6 + R() * 0.8,
      phase: R() * 10, flee: 0, curious: 0, radius: sp.radius, height: sp.height, alive: true, wait: R() * 3, hello: 0,
    });
  }
  // the Lanternfolk
  const nWise = Math.min(12, spec.life?.wise || 0);
  let wise = null;
  if (nWise > 0) {
    wise = { geo: wiseGeometry(), mat: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x8899aa, emissiveIntensity: 0.55 }),
      halo: new THREE.TorusGeometry(0.32, 0.025, 6, 32), haloMat: new THREE.MeshBasicMaterial({ color: 0xffe9b0 }),
      lantern: new THREE.IcosahedronGeometry(0.11, 1), lanternMat: new THREE.MeshBasicMaterial({ color: 0xffd27a }) };
    for (let i = 0; i < nWise; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(wise.geo, wise.mat));
      const halo = new THREE.Mesh(wise.halo, wise.haloMat); halo.position.y = 2.78; halo.rotation.x = Math.PI / 2 - 0.25;
      const lantern = new THREE.Mesh(wise.lantern, wise.lanternMat); lantern.position.set(0.55, 1.6, 0.2);
      g.add(halo, lantern);
      const a = R() * Math.PI * 2, d = 7 + R() * 28;
      const [x, z] = i === 0 ? greet.wise : [Math.cos(a) * d, Math.sin(a) * d];
      g.position.set(x, H(x, z) + 0.15, z);
      group.add(g);
      list.push({
        kind: 'wise', obj: g, halo, lantern, home: new THREE.Vector2(x, z), target: new THREE.Vector2(x, z), y0: 0.15, speed: 0.35,
        phase: R() * 10, flee: 0, curious: 0, radius: 0.45, height: 2.7, alive: true, wait: R() * 5, hello: 0, name: wiseName(R), talk: Math.floor(R() * 9),
      });
    }
  }

  const tmp = new THREE.Vector2();
  const retarget = (c, r) => { const a = Math.random() * 6.28, d = Math.random() * r; c.target.set(c.home.x + Math.cos(a) * d, c.home.y + Math.sin(a) * d); };
  function update(dt, t, player, g) {
    for (const c of list) {
      if (!c.alive) continue;
      const o = c.obj, px = player.x - o.position.x, pz = player.z - o.position.z, dp = Math.hypot(px, pz);
      let moving = false;
      if (c.kind === 'alien') {
        c.flee = Math.max(0, c.flee - dt);
        if (c.flee > 0) {           // run away from the player
          tmp.set(-px, -pz).normalize();
          o.position.x += tmp.x * c.speed * 3.2 * dt; o.position.z += tmp.y * c.speed * 3.2 * dt;
          o.rotation.y = Math.atan2(tmp.x, tmp.y); moving = true;
        } else if (dp < 10) {      // curious: turn to look at the player, keep a polite distance
          c.curious = Math.min(1, c.curious + dt);
          const want = Math.atan2(px, pz);
          o.rotation.y += Math.atan2(Math.sin(want - o.rotation.y), Math.cos(want - o.rotation.y)) * Math.min(1, dt * 3);
          if (dp > 4) { o.position.x += px / dp * c.speed * 0.5 * dt; o.position.z += pz / dp * c.speed * 0.5 * dt; moving = true; }
        } else {                   // wander between random spots around home
          c.wait -= dt;
          tmp.set(c.target.x - o.position.x, c.target.y - o.position.z);
          if (tmp.length() < 0.5 || c.wait > 0) {
            if (c.wait <= 0) { c.wait = 1 + Math.random() * 4; retarget(c, 12); }
          } else {
            tmp.normalize();
            o.position.x += tmp.x * c.speed * dt; o.position.z += tmp.y * c.speed * dt;
            o.rotation.y = Math.atan2(tmp.x, tmp.y); moving = true;
          }
        }
        // cartoon hop: hop height ~ v^2/2g with a fixed take-off speed, so they bounce higher on low-g worlds
        const hopV = 1.2 * c.sp.hop, period = Math.min(3, 2 * hopV / g + 0.15);
        const ph = ((t + c.phase) % period) / period;
        const hop = moving ? Math.min(2.5, hopV * hopV / (2 * g)) * 4 * ph * (1 - ph) : 0;
        const squash = moving ? 1 + 0.12 * Math.sin(ph * Math.PI * 2) : 1 + 0.04 * Math.sin(t * 3 + c.phase);
        if (c.kind === 'alien' && c.y0 !== 0) o.position.y = c.y0 + Math.sin(t * 0.7 + c.phase) * 0.6;   // floaters
        else o.position.y = H(o.position.x, o.position.z) + hop;
        o.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      } else {                     // Lanternfolk: slow drifting, turn toward visitors, halo spins, lantern bobs
        if (dp < 14) {
          const want = Math.atan2(px, pz);
          o.rotation.y += Math.atan2(Math.sin(want - o.rotation.y), Math.cos(want - o.rotation.y)) * Math.min(1, dt * 1.5);
        } else {
          c.wait -= dt;
          tmp.set(c.target.x - o.position.x, c.target.y - o.position.z);
          if (tmp.length() < 0.3 || c.wait > 0) {
            if (c.wait <= 0) { c.wait = 4 + Math.random() * 8; retarget(c, 6); }
          } else { tmp.normalize(); o.position.x += tmp.x * c.speed * dt; o.position.z += tmp.y * c.speed * dt; o.rotation.y = Math.atan2(tmp.x, tmp.y); }
        }
        o.position.y = H(o.position.x, o.position.z) + 0.15 + 0.06 * Math.sin(t * 0.9 + c.phase);
        c.halo.rotation.z = t * 0.6 + c.phase;
        c.lantern.position.set(Math.cos(t * 0.5 + c.phase) * 0.6, 1.6 + 0.12 * Math.sin(t * 1.3 + c.phase), Math.sin(t * 0.5 + c.phase) * 0.6);
      }
    }
  }

  // Ray vs. bounding spheres (body centre at half height). Returns { c, t } of the nearest hit.
  function raycast(ray, maxT) {
    let best = null, bestT = maxT;
    const cen = new THREE.Vector3();
    for (const c of list) {
      if (!c.alive) continue;
      const r = c.kind === 'wise' ? 0.5 : c.radius;
      // two spheres for tall beings
      const n = c.kind === 'wise' ? 3 : 1;
      for (let k = 0; k < n; k++) {
        cen.copy(c.obj.position); cen.y += c.kind === 'wise' ? 0.6 + k * 0.85 : c.height * 0.5 - (c.y0 && c.kind === 'alien' ? 0 : 0);
        const t = raySphere(ray, cen, r);
        if (t !== null && t < bestT) { bestT = t; best = c; }
      }
    }
    return best ? { c: best, t: bestT } : null;
  }

  function dispose() {
    species.forEach((s) => s.geo.dispose());
    mat.dispose();
    if (wise) { wise.geo.dispose(); wise.mat.dispose(); wise.halo.dispose(); wise.haloMat.dispose(); wise.lantern.dispose(); wise.lanternMat.dispose(); }
  }
  return { group, list, update, raycast, dispose };
}

export function raySphere(ray, c, r) {
  const ox = ray.origin.x - c.x, oy = ray.origin.y - c.y, oz = ray.origin.z - c.z;
  const b = ox * ray.direction.x + oy * ray.direction.y + oz * ray.direction.z;
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : (cc < 0 ? 0 : null);
}
