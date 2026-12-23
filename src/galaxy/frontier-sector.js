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
  for (let i=0; i<count; i++) {
    const r = Math.pow(rand(), 1.45), a = (i%core.arms)*2*Math.PI/core.arms + 5*r + rand()**3*1.6 + core.hue*5;
    const u = r*Math.cos(a), v = r*Math.sin(a), t = (rand()-.5)*(.12 + .25*(1-r)**8);
    positions.set([u*330-72, (u*.32 + v*.43 + t)*260+32, v*155-440], i*3);
    const b = .3 + rand()*.7;
    colors.set([b*(1-r*.82),b*(.74-r*.23),b*(.36+r*1.1)],i*3);
    if (i%5 === 0) {
      const cell = halo[(i/5)%27], j = i*3;
      for(let d=0;d<3;d++) positions[j+d] = (rand()-.5)*1100 + cell.centre[d]*120;
      colors.set([.65*b,.82*b,b],j);
    }
  }
  return { x, core, positions, colors };
}
