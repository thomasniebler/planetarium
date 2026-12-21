import { runFlyby, sampleFlybys } from '../src/solar/ensemble.js';

try {
  if (process.argv.length > 3) throw new Error('Expected one JSON options object');
  const options = JSON.parse(process.argv[2] ?? '{}');
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new Error('Expected a JSON object');
  console.log(JSON.stringify(sampleFlybys(options).map(runFlyby)));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
