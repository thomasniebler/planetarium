// Renderer set-up shared by the galaxy scenes (CPU-rendering detection like the solar system page).
import * as THREE from 'three';

export const query = new URLSearchParams(globalThis.location?.search ?? '');      // (none in the unit tests)

export const glName = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch { return ''; }
})();

export const LOW = query.has('quality')
  ? query.get('quality') === 'low'
  : /llvmpipe|swiftshader|softpipe|software|basic render/i.test(glName);

// Two levels of graphics for machines with a graphics chip. HIGH: a graphics card of its own. Otherwise standard: telephones,
// tablets and laptops without one, where the picture has to run smoothly first and still look good. (LOW, above, is for
// machines that work without any graphics chip.) Fixed for as long as the page is open: switching loads it anew.
// name: what the browser says about the card. Safari only ever says "Apple GPU", so a large Mac starts with standard.
export function strongCard(name, touch = false) {
  if (touch || /mobile|\bmax-q\b|adreno|mali|powervr|xclipse/i.test(name)) return false;
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(name)) return true;
  if (/radeon\s*(\(tm\)\s*)?(rx|pro|r9|vii)\b/i.test(name)) return !/vega \d+ graphics/i.test(name);
  if (/apple m\d+ (pro|max|ultra)/i.test(name)) return true;
  return /\barc\b.*\b[ab]\d{3}\b/i.test(name);           // (an Arc without a number is part of the processor)
}
export const TOUCH = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
const LEVEL_KEY = 'planetarium.graphics';
const chosen = (() => {
  const q = query.get('graphics'); if (q === 'high' || q === 'standard') return q;
  try { return localStorage.getItem(LEVEL_KEY); } catch { return null; }
})();
export const HIGH = !LOW && (chosen === 'high' || (chosen !== 'standard' && strongCard(glName, TOUCH)));
// Telephones and tablets: a browser there closes the whole page when it takes too much memory, so they leave out what costs
// most for what one sees of it (rooms behind windows, lamps in every shader, the widest belt of grass)
export const LEAN = TOUCH && !LOW && !HIGH;
export const LEVEL = LOW ? 'low' : HIGH ? 'high' : 'standard';
// to: 'high', 'standard', or null for whatever fits the card
export function chooseLevel(to) {
  const u = new URL(location.href); u.searchParams.delete('graphics');
  try { if (to) localStorage.setItem(LEVEL_KEY, to); else localStorage.removeItem(LEVEL_KEY); }
  catch { if (to) u.searchParams.set('graphics', to); }      // storage refused: for this address only
  if (u.href === location.href) location.reload(); else location.assign(u);
}

// logDepth: needed where planets a few thousand km across and orbits of billions of km share one depth buffer
export function createRenderer({ antialias = false, logDepth = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias, logarithmicDepthBuffer: logDepth, powerPreference: 'high-performance' });
    renderer.setPixelRatio(LOW ? 1 : Math.min(devicePixelRatio, HIGH || TOUCH ? 2 : 1.5));
    renderer.setSize(innerWidth, innerHeight);
  } catch (cause) {
    const error = new Error('Could not initialize WebGL 2', { cause });
    error.name = 'RendererInitializationError';
    throw error;
  }
  document.body.prepend(renderer.domElement);
  return renderer;
}

// Number of simulation workers: leave a core for the page itself.
export const WORKERS = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));

// Frames-per-second meter (exponential moving average).
export function fpsMeter() {
  let ms = 0;
  return {
    tick(raw) { if (raw > 0 && raw < 2000) ms = ms ? ms + (raw - ms) * 0.08 : raw; },
    get fps() { return ms ? 1000 / ms : 0; },
  };
}
