import { replayScenario } from './scenario.js';
import { AU_KM } from '../bodies.js';

self.onmessage = ({ data: { input, stop } }) => {
  try {
    const changed = replayScenario(input, stop);
    const baseline = replayScenario({ ...input, commands: [] }, stop);
    const earth = changed.index.get('Earth');
    const reference = baseline.osculating(earth);
    const orbit = changed.osculating(earth);
    const distance = reference && orbit && baseline.alive[0] && changed.alive[0]
      ? Math.hypot(...orbit.r.map((x, i) => x * AU_KM - reference.r[i] * AU_KM)).toPrecision(7) + ' km'
      : 'Unavailable after a merger';
    self.postMessage({ summary: 'Day ' + stop + ' · Earth separation: ' + distance +
      '\nCollisions in modified system: ' + changed.events.length });
  } catch (e) { self.postMessage({ error: e.message }); }
};
