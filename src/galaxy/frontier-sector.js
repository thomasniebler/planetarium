// A fictional strip of 3D cells. Positions inside a cell are always local.
export function randomStream(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

export function sector(x, y = 0, z = 0) {
  if (![x, y, z].every(v => Number.isInteger(v) && Math.abs(v) <= 1000000)) throw new RangeError('Outside expedition');
  const id = 'fiction:frontier:v1:' + [x, y, z].join('/');
  let seed = 2166136261;
  for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  const rand = randomStream(seed);
  return { id, seed, name: ['Orison', 'Halcyon', 'Umbra', 'Serein', 'Vesper'][Math.floor(rand()*5)] + ' ' + x,
    centre: [rand() - .5, rand() - .5, rand() - .5], hue: rand(), arms: 2 + Math.floor(rand()*3),
    ending: Math.floor(rand()*3) };
}

// Always sample the same halo, independent of direction or detail level.
export function neighbourhood(x) {
  if (!Number.isInteger(x) || Math.abs(x) > 999999) throw new RangeError('Outside route');
  const cells = [];
  for (let i=-1; i<=1; i++) for (let j=-1; j<=1; j++) for (let k=-1; k<=1; k++)
    cells.push(sector(x+i, j, k));
  return cells;
}

export function field(x, low) {
  const halo = neighbourhood(x), core = halo[13], count = low ? 9000 : 28000;
  const positions = new Float32Array(count*3), colors = new Float32Array(count*3);
  const rand = randomStream(core.seed);
  // One stream per absolute cell. Emit complete rounds so every cell owns
  // the same number of stars, including at the LOW prefix boundary.
  const streams = halo.map(cell => randomStream(cell.seed ^ 0x51af29d3));
  const size = 368;
  for (let i=0; i<count; i++) {
    const r = Math.pow(rand(), 1.45), a = (i%core.arms)*2*Math.PI/core.arms + 5*r + rand()**3*1.6 + core.hue*5;
    const u = r*Math.cos(a), v = r*Math.sin(a), t = (rand()-.5)*(.12 + .25*(1-r)**8);
    positions.set([u*330-72, (u*.32 + v*.43 + t)*260+32, v*155-440], i*3);
    const b = .3 + rand()*.7;
    colors.set([b*(1-r*.82),b*(.74-r*.23),b*(.36+r*1.1)],i*3);
    if (i%5 === 0) {
      // Keep the spiral stream aligned with the original v1 field.
      rand(); rand(); rand();
      const slot = i/5;
      // The first 1800 slots hold 66 full rounds. Leave the remainder
      // as spiral points before starting the extra high-detail rounds.
      const start = slot < 1800 ? 0 : 1800;
      const available = start === 0 ? 1800 : count/5-start;
      const local = slot-start;
      if (local >= available-available%27) continue;
      const k = local%27, next = streams[k];
      const dx = Math.floor(k/9)-1, dy = Math.floor(k/3)%3-1, dz = k%3-1;
      positions.set([(dx+next()-.5)*size, (dy+next()-.5)*size, (dz+next()-.5)*size], i*3);
      const light = .3 + next()*.7;
      colors.set([.65*light,.82*light,light],i*3);
    }
  }
  return { x, core, positions, colors };
}
