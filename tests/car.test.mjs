// The rover's physics: real gravity, air and water on a body with four springs, without a graphics card
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCarPhysics, airDensity, topSpeed, steerTo } from '../src/surface/car-physics.js';
import { heightField, createTerrain } from '../src/surface/terrain.js';
import { createApi } from '../src/api.js';

const flat = () => 0, DT = 1 / 60;
function drive(world, control, seconds, each = () => {}) {
  const car = createCarPhysics({ g: 9.81, ground: flat, ...world }); car.place(0, 0, 0);
  for (let t = 0; t < seconds; t += DT) { car.update(DT, { throttle: 0, steer: 0, ...control(t) }); each(car.state, t); }
  return car;
}

test('at rest it stands level on four wheels and stays there, on Earth as on Phobos', () => {
  for (const g of [9.81, 1.62, 0.0057]) {
    const car = drive({ g }, () => ({}), 6), s = car.state;
    assert.equal(s.touching, 4, `g ${g}`);
    assert.ok(car.axes().up[1] > 0.999 && Math.hypot(...s.v) < 0.02 && Math.hypot(s.p[0], s.p[2]) < 0.1, `g ${g}`);
  }
});

test('the air sets the top speed: slow in the soup of Venus, fast in a vacuum', () => {
  const venus = airDensity({ pressureBar: 92, tempK: 737, kind: 'desert' });
  assert.ok(venus > 55 && venus < 75, `${venus} kg/m³`);   // measured: 65
  const go = () => ({ throttle: 1 });
  const v = drive({ g: 8.87, rho: venus }, go, 25).state.speed, moon = drive({ g: 1.62 }, go, 25).state.speed;
  assert.ok(v > 10 && v < 22 && v <= topSpeed(venus) * 1.05, `Venus ${v} m/s`);
  assert.ok(moon > 60, `Moon ${moon} m/s`);
});

test('a jump follows the real gravity: in free flight only that acts on it', () => {
  for (const g of [9.81, 3.71, 1.62]) {
    const ramp = (x, z) => (z < -60 && z > -80 ? (-60 - z) * 0.2 : z <= -80 ? -40 : 0);
    const free = []; let before = null;
    drive({ g, ground: ramp }, (t) => ({ throttle: t < 9 ? 1 : 0 }), 14, (s) => { if (s.touching === 0 && s.air?.t > 0.6) { if (before !== null) free.push((before - s.v[1]) / DT); before = s.v[1]; } else before = null; });
    assert.ok(free.length > 20, `g ${g}: it flew`);
    const mean = free.reduce((a, b) => a + b) / free.length;
    assert.ok(Math.abs(mean / g - 1) < 0.05, `g ${g}: fell with ${mean}`);
  }
});

test('S in the air dives: it is back on the ground sooner', () => {
  const ground = (x, z) => (z < -60 && z > -80 ? (-60 - z) * 0.35 : 0);
  const air = (dive) => { let n = 0, left = false; drive({ g: 1.62, ground }, () => ({ throttle: left && dive ? -1 : 1 }), 25, (s) => { if (s.touching === 0 && s.p[2] < -70) { left = true; n++; } else if (left && s.touching) left = false; }); return n * DT; };
  const long = air(false), short = air(true);
  assert.ok(short < long * 0.7, `${short} s instead of ${long} s`);
});

test('it floats, stops at a wall and is never flung into numbers without meaning', () => {
  const sea = drive({ ground: (x, z) => (z < -20 ? -8 : 0), water: -0.5 }, () => ({ throttle: 1 }), 12).state;
  assert.ok(sea.p[2] < -30 && sea.p[1] > -2 && sea.wet > 0, `afloat at ${sea.p[1]}`);
  let hit = null;
  const wall = drive({ solids: () => [{ x: 0, z: -40, hx: 10, hz: 3 }], onHit: (e) => { hit ??= e; } }, () => ({ throttle: 1 }), 7).state;
  assert.ok(wall.p[2] > -38 && hit.speed > 5);
  drive({ g: 0.0057, ground: (x, z) => Math.sin(z / 9) * 1.2 + Math.cos(x / 5) }, (t) => ({ throttle: 1, steer: Math.sin(t), boost: t % 4 < 1, handbrake: t % 5 < 0.5 }), 30, (s) => { assert.ok([...s.p, ...s.v, ...s.w, ...s.q].every(Number.isFinite)); });
});

test('the autopilot finds its way over hills', () => {
  const car = createCarPhysics({ g: 1.62, ground: (x, z) => 3 * Math.sin(x / 20) * Math.cos(z / 25) }), mem = {}; car.place(0, 0, 0);
  let t = 0; for (; t < 90; t += DT) { const c = steerTo(car.state, car.yaw(), 300, 200, 6, mem, DT); if (!c) break; car.update(DT, c); }
  assert.ok(t < 60 && Math.hypot(car.state.p[0] - 300, car.state.p[2] - 200) < 12, `${t} s, ${car.state.p}`);
});

test('the drawn ground follows a fast car and matches the height it drives on', () => {
  const spec = { kind: 'rock', seed: 5, g: 1.62, radiusKm: 1737, pressureBar: 0, tempK: 250, colors: { ground: [0.5, 0.5, 0.5], sky: [0, 0, 0], haze: [0, 0, 0] } };
  const hf = heightField(spec), ter = createTerrain(spec, hf, true);
  for (let x = 0; x <= 2000; x += 1.5) ter.follow(x, 0.3 * x, 50, 30);
  for (const [dx, dz] of [[0, 0], [4, -3], [-9, 6]]) assert.ok(Math.abs(ter.meshAt(2000 + dx, 600 + dz) - hf.H(2000 + dx, 600 + dz)) < 0.5);
  ter.dispose();
});

test('planetarium.drive passes the pedals on', () => {
  const got = []; const { api } = createApi({ drive: (how) => { got.push(how); return true; } });
  assert.equal(api.drive({ throttle: 1, seconds: 2 }), true); api.drive();
  assert.deepEqual(got, [{ throttle: 1, seconds: 2 }, {}]);
});

test('the ground may change on the way: from grass onto ice it takes far longer to stop', () => {
  const stop = (kind) => { const car = createCarPhysics({ g: 9.81, ground: flat, kind: 'terran' }); car.place(0, 0, 0); for (let t = 0; t < 5; t += DT) car.update(DT, { throttle: 1, steer: 0 }); car.setKind(kind); const from = Math.hypot(car.state.p[0], car.state.p[2]); for (let t = 0; t < 20 && car.state.speed > 0.3; t += DT) car.update(DT, { throttle: 0, steer: 0, brake: 1 }); return Math.hypot(car.state.p[0], car.state.p[2]) - from; };
  const grass = stop('terran'), ice = stop('ice'); assert.ok(grass > 5 && ice > 1.4 * grass, `${grass} m, ${ice} m`);
});

test('normal driving cannot enter a self-amplifying drift: release and countersteer at high speed', () => {
  const angle = (a,b) => Math.atan2(Math.sin(a-b),Math.cos(a-b));
  for (const [kind,g] of [['terran',9.81],['ice',9.81],['rock',1.62],['city',10.5]]) {
    const car = createCarPhysics({ g, kind, ground: flat }); car.place(0,0);
    let slip = 0, maxYawRate = 0;
    const run = (seconds,steer) => {
      for(let i=0;i<Math.round(seconds/DT);i++){
        car.update(DT,{throttle:1,steer});
        const a=car.axes(),s=car.state, f=s.v.reduce((q,v,k)=>q+v*a.fwd[k],0), side=s.v.reduce((q,v,k)=>q+v*a.right[k],0);
        if (Math.abs(f)>8 && s.touching>=2) slip=Math.max(slip,Math.abs(Math.atan2(side,Math.abs(f))));
        if(s.touching>=2)maxYawRate=Math.max(maxYawRate,Math.abs(s.w[1]));
      }
    };
    run(4,0); assert.ok(car.state.speed>20,kind);
    run(3,1); const turned = car.yaw();
    assert.ok(turned < -0.4 && turned > -1.6,`${kind}: yaw ${turned}`);
    run(1,0); assert.ok(Math.abs(angle(car.yaw(),turned))<0.08 && Math.abs(car.state.w[1])<0.12,`${kind}: kept spinning`);
    run(2,-1); assert.ok(angle(car.yaw(),turned)>0.15,`${kind}: did not countersteer`);
    assert.ok(slip<0.13,`${kind}: slip ${slip*180/Math.PI}°`);
    assert.ok(maxYawRate<1.5,`${kind}: spin ${maxYawRate}`);
  }
});

test('service brake and boost are mutually exclusive, with brake held in turns; air tricks remain', async () => {
  const { manualDrive } = await import('../src/surface/car-physics.js');
  const brake = manualDrive({ throttle:1,steer:.6,brake:true,boost:true });
  assert.deepEqual(brake,{throttle:1,steer:.6,brake:1,handbrake:false,boost:false});
  assert.deepEqual(manualDrive({throttle:1,steer:-1,brake:true,air:true}),{throttle:1,steer:-1,brake:0,handbrake:false,boost:false,pitch:1,roll:-1});
  const car=createCarPhysics({g:9.81,kind:'city',ground:flat}); car.place(0,0);
  for(let i=0;i<150;i++)car.update(DT,manualDrive({throttle:1}));
  const start=car.state.speed;
  for(let i=0;i<90;i++)car.update(DT,brake);
  assert.ok(car.state.speed<start*.65 && !car.state.boosting);
  assert.ok(Math.abs(car.state.w[1])<1.5);
});

test('a hard landing does not throw it up again', () => {
  for (const g of [9.81, 3.72, 1.62]) {
    const car = createCarPhysics({ g, ground: flat }); car.place(0, 0, 0); const rest = car.state.p[1]; car.place(0, 0, 0, 3); let down = false, again = 0, up = 0;
    for (let t = 0; t < 8; t += DT) { car.update(DT, { throttle: 0, steer: 0 }); const s = car.state; if (s.touching > 2) down = true; if (down && !s.touching) again += DT; if (down) up = Math.max(up, s.p[1] - rest); }
    assert.ok(down && again < 0.05 && up < 0.15, `g ${g}: ${again} s in the air again, ${up} m above its rest`);
  }
});

test('waves in the ground at speed: mostly on its wheels', () => {
  let air = 0, n = 0;
  drive({ g: 9.81, rho: 1.2, kind: 'terran', ground: (x, z) => 0.5 * Math.sin(z / 9) + 0.2 * Math.sin(z / 3.1 + x) }, () => ({ throttle: 0.7 }), 30, (s, t) => { if (t > 5) { n++; if (!s.touching) air++; } });
  assert.ok(air / n < 0.45, `${air / n} of the time in the air`);
});

// Wanted, although no tyre could do it: only gravity ends a climb, not the grip
test('it still races up walls that are far too steep for tyres', () => {
  const wall = (deg) => { const k = Math.tan(deg * Math.PI / 180); return (x, z) => (z >= 0 ? 0 : z > -25 ? z * z * k / 50 : 12.5 * k + (-z - 25) * k); };
  for (const [deg, least] of [[60, 800], [75, 150], [80, 90]]) {
    const car = createCarPhysics({ g: 9.81, rho: 1.2, kind: 'terran', ground: wall(deg) }); car.place(0, 300, 0); let top = 0;
    for (let t = 0; t < 30; t += DT) { car.update(DT, { throttle: 1, steer: 0 }); top = Math.max(top, car.state.p[1]); }
    assert.ok(top > least, `${deg}°: ${top} m`);
  }
});
