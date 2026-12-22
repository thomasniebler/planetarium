// How the creatures move. Nothing is played back: the legs step because the body moves on. A foot on the ground stays
// where it is until its turn comes, then swings to where the hip will need it, and the knee follows from the bone
// lengths (inverse kinematics). When to walk and when to run follows from gravity: animals of every size change gait at
// the same Froude number v^2 / (g L) (R. McN. Alexander), so on a small world the same animal strides slowly and long.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);

export const froude = (v, g, L) => v * v / (g * L);
export const walkSpeed = (g, L) => Math.sqrt(0.16 * g * L);        // an easy walk
export const runSpeed = (g, L) => Math.sqrt(2.6 * g * L);          // a run for dear life
export const strideLength = (v, g, L) => 2.3 * L * Math.pow(Math.max(1e-4, froude(v, g, L)), 0.3);   // Alexander 1976
export const dutyFactor = (v, g, L) => clamp(0.52 * Math.pow(Math.max(1e-4, froude(v, g, L)), -0.14), 0.34, 0.74);

// when in the cycle each leg lifts off (0..1); from a walk to a trot, tripods for six legs, a wave for eight
export function footfalls(legs, fr) {
  const pairs = Math.max(...legs.map((l) => l.order)) + 1, t = smooth(0.25, 0.7, fr);
  return legs.map((l) => {
    const s = l.side > 0 ? 0 : 0.5;
    if (pairs === 1) return s;
    if (pairs === 2) return (s + l.order * (0.25 + 0.25 * t)) % 1;                // lateral sequence -> trot
    return (s + l.order * (pairs === 3 ? 0.5 : 0.5 + 0.06 * (1 - t))) % 1;          // alternating tripods / tetrapods
  });
}

// Two bones from a to c with the joint bent towards pole; writes the joint to out (c is pulled in when out of reach).
export function bend(a, c, l1, l2, pole, out) {
  const d = c.clone().sub(a), max = (l1 + l2) * 0.995, L = Math.max(1e-6, d.length());
  if (L > max) { d.multiplyScalar(max / L); c.copy(a).add(d); }
  const D = Math.max(Math.min(L, max), Math.abs(l1 - l2) * 1.01 + 1e-6), u = d.normalize(), x = (l1 * l1 - l2 * l2 + D * D) / (2 * D);
  const y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  return out.copy(a).addScaledVector(u, x).addScaledVector(p, y);
}

// A chain of angles in which each follows the one before it, a little later and overshooting slightly.
class Follow {
  constructor(n, stiff, damp) { this.a = new Float32Array(n); this.v = new Float32Array(n); this.k = stiff; this.d = damp; }
  step(target, dt) { let t = target; for (let i = 0; i < this.a.length; i++) { this.v[i] += ((t - this.a[i]) * this.k - this.v[i] * this.d) * dt; this.a[i] += this.v[i] * dt; t = this.a[i]; } }
}

const M4 = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), v6 = new THREE.Vector3(), pole = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qB = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');

export class Body {
  // H(x, z): ground height; R: random numbers; g: gravity (m/s^2)
  constructor(species, { H, g, R, size = 1 }) {
    const rig = this.rig = species.rig; this.species = species; this.H = H; this.g = g; this.size = size; this.R = R;
    this.rest = rig.bones.map((b) => new THREE.Vector3(...b.p)); this.parent = rig.bones.map((b) => b.parent);
    this.P = this.rest.map((p) => p.clone()); this.Q = rig.bones.map(() => new THREE.Quaternion()); this.scale = new Map();
    this.breathe = rig.spine.at(-1);
    this.L = Math.max(0.2, rig.hipH) * size;
    this.yaw = 0; this.speed = 0; this.turn = 0; this.phase = R(); this.t = R() * 50; this.swayP = R() * 10;
    this.neck = { pitch: 0, yaw: 0 }; this.headPitch = 0; this.lean = 0; this.slope = 0; this.roll = 0; this.crouch = 0; this.jawA = 0; this.blink = 0; this.nextBlink = 1 + R() * 4; this.gaze = [0, 0];
    this.tailYaw = new Follow(Math.max(1, rig.tail.length), 60, 9); this.spineYaw = 0; this.dead = 0; this.deadSide = R() < 0.5 ? 1 : -1; this.fallT = 0;
    this.matrices = new Float32Array(rig.bones.length * 16);
    this.legs = rig.legs.map((l) => {
      const r = this.rest, a = r[l.hip], b = r[l.knee], c = r[l.ankle], d = r[l.ball];
      return { ...l, l1: a.distanceTo(b), l2: b.distanceTo(c), l3: c.distanceTo(d), mt: c.clone().sub(d), home: new THREE.Vector3(d.x, 0, d.z), foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), swing: -1, dur: 0.3, high: 0, toe: 0,
        pole: l.sprawl ? new THREE.Vector3(l.side * 0.5, 1, 0) : b.clone().sub(a.clone().lerp(c, a.distanceTo(b) / (a.distanceTo(b) + b.distanceTo(c)))).setX(0).normalize(), dirs: [b.clone().sub(a).normalize(), c.clone().sub(b).normalize(), d.clone().sub(c).normalize()] };
    });
    this.legs.sort((a, b) => a.order - b.order);
    this.placed = false; this.low = 0; this.strike = 0; this.held = false; this.trail = null; this.rear = 0; this.way = 0;
    this.findGraze();
  }

  // object space -> world and back
  toWorld(p, out) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = this.size; return out.set(this.x + (p.x * c + p.z * s) * k, this.y + p.y * k, this.z + (p.z * c - p.x * s) * k); }
  toLocal(p, out) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = 1 / this.size, x = p.x - this.x, z = p.z - this.z; return out.set((x * c - z * s) * k, (p.y - this.y) * k, (z * c + x * s) * k); }

  // which bend of the neck brings the mouth to the grass
  findGraze() {
    const { rig } = this; this.grazePitch = 0; this.grazeBow = 0;
    if (!rig.neck.length || !rig.legs.length || rig.folk || rig.snake) return;
    const mouth = new THREE.Vector3(...rig.mouth).sub(this.rest[rig.head]);
    const yAt = (a, bow) => {
      const base = this.rest[rig.spine[0]], n0 = this.rest[rig.neck[0]], q = new THREE.Quaternion().setFromAxisAngle(AX, bow);
      const p = n0.clone().sub(base).applyQuaternion(q).add(base); let ang = bow;
      for (let i = 0; i < rig.neck.length; i++) { ang += a / rig.neck.length; const next = i + 1 < rig.neck.length ? rig.neck[i + 1] : rig.head; p.add(this.rest[next].clone().sub(this.rest[rig.neck[i]]).applyQuaternion(q.setFromAxisAngle(AX, ang))); }
      return p.add(mouth.clone().applyQuaternion(q.setFromAxisAngle(AX, Math.max(ang, 0.9)))).y;
    };
    for (const bow of [0, 0.08, 0.16, 0.24]) for (let a = 0; a < 2.7; a += 0.06) if (yAt(a, bow) < 0.04) { this.grazePitch = a; this.grazeBow = bow; return; }
    this.grazePitch = 1.6; this.grazeBow = 0.24;
  }

  put(x, z, yaw) { this.trail = null; this.x = x; this.z = z; this.y = this.H(x, z); this.yaw = yaw; this.placed = false; }

  // One step. want: { speed, yaw (heading), head: 'up' | 'low' | 'graze' | 'level', look: world point or null, chew, greet }
  update(dt, want) {
    this.t += dt; const { rig, g, L } = this;
    if (this.dead) want = { speed: 0, yaw: this.yaw, head: 'low', look: null };
    this.low += ((want.low ?? 0) - this.low) * Math.min(1, dt * 2.5); this.strike += ((want.strike ?? 0) - this.strike) * Math.min(1, dt * ((want.strike ?? 0) > this.strike ? 14 : 5));
    // speed and heading change as fast as a body of this size can manage
    const acc = 0.22 * g * (want.hurry ? 2 : 1), dv = want.speed - this.speed; this.speed += clamp(dv, -acc * dt * 1.5, acc * dt);
    const da = wrap(want.yaw - this.yaw), maxTurn = (want.hurry ? 2.6 : 1.3) / Math.sqrt(Math.max(0.4, L)), tt = clamp(da * 2.2, -maxTurn, maxTurn) * (Math.abs(da) < 0.03 && this.speed < 0.02 ? 0 : 1);
    this.turn += (tt - this.turn) * Math.min(1, dt * 5); this.yaw = wrap(this.yaw + this.turn * dt);
    this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt;
    if (!this.held) this.y = this.H(this.x, this.z);
    this.dead ? this.collapse(dt) : (this.lean += (0 - this.lean) * Math.min(1, dt * 3));
    if (rig.snake) { this.slither(dt, want); this.write(); return; }
    if (rig.wings.length) this.fly(dt, want); else if (this.held) this.dangle(dt); else this.walk(dt, want);
    this.face(dt, want);
    if (rig.late) this.armsPose(dt, want, this.phase * TAU, this.speed > 0.05 ? Math.min(1, this.speed / walkSpeed(g, L)) : 0, Math.sin(this.t));
    this.write();
  }

  collapse(dt) { this.fallT = Math.min(1, this.fallT + dt * Math.sqrt(this.g / L0(this.L)) * 0.62); }

  walk(dt, want) {
    const { rig, g, L, P, Q, rest } = this, v = this.speed, fr = froude(v, g, L), n = this.legs.length, biped = n === 2;
    const freq = v > 0.03 ? v / strideLength(v, g, L) : 0, beta = dutyFactor(v, g, L); this.phase = (this.phase + freq * dt) % 1;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), offs = footfalls(this.legs, fr);
    if (!this.placed) { for (const l of this.legs) { this.toWorld(l.home, l.foot); l.foot.y = this.H(l.foot.x, l.foot.z); l.swing = -1; } this.placed = true; }
    // feet
    let airborne = 0; for (const l of this.legs) if (l.swing >= 0) airborne++;
    this.legs.forEach((l, i) => {
      const home = this.toWorld(l.home, v1), stance = freq ? beta / freq : 0.6;
      const ph = (this.phase + offs[i]) % 1, inSwing = freq > 0 && ph > beta, err = Math.hypot(home.x - l.foot.x, home.z - l.foot.z);
      if (l.swing < 0 && !this.dead && ((inSwing && err > 0.05 * L) || (!freq && err > 0.16 * L && airborne < Math.max(1, n / 2 - 1)) || err > 1.1 * L)) {
        l.swing = 0; l.from.copy(l.foot); l.dur = freq ? clamp((1 - beta) / freq, 0.12, 1.6) : 0.42 * Math.sqrt(9.81 / g * L); airborne++;
      }
      if (l.swing >= 0) {
        l.swing += dt / l.dur; const left = Math.max(0, 1 - l.swing) * l.dur, ahead = v * (left + stance * 0.5), yaw2 = this.turn * (left + stance * 0.4), cy = Math.cos(yaw2), sy = Math.sin(yaw2);
        const hx = home.x - this.x, hz = home.z - this.z;
        l.to.set(this.x + hx * cy + hz * sy + s * ahead, 0, this.z + hz * cy - hx * sy + c * ahead); l.to.y = this.H(l.to.x, l.to.z);
        const u = clamp(l.swing, 0, 1), e = u * u * (3 - 2 * u), lift = Math.sin(Math.PI * Math.pow(u, 0.8));
        l.foot.lerpVectors(l.from, l.to, e); l.high = lift * L * (0.1 + 0.12 * Math.min(1, fr)); l.foot.y += l.high; l.toe = lift * (0.5 + 0.4 * Math.min(1, fr));
        if (l.swing >= 1) { l.swing = -1; l.foot.copy(l.to); l.high = 0; l.toe = 0; }
      }
    });
    // body: carried by the legs, tilted by the ground
    const half = 0.5 * Math.abs(rest[rig.spine.at(-1)].z - rest[rig.spine[0]].z) * this.size + 0.15 * L, wd = 0.3 * L;
    const hF = this.H(this.x + s * half, this.z + c * half), hB = this.H(this.x - s * half, this.z - c * half), hR = this.H(this.x + c * wd, this.z - s * wd), hL = this.H(this.x - c * wd, this.z + s * wd);
    const k = Math.min(1, dt * 6), slope = -Math.atan2(hF - hB, 2 * half) * (biped ? 0.25 : 0.9), rl = Math.atan2(hR - hL, 2 * wd) * (biped ? 0.15 : 0.6);
    this.slope += (slope - this.slope) * k; this.roll += (rl - this.roll) * k;
    const graze = want.head === 'graze' ? 1 : 0; this.crouch += ((want.head === 'sniff' ? 0.4 : graze) - this.crouch) * Math.min(1, dt * 1.6);
    const cyc = this.phase * TAU, bobA = L * Math.min(0.035, 0.03 * Math.sqrt(fr) + (v > 0.05 ? 0.008 : 0)), bob = Math.cos(2 * cyc) * bobA * (fr > 0.6 ? -1 : 1);
    const run = smooth(0.4, 1.5, fr), breath = Math.sin(this.t * (1.1 + 2.5 * run) / Math.sqrt(L));
    const gait = v > 0.05 ? Math.min(1, v / walkSpeed(g, L)) : 0, sprawl = this.legs[0]?.sprawl, f = this.fallT, down = f * f * (3 - 2 * f);
    const mean = this.legs.reduce((a, l) => a + (l.swing < 0 ? l.foot.y : this.H(l.foot.x, l.foot.z)), 0) / n - this.y;
    this.meanY = (this.meanY ?? mean) + (mean - (this.meanY ?? mean)) * k;
    const root = rig.spine[0], bow = this.grazeBow * this.crouch * (want.head === 'sniff' ? 0.3 : 1), y0 = (this.meanY + bob + breath * 0.003 * L - (0.02 + 0.05 * run + 0.24 * this.low * (1 - 0.6 * run)) * L) / this.size;
    const pitch = this.slope + bow + (biped ? 0.1 * run : 0) + 0.16 * this.strike + Math.sin(2 * cyc + 0.6) * 0.022 * gait, roll = this.roll + Math.sin(cyc) * 0.035 * gait - clamp(this.turn * v / g, -0.25, 0.25);
    const drop = down * (rig.hipH - 0.75 * rig.width), swayX = Math.sin(cyc) * (biped ? 0.05 : 0.018) * gait * rig.hipH;
    qB.setFromEuler(eul.set(pitch * (1 - down), 0, roll + this.deadSide * down * 1.38));
    // turning the trunk about its middle keeps the feet under it
    v1.set(0, rest[root].y, biped ? 0 : (rest[root].z + rest[rig.spine.at(-1)].z) / 2);
    P[root].copy(rest[root]).sub(v1).applyQuaternion(qB).add(v1); P[root].y += y0 - drop; P[root].x += swayX; Q[root].copy(qB);
    const yawBend = clamp(this.turn * 0.16, -0.22, 0.22) * (1 - down), wig = Math.sin(cyc) * (sprawl ? 0.13 : biped ? 0.06 : 0.035) * gait;
    this.child(rig.spine[1], 0, yawBend + wig, 0); this.child(rig.spine[2], rig.robed ? 0.02 * breath : 0, yawBend - wig * 1.4, 0);
    this.scale.set(this.breathe, [1 + 0.018 * breath, 1 + 0.014 * breath]);
    if (rig.spine[1] !== this.breathe) this.scale.set(rig.spine[1], [1 + 0.022 * breath, 1 + 0.016 * breath]);
    // tail: swings against the hips and trails behind turns
    if (rig.tail.length) {
      const idle = Math.sin(this.t * 0.7 + this.swayP) * 0.5 + 0.5 * Math.sin(this.t * 1.9 + this.swayP * 2), flick = 0.055 * idle;
      this.tailYaw.step((flick - wig * 1.5 - this.turn * 0.09) * (1 - down), Math.min(dt, 0.04));
      const m = 8 / rig.tail.length, lift = (0.1 * run + 0.02 * breath) * (1 - down), limp = down * 0.05;
      rig.tail.forEach((b, i) => this.child(b, (i ? 0.2 : 1) * (lift - pitch * 0.4 * (i ? 0 : 1)) + limp, -this.tailYaw.a[i] * m, 0));
    }
    // legs
    for (const l of this.legs) {
      const on = this.parent[l.hip]; P[l.hip].copy(rest[l.hip]).sub(rest[on]).applyQuaternion(Q[on]).add(P[on]);
      const foot = this.toLocal(l.foot, v2); foot.y += rest[l.ball].y;
      if (down > 0) {               // lying on its side: legs stretched out along the ground
        v3.copy(rest[l.ball]).sub(rest[l.hip]).multiplyScalar(0.88).applyQuaternion(Q[on]).add(P[l.hip]); v3.y = Math.max(v3.y, rest[l.ball].y); foot.lerp(v3, smooth(0, 0.6, f));
      }
      // the foot rolls over its ball: heel up as the body moves on, folded back in the swing
      const reach = (P[l.hip].z - foot.z) / rig.hipH - (rest[l.hip].z - rest[l.ball].z) / rig.hipH, tilt = clamp(reach * (reach > 0 ? 0.9 : 0.35), -0.25, 0.75) * (down ? 0 : 1) + l.toe * 0.9;
      v4.copy(l.mt); if (l.sprawl) v4.applyAxisAngle(AZ, 0); else v4.applyAxisAngle(AX, tilt);
      const ankle = v5.copy(foot).add(v4);
      const hip = P[l.hip]; pole.copy(l.pole).applyQuaternion(Q[on]);
      const max = (l.l1 + l.l2) * 0.985; if (ankle.distanceTo(hip) > max && !l.sprawl) {   // cannot reach: stand on tiptoe
        for (let i = 1; i <= 5 && ankle.distanceTo(hip) > max; i++) ankle.copy(v4.copy(l.mt).applyAxisAngle(AX, tilt + i * 0.16)).add(foot);
      }
      const knee = bend(hip, ankle, l.l1, l.l2, pole, v6);
      P[l.knee].copy(knee); P[l.ankle].copy(ankle);
      if (ankle.distanceTo(foot) > l.l3 * 1.001) foot.sub(ankle).setLength(l.l3).add(ankle);
      P[l.ball].copy(foot);
      this.aim(l.hip, l.dirs[0], hip, knee, Q[on]); this.aim(l.knee, l.dirs[1], knee, ankle, Q[on]); this.aim(l.ankle, l.dirs[2], ankle, foot, Q[on]);
      // toes: flat on the slope, drooping in the air
      q1.setFromEuler(eul.set(this.slope * 0.9 + l.toe * 0.9, 0, this.roll)); Q[l.ball].copy(q1); if (down) Q[l.ball].slerp(Q[l.ankle], down);
    }
    if (!rig.late) this.armsPose(dt, want, cyc, gait, breath);
  }

  // picked up: it hangs in someone's arm, kicks now and then, and looks about
  dangle(dt) {
    const { rig, P, Q, rest } = this, root = rig.spine[0], kick = Math.max(0, Math.sin(this.t * 0.9 + this.swayP) - 0.55) * 2;
    qB.setFromEuler(eul.set(-0.12 + 0.03 * Math.sin(this.t * 1.7), 0, 0.05 * Math.sin(this.t * 1.1))); P[root].copy(rest[root]); Q[root].copy(qB);
    this.child(rig.spine[1], 0.06, 0, 0); this.child(rig.spine[2], 0.04, 0.06 * Math.sin(this.t * 0.8), 0);
    const breath = 1 + 0.03 * Math.sin(this.t * 5); this.scale.set(this.breathe, [breath, breath]);
    this.tailYaw.step(0.2 * Math.sin(this.t * 2.3), Math.min(dt, 0.04)); rig.tail.forEach((b, i) => this.child(b, i ? 0.06 : 0.35, -this.tailYaw.a[i] * 0.6, 0));
    for (const l of this.legs) { const w = Math.sin(this.t * 9 + l.side * 1.6 + l.order) * 0.4 * kick; this.child(l.hip, 0.25 + w, 0, 0); this.child(l.knee, 0.15 - w * 0.6, 0, 0); this.child(l.ankle, 0.2, 0, 0); this.child(l.ball, 0.5 + 0.3 * w, 0, 0); }
    for (const a of rig.arms) { this.child(a.upper, 0.1 + 0.15 * kick * Math.sin(this.t * 8 + a.side), 0, 0); this.child(a.fore, 0, 0, 0); this.child(a.hand, 0.1, 0, 0); }
    this.placed = false;
  }

  // The serpent: the head goes ahead in curves, and every part of the body passes where the part before it has been.
  // Its front rises to look at someone, draws back, and shoots forward.
  slither(dt, want) {
    const { rig, P, Q } = this, { bones, seg, rad } = rig.snake, k = this.size, n = bones.length, len = n * seg * k, W = TAU / (3.4 * seg * k), A = 0.62 * seg * k;
    if (!this.trail) { this.way = 100; this.trail = []; for (let d = len + 2; d >= 0; d -= 0.25) this.trail.push([this.x - Math.sin(this.yaw) * d, this.z - Math.cos(this.yaw) * d, this.way - d]); }
    this.way += this.speed * dt; const T = this.trail, last = T.at(-1);
    if (this.way - last[2] > 0.2) { T.push([this.x, this.z, this.way]); while (T.length > 2 && this.way - T[1][2] > len + 1) T.shift(); }
    this.rear += ((this.dead ? 0 : want.head === 'up' || want.look ? 1 : 0.12) - this.rear) * Math.min(1, dt * 1.8);
    // where the body lies at distance d behind the front
    const at = (d, out) => {
      const w = this.way - d; let i = T.length - 1; while (i > 0 && T[i][2] > w) i--;
      const a = T[i], b = T[i + 1] ?? [this.x, this.z, this.way + 1e-4], f = clamp((w - a[2]) / Math.max(1e-4, b[2] - a[2]), 0, 1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), sx = l > 1e-3 ? dx / l : Math.sin(this.yaw), sz = l > 1e-3 ? dz / l : Math.cos(this.yaw);
      const off = Math.sin(w * W) * A * smooth(0.1, 3 * seg * k, d) * (1 - 0.5 * smooth(0.6 * len, len, d));
      out.set(a[0] + (b[0] - a[0]) * f + sz * off, 0, a[1] + (b[1] - a[1]) * f - sx * off); return out;
    };
    const R = this.rear * (1 - 0.12 * this.strike), up = 5, shoot = this.strike * 3.2 * seg, sway = 0.12 * R * Math.sin(this.t * 0.9), down = this.fallT, pts = [];
    for (let i = 0; i <= n; i++) {
      const u = clamp(1 - i / up, 0, 1), d = (i * seg + u * u * R * seg * 1.9 - u * shoot) * k, p = at(Math.max(0, d), new THREE.Vector3()); if (d < 0) { p.x -= Math.sin(this.yaw) * d; p.z -= Math.cos(this.yaw) * d; }
      p.y = this.H(p.x, p.z) + rad[Math.min(n - 1, i)] * 0.88 * k; const q = this.toLocal(p, new THREE.Vector3());
      q.y += R * seg * up * 0.66 * u * u * (3 - 2 * u) + 0.1 * seg * smooth(0, 1, u); q.x += sway * seg * 3 * u * u; pts.push(q);
    }
    const basis = (f, b) => {      // f: where the part points
      v2.crossVectors(UP, f); if (v2.lengthSq() < 0.04) v2.set(1, 0, 0); v2.normalize(); v3.crossVectors(f, v2); M4.makeBasis(v2, v3, f); Q[b].setFromRotationMatrix(M4); if (down) Q[b].multiply(q1.setFromAxisAngle(AZ, down * 2.9 * this.deadSide));
    };
    for (let i = 0; i < n; i++) { v1.copy(pts[i]).sub(pts[i + 1]).normalize(); basis(v1, bones[i]); P[bones[i]].copy(pts[i]); }
    // the head looks along the ground, or at whoever it is about to visit
    const h = rig.head; P[h].copy(pts[0]); this.breath = Math.sin(this.t * 1.3); let yaw = 0, pitch = 0.05;
    if (want.look && !this.dead) { this.toLocal(want.look, v1).sub(pts[0]); yaw = clamp(Math.atan2(v1.x, v1.z), -1.3, 1.3); pitch = clamp(-Math.atan2(v1.y, Math.hypot(v1.x, v1.z)), -0.7, 0.9) * (1 - this.strike) - 0.45 * this.strike; }
    this.neck.yaw += (yaw - this.neck.yaw) * Math.min(1, dt * 4); this.neck.pitch += (pitch - this.neck.pitch) * Math.min(1, dt * (4 + 10 * this.strike));
    v1.set(Math.sin(this.neck.yaw) * Math.cos(this.neck.pitch), -Math.sin(this.neck.pitch), Math.cos(this.neck.yaw) * Math.cos(this.neck.pitch)); basis(v1.clone(), h);
    this.scale.set(bones[7], [1 + 0.02 * this.breath, 1 + 0.02 * this.breath]);
    this.jawA += (1.05 * smooth(0.05, 0.5, this.strike) + 0.35 * (want.gape ?? 0) + 0.3 * down - this.jawA) * Math.min(1, dt * 14); this.child(rig.jaw, this.jawA, 0, 0);
    this.lookAbout(dt, want, 0, false, 0);
  }

  armsPose(dt, want, cyc, gait, breath) {
    const { rig } = this;
    if (!rig.arms.length) return;
    if (!rig.robed) {
      this.greet = (this.greet ?? 0) + ((want.greet ?? 0) - (this.greet ?? 0)) * Math.min(1, dt * 3); const wave = this.greet * (rig.folk ? 1 : 0), stab = rig.armed ? this.strike : 0, point = rig.armed ? clamp(this.low, 0, 1) : 0;
      for (const a of rig.arms) if (rig.folk) {
        const holds = a.side > 0, sw = Math.sin(cyc + (holds ? 0 : Math.PI)) * gait * (holds ? 0.08 : 0.28);
        if (holds) { this.child(a.upper, sw - 0.75 * stab - 0.15 * point, 0, 0.05); this.child(a.fore, 0.03 * breath + 0.55 * stab + 0.25 * point, 0, 0); this.child(a.hand, 0.08 + 0.2 * stab, 0, 0); }
        else { this.child(a.upper, sw - 1.1 * wave, 0, -0.75 * wave); this.child(a.fore, -0.9 * wave + 0.03 * breath, 0, (-0.25 + 0.4 * Math.sin(this.t * 7)) * wave); this.child(a.hand, -0.2 * wave, 0, 0.3 * wave * Math.sin(this.t * 7 - 0.6)); }
      }
      if (rig.folk) return;
      for (const a of rig.arms) { this.child(a.upper, -0.1 + 0.1 * Math.sin(cyc) * gait, 0, 0); this.child(a.fore, -0.15 + 0.06 * breath, 0, 0); this.child(a.hand, 0.2, 0, 0); } return; }
    this.greet = (this.greet ?? 0) + ((want.greet ?? 0) - (this.greet ?? 0)) * Math.min(1, dt * 1.8);
    const G = smooth(0, 1, this.greet), talk = Math.sin(this.t * 1.7) * 0.5 + Math.sin(this.t * 2.9) * 0.3;
    for (const a of rig.arms) {
      if (a.side > 0) { this.child(a.upper, -0.42 + 0.03 * Math.sin(cyc) * gait, 0, 0.13); this.child(a.fore, -1.05 + 0.02 * breath, 0.1, 0); this.child(a.hand, 0.25, 0, 0); }   // carries the lantern
      else { const sw = Math.sin(cyc + Math.PI) * 0.26 * gait; this.child(a.upper, -0.04 + sw * (1 - G) - 0.5 * G, 0.15 * G, -0.06 - 0.12 * G); this.child(a.fore, -0.2 - (1.15 + 0.08 * talk) * G, 0.25 * G, 0); this.child(a.hand, -0.12 + (0.32 + 0.12 * talk) * G, -1.0 * G, -0.35 * G); }
    }
  }

  // bone b follows its parent, turned by pitch, yaw, roll (radians, in the parent's frame)
  child(b, pitch, yaw, roll) {
    const p = this.parent[b]; this.P[b].copy(this.rest[b]).sub(this.rest[p]).applyQuaternion(this.Q[p]).add(this.P[p]);
    this.Q[b].copy(this.Q[p]).multiply(q1.setFromEuler(eul.set(pitch, yaw, roll)));
  }
  // bone b points from a to c; its twist is that of the body
  aim(b, dir, a, c, body) { v3.copy(c).sub(a).normalize().applyQuaternion(q2.copy(body).invert()); this.Q[b].copy(body).multiply(q1.setFromUnitVectors(dir, v3)); }

  face(dt, want) {
    const { rig, rest, P, Q } = this, down = this.fallT, n = rig.neck.length, person = !!rig.robed;
    const fr = froude(this.speed, this.g, this.L), mode = want.head;
    let yaw = 0, up = 0;
    if (want.look && !this.dead) {
      this.toLocal(want.look, v1); const h = P[rig.head]; yaw = clamp(Math.atan2(v1.x - h.x, v1.z - h.z), -1.75, 1.75); up = Math.atan2(v1.y - h.y, Math.hypot(v1.x - h.x, v1.z - h.z));
    } else if (mode !== 'graze' && !this.dead) yaw = 0.3 * Math.sin(this.t * 0.31 + this.swayP) * Math.max(0, Math.sin(this.t * 0.13 + this.swayP * 3)) + clamp(this.turn * 0.5, -0.5, 0.5);
    else if (mode === 'graze') yaw = 0.25 * Math.sin(this.t * 0.4 + this.swayP);
    const thrust = (rig.armed ? 0.2 : -0.12) * this.strike, target = thrust + (person ? -up * 0.25 : mode === 'graze' ? this.grazePitch : mode === 'sniff' ? this.grazePitch * 0.35 : mode === 'up' ? -0.22 : mode === 'low' ? 0.35 : mode === 'stalk' ? 0.3 : 0.1 + 0.25 * smooth(0.5, 1.5, fr));
    const k = Math.min(1, dt * (mode === 'up' ? 3.2 : 1.5));
    this.neck.pitch += (target * (1 - down) + down * 0.15 - this.neck.pitch) * k; this.neck.yaw += (yaw * (1 - down) - this.neck.yaw) * Math.min(1, dt * 3);
    const nod = Math.sin(2 * this.phase * TAU + 1) * 0.03 * Math.min(1, fr * 6);
    rig.neck.forEach((b, i) => this.child(b, this.neck.pitch / n + nod / n - (i === 0 ? (this.slope * 0.6) * (1 - down) : 0), this.neck.yaw * (person ? 0.3 : 0.68) / n, 0));
    // the head keeps its own angle to the horizon, whatever the neck does
    const last = rig.neck.at(-1), bite = mode === 'graze' ? Math.max(0, Math.sin(this.t * 2.6)) * 0.12 : 0;
    const wantHead = this.dead ? this.neck.pitch : mode === 'graze' ? 0.95 + bite : person ? -up * 0.7 + 0.03 : mode === 'sniff' ? 0.35 : clamp(-up * 0.6, -0.4, 0.5) + (mode === 'up' ? -0.02 : 0.12) - (rig.armed ? 0 : 0.42 * this.strike);      // (whoever bites throws the head back and shows what there is)
    v2.set(0, 0, 1).applyQuaternion(Q[last]); const have = -Math.asin(clamp(v2.y, -1, 1)), hy = this.neck.yaw * (person ? 0.7 : 0.32);
    this.headPitch += (clamp(wantHead - have, -1.7, 1.5) * (1 - down) - this.headPitch) * Math.min(1, dt * 7);
    this.child(rig.head, this.headPitch, hy, person ? 0.06 * Math.sin(this.t * 0.5 + this.swayP) : -hy * 0.15);
    // chewing sideways, panting, speaking
    const chew = want.chew ? Math.max(0, Math.sin(this.t * 5)) * 0.1 : 0, pant = smooth(0.8, 2, fr) * (0.12 + 0.06 * Math.sin(this.t * 9)), speak = want.speak ? Math.max(0, Math.sin(this.t * 11) * Math.sin(this.t * 3.1 + 1)) * 0.1 : 0;
    this.jawA += (chew + pant + bite * 1.5 + speak + 0.35 * (want.gape ?? 0) + 0.75 * this.strike + 0.16 * down * (person ? 0 : 1) - this.jawA) * Math.min(1, dt * 14);
    if (rig.jaw !== undefined) this.child(rig.jaw, this.jawA, 0, want.chew ? Math.sin(this.t * 2.5) * 0.05 : 0);
    this.lookAbout(dt, want, yaw, person, mode === 'graze' ? 0.18 : 0);
  }

  lookAbout(dt, want, yaw, person, sleepy) {
    const { rig, Q } = this, down = this.fallT;
    // eyes: quick jumps of the gaze, lids that blink
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 1.5 + 5 * this.R(); this.gaze = [(this.R() - 0.5) * 0.35, (this.R() - 0.5) * 0.16]; }
    this.blink = Math.max(0, this.blink - dt * 5); const shut = Math.max(this.dead ? down * 0.8 : 0, Math.sin(Math.PI * this.blink));
    const rest0 = person ? 0.34 : 1.0;
    for (const e of rig.eyes) {
      this.child(e.eye, 0, 0, 0); q1.setFromAxisAngle(UP, clamp(this.gaze[0] + (want.look && !this.dead ? clamp(yaw - this.neck.yaw, -0.4, 0.4) : 0), -0.4, 0.4)); Q[e.eye].multiply(q1).multiply(q1.setFromAxisAngle(e.axis, this.gaze[1]));
      const top = -(1.62 + rest0) * 0.98 + (1.62 + rest0 - 1.4) * Math.max(shut, sleepy) ;
      this.child(e.lid, 0, 0, 0); Q[e.lid].multiply(q1.setFromAxisAngle(e.axis, top)); this.child(e.lid2, 0, 0, 0); Q[e.lid2].multiply(q1.setFromAxisAngle(e.axis, (person ? 2.08 : 2.62) - (person ? 0.6 : 1.1) * shut));
    }
  }

  fly(dt, want) {
    const { rig, P, Q, rest } = this, s0 = this.species.genome.h, root = rig.spine[0], bank = clamp(-this.turn * this.speed / this.g * 2.2, -0.75, 0.75);
    this.roll += (bank - this.roll) * Math.min(1, dt * 1.5); this.effort = (this.effort ?? 0) + ((want.flap ?? 0) - (this.effort ?? 0)) * Math.min(1, dt * 0.9);
    const w = TAU * 0.42 * Math.sqrt(9.81 / this.g + 0.3) / Math.sqrt(s0), A = 0.08 + 0.5 * this.effort; this.fl = (this.fl ?? this.R() * 6) + dt * w * (0.5 + 0.8 * this.effort);
    const beat = Math.sin(this.fl), fall = this.fallT;
    qB.setFromEuler(eul.set(-0.04 - (want.climb ?? 0) * 0.3 + fall * 1.1, 0, this.roll + fall * 2.2 * this.deadSide)); P[root].copy(rest[root]).applyQuaternion(qB); P[root].y -= beat * A * 0.14 * s0; Q[root].copy(qB);
    this.child(rig.spine[1], 0, 0, 0); this.child(rig.spine[2], 0, clamp(this.turn * 0.15, -0.15, 0.15), 0);
    for (const wing of rig.wings) wing.chain.forEach((b, i) => {
      const lag = beat0(this.fl - i * 0.62), z = wing.side * ((i ? A * 0.62 : A * 0.8) * lag + (i === 0 ? 0.12 : -0.035) + fall * (i ? 0.25 : 0.5));
      this.child(b, 0.16 * A * Math.cos(this.fl - i * 0.62) * (i > 1 ? 1 : 0.3), 0, z);
    });
    this.tailYaw.step(-this.turn * 0.3 + 0.06 * Math.sin(this.t * 0.8), Math.min(dt, 0.04));
    rig.tail.forEach((b, i) => this.child(b, 0.04 * Math.sin(this.fl - 1 - i * 0.5) * (0.3 + A), -this.tailYaw.a[i] * 0.5, 0));
  }

  // skinning matrices in object space: T(pos) R S T(-rest)
  write() {
    const M = this.matrices;
    for (let b = 0; b < this.P.length; b++) {
      const { x, y, z, w } = this.Q[b], p = this.P[b], r = this.rest[b], o = 16 * b, sc = this.scale.get(b), sx = sc ? sc[0] : 1, sy = sc ? sc[1] : 1;
      const xx = 2 * x * x, yy = 2 * y * y, zz = 2 * z * z, xy = 2 * x * y, xz = 2 * x * z, yz = 2 * y * z, wx = 2 * w * x, wy = 2 * w * y, wz = 2 * w * z;
      const a = (1 - yy - zz) * sx, b1 = (xy + wz) * sx, c = (xz - wy) * sx, d = (xy - wz) * sy, e = (1 - xx - zz) * sy, f = (yz + wx) * sy, g = xz + wy, h = yz - wx, i = 1 - xx - yy;
      M[o] = a; M[o + 1] = b1; M[o + 2] = c; M[o + 3] = 0; M[o + 4] = d; M[o + 5] = e; M[o + 6] = f; M[o + 7] = 0; M[o + 8] = g; M[o + 9] = h; M[o + 10] = i; M[o + 11] = 0;
      M[o + 12] = p.x - (a * r.x + d * r.y + g * r.z); M[o + 13] = p.y - (b1 * r.x + e * r.y + h * r.z); M[o + 14] = p.z - (c * r.x + f * r.y + i * r.z); M[o + 15] = 1;
    }
  }
  // where a point of the resting body (on bone b) is now, in object space
  point(b, rest, out) { return out.fromArray(rest).sub(this.rest[b]).applyQuaternion(this.Q[b]).add(this.P[b]); }
}
const beat0 = (p) => Math.sin(p) + 0.18 * Math.sin(2 * p), L0 = (L) => Math.max(0.3, L);
