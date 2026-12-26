// The night shift, on its coffee break: three of the page's own peoples (surface/peoples.js, invented) around a table.
// Bodies, gait and faces are the ones from the city worlds; here they only stand, talk, and hold on to their mugs.
import * as THREE from 'three';
import { createCreatures } from '../surface/creatures.js';

// seat: where they stand; line: what they say when spoken to; chat: what one hears on the way past
export const SHIFT = [
  { people: 'murrak', job: 'foreman', at: [2.95, -17.2], mugs: 1, lines: [
    'You are not on the list. Nobody is on the list. The list is a rehearsal.', 'The canvas? It tore in 1998. We hung dark energy over it. Nobody has complained.', 'We ordered 5 per cent matter and 95 per cent filler. It is all in the invoice.',
    'Break is until the next Big Bang. Union rules.', 'The speed of light is not a law. It is the site limit. Children live here.', 'Do not touch the lever. (Pause.) Everybody touches the lever.'] },
  { people: 'pip', job: 'stars, small', at: [0.4, -18.6], mugs: 1, lines: [
    'I do the twinkling. By hand. From behind. With a stick.', 'We ran out of blue, so most of space is black. Sorry.', 'There are two trillion galaxies. I have painted four. The rest is a stamp.',
    'Pluto was a planet until we needed the stand.', 'If you see a star go out: that was my elbow.'] },
  { people: 'myco', job: 'damp', at: [0.35, -16.5], mugs: 1, lines: [
    'We make the clouds. We ARE some of the clouds.', 'The Moon smells of gunpowder. We tried lavender first.', 'Dark matter? That is the stuff under the carpet. Do not lift the carpet.',
    'You are from the third one? How is the third one? We always liked the smell.', 'Life was a stain. We scrubbed. It learnt to swim.'] },
];

export function createPeople({ low, sun, H, center, mug, ok }) {
  const group = new THREE.Group(), white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const atmoU = { uSunDir: { value: sun.clone().normalize() }, uSunG: { value: new THREE.Color(1, 0.95, 0.86) } };
  const cloudU = { tCloudSun: { value: white }, uCloudSun: { value: new THREE.Vector4() }, uCloudWay: { value: new THREE.Vector3() } };
  const all = SHIFT.map((s, i) => {
    const crew = createCreatures({ spec: { kind: 'city', name: `Workshop ${s.people}`, seed: 4100 + 37 * i, people: s.people, life: { wise: 1, aliens: 0 }, g: 9.81, pressureBar: 1, colors: null }, H: () => 0, low, platformR: 0, greet: { wise: s.at, alien: [0, 0], floater: [0, 0] }, ok, atmoU, cloudU });
    group.add(crew.group);
    const c = crew.list.find((x) => x.kind === 'wise'), facing = Math.atan2(center[0] - s.at[0], center[1] - s.at[1]);
    if (c) { c.body.yaw = facing; c.home.set(...s.at); }
    const cup = mug(); if (c) c.obj.add(cup);
    return { ...s, crew, c, cup, facing, y: 0, vy: 0, flip: 0, drift: 0.6 + 0.35 * i, said: i, spin: i };
  });
  const v = new THREE.Vector3(), mid = new THREE.Vector3(), off = new THREE.Vector3(), tilt = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  return {
    group, all,
    solids: () => all.filter((a) => a.c).map((a) => ({ x: a.c.obj.position.x, z: a.c.obj.position.z, r: Math.min(0.75, a.c.radius + 0.1), y0: a.y, y1: a.y + a.c.height })),
    nearest(p, reach) { let best = null, d = reach; for (const a of all) if (a.c) { const l = Math.hypot(p.x - a.c.obj.position.x, p.z - a.c.obj.position.z); if (l < d) { d = l; best = a; } } return best; },
    talk(a) { a.c.speak = 5; a.c.hello = 1; a.said = (a.said + 1) % a.lines.length; return { who: a.c.name, text: a.lines[a.said] }; },
    // g in m/s²; ceiling: the height of it. They fall, float and stand on their heads like everything else, only calmly
    update(dt, t, player, g) {
      for (const a of all) {
        const c = a.c; if (!c) continue; c.wait = 1e9; c.goal = null;
        c.obj.position.y = 0; a.crew.update(dt, t, player);
        if (Math.hypot(player.x - c.home.x, player.z - c.home.y) > 5 && !(c.speak > 0)) { const d = Math.atan2(Math.sin(a.facing - c.body.yaw), Math.cos(a.facing - c.body.yaw)); c.body.yaw += d * Math.min(1, 2 * dt); }
        c.obj.position.x = c.home.x; c.obj.position.z = c.home.y;
        const top = H - c.height, float = Math.abs(g) < 0.3;
        if (float) { const want = a.drift + 0.35 * Math.sin(t * 0.31 + a.spin * 2); a.vy += ((want - a.y) * 0.5 - a.vy * 0.9) * dt; } else a.vy -= g * dt;
        a.y += a.vy * dt; if (a.y < 0) { a.y = 0; a.vy = Math.max(0, -0.1 * a.vy); } else if (a.y > top) { a.y = top; a.vy = Math.min(0, -0.1 * a.vy); }
        const to = float ? 0.22 * Math.sin(t * 0.23 + a.spin * 1.7) : g < 0 ? Math.PI : 0; a.flip += (to - a.flip) * (1 - Math.exp(-2.6 * dt));
        // turned about the middle of the body, not about the feet
        tilt.setFromAxisAngle(Z, a.flip); mid.set(0, c.height / 2, 0); off.copy(mid).applyQuaternion(tilt);
        c.obj.rotation.set(0, c.body.yaw, 0); c.obj.quaternion.multiply(tilt); v.set(mid.x - off.x, mid.y - off.y, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, c.body.yaw);
        c.obj.position.y = a.y + v.y; c.obj.position.x += v.x; c.obj.position.z += v.z;
        const arm = c.sp.rig?.arms?.find((x) => x.side > 0) ?? c.sp.rig?.arms?.[0], scale = 1 / c.size;
        a.cup.visible = c.obj.visible && !!arm;
        if (arm) { const P = c.sp.rig.palm; if (P) c.body.point(arm.hand, P, a.cup.position); else a.cup.position.copy(c.body.P[arm.hand]); a.cup.scale.setScalar(scale); a.cup.position.y -= 0.02 * scale; }
      }
    },
    dispose() { for (const a of all) a.crew.dispose(); white.dispose(); },
  };
}
