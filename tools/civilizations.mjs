import { readFileSync } from 'node:fs';
import { localSites, relayDemo } from '../src/galaxy/local-signals.js';
import { civilizations, observe } from '../src/galaxy/civilizations.js';

const dir = new URL('../public/sky/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('sky.json', dir)));
const bytes = readFileSync(new URL('stars.bin', dir));
const xyz = new Float32Array(bytes.buffer, bytes.byteOffset, 3 * meta.stars.n);
const sites = localSites(meta, xyz);
const seed = Number(process.argv[2] ?? 2026);
const history = civilizations(sites, { seed });
const earth = observe(history, 50);
console.log(JSON.stringify({ seed, sites, history, earth, ...relayDemo(sites) }, null, 2));
