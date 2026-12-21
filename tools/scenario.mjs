import { readFileSync } from 'node:fs';
import { replayScenario, scenarioFromLink, scenarioLink, snapshot } from '../src/solar/scenario.js';

try {
  const [source, action, arg, ...extra] = process.argv.slice(2);
  if (!source || extra.length || (action && !['--link', '--day'].includes(action)) || (action && !arg)) {
    throw new Error('Usage: node tools/scenario.mjs <file.json|URL|-> [--day N | --link BASE_URL]');
  }
  const input = /^https?:\/\//i.test(source) ? scenarioFromLink(source) :
    JSON.parse(readFileSync(source === '-' ? 0 : source, 'utf8'));
  if (action === '--link') console.log(scenarioLink(input, arg));
  else console.log(JSON.stringify(snapshot(replayScenario(input, action === '--day' ? Number(arg) : undefined))));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
