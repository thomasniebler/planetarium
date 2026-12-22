// Fifty situations, to read what the Lanternfolk would say before anyone else does. Costs about one cent.
// npm run try > remarks.md
import { homedir } from 'node:os';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { createRemarks, createPurse, EVENTS } from './remarks.js';

try { process.loadEnvFile(join(homedir(), '.planetarium-live.env')); } catch { /* then from the environment */ }
if (!process.env.ANTHROPIC_API_KEY) { console.error('No ANTHROPIC_API_KEY, neither in ~/.planetarium-live.env nor in the environment.'); process.exit(1); }
const pasts = [
  { stance: 'calm' }, { stance: 'calm', visits: 2, days: 1, deeds: { greeted: 1 } }, { stance: 'come', visits: 3, days: 12, deeds: { greeted: 3, tea: 2 }, beliefs: ['tea'] },
  { stance: 'away', visits: 2, days: 0, deeds: { shot: 1 } }, { stance: 'apart', visits: 4, days: 30, deeds: { shot: 4, tower: 2 }, beliefs: ['lasers'] }, { stance: 'calm', visits: 5, days: 7, deeds: { rover: 3, tea: 1 }, beliefs: ['rovers'] },
  { stance: 'apart', visits: 9, days: 60, deeds: { shot: 2, rover: 2, tower: 1 }, beliefs: ['rovers', 'lasers'] }, { stance: 'come', visits: 20, days: 2, deeds: { tea: 9, greeted: 12, gentle: 4 }, beliefs: ['tea'] },
];
const names = ['Othti of the Open Umbrella', 'Sulmi of the Patient Door', 'Kanai of the Ninth Stair'], all = pasts.flatMap((p) => Object.keys(EVENTS).map((event) => ({ ...p, event }))).concat([{ stance: 'calm', event: 'talk' }, { stance: 'calm', event: 'talk' }]);
const voice = createRemarks({ client: new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }), purse: createPurse({ limit: 0.1 }) });
console.log('| Happened | Stance | Before | Remark | ms |\n|---|---|---|---|---|');
for (const [i, m] of all.entries()) {
  const t = performance.now(), r = await voice.remark(i, { name: names[i % 3], ...m });
  console.log(`| ${m.event} | ${m.stance} | ${m.visits ?? 1} visits, ${JSON.stringify(m.deeds ?? {}).replace(/["{}]/g, '')} | ${r.text ?? `(nothing: ${r.why} ${r.error ?? ''})`} | ${Math.round(performance.now() - t)} |`);
}
console.error(`Spent about ${voice.usd.toFixed(4)} dollars.`);
