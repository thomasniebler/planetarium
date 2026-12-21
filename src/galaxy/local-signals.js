import { PC_LY } from './skymath.js';
import { routeMessages } from './civilizations.js';

export function localSites(meta, xyz) {
  return meta.names.filter(([i]) => i < meta.stars.known)
  .map(([i, id]) => ({ id, xyz: Array.from(xyz.subarray(3 * i, 3 * i + 3), x => x * PC_LY) }))
  .filter(site => Math.hypot(...site.xyz) <= 12);
}

export function relayDemo(sites) {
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
  return { network, direct: routeMessages(network, false), relayed: routeMessages(network) };
}
