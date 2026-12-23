// Shared by the browser and the server; deliberately has no Node/browser dependency.
// Bump WORLD when body IDs, deterministic city placement or map coordinate semantics change.
export const LIVE_PROTOCOL = 1, LIVE_WORLD = 1;
export const liveQuery = url => url + (url.includes('?') ? '&' : '?') + 'v='+LIVE_PROTOCOL+'&world='+LIVE_WORLD;
export function acceptsLiveVersion(url) {
  try {
    const p = new URL(url, 'http://localhost').searchParams;
    return p.get('v') === String(LIVE_PROTOCOL) && p.get('world') === String(LIVE_WORLD);
  } catch { return false; }
}
