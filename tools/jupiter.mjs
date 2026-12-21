import { compareJupiter } from '../src/solar/experiment.js';

const [days = '30', factor = '1.01', ...extra] = process.argv.slice(2);
try {
  if (extra.length) throw new Error('Usage: node tools/jupiter.mjs [days] [mass-factor]');
  console.log(JSON.stringify(compareJupiter({ days: Number(days), factor: Number(factor) })));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
