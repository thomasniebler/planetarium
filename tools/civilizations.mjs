import { readFileSync } from 'node:fs';
import { PC_LY } from '../src/galaxy/skymath.js';
import { civilizations, observe, routeMessages } from '../src/galaxy/civilizations.js';

const dir = new URL('../public/sky/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('sky.json', dir)));
const bytes = readFileSync(new URL('stars.bin', dir));
const xyz = new Float32Array(bytes.buffer, bytes.byteOffset, 3 * meta.stars.n);
const sites = meta.names.filter(([i]) => i < meta.stars.known)
  .map(([i, id]) => ({ id, xyz: Array.from(xyz.subarray(3 * i, 3 * i + 3), x => x * PC_LY) }))
  .filter(site => Math.hypot(...site.xyz) <= 12);

const seed = Number(process.argv[2] ?? 2026);
const history = civilizations(sites, { seed });
const earth = observe(history, 50);
const network = {
  sites: [...sites, { id: 'Earth', xyz: [0, 0, 0] }],
  messages: [{ id: 'beacon', from: 'Proxima Centauri', to: 'Earth', at: 0 }],
  contacts: [
    { at: 0, node: 'Proxima Centauri', peers: ['Alpha Centauri'] },
    { at: 3, node: 'Alpha Centauri', peers: ['Earth'] },
    { at: 20, node: 'Proxima Centauri', peers: ['Earth'] },
  ],
  capacity: 1, until: 50,
};
console.log(JSON.stringify({
  seed, sites, history, earth, network,
  direct: routeMessages(network, false), relayed: routeMessages(network),
}, null, 2));
