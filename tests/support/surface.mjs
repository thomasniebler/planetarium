// The surface without a page and without a graphics card: enough of a document and of a renderer for createSurface to
// build a world in low quality and to go on in it. Nothing is drawn; pictures and workers are not covered by this.
const nop = () => {};
const drawing = (canvas) => new Proxy({ canvas }, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'getImageData') return (x, y, w, h) => pixels(w, h);
    if (k === 'createImageData') return pixels;
    if (k === 'measureText') return () => ({ width: 10 });
    return /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop: nop }) : nop;
  },
  set(t, k, v) { t[k] = v; return true; },
});
const pixels = (width, height) => ({ width, height, data: new Uint8ClampedArray(4 * width * height) });
function element() {
  const e = { style: {}, width: 300, height: 150, classList: { contains: () => false, add: nop, remove: nop, toggle: nop }, querySelector: () => null };
  for (const k of ['setAttribute', 'addEventListener', 'removeEventListener', 'append', 'remove']) e[k] = nop;
  e.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 });
  e.getContext = () => (e.context ??= drawing(e)); return e;
}
const renderer = () => ({
  domElement: element(), extensions: { has: () => false }, capabilities: { isWebGL2: true }, xr: { isPresenting: false },
  getSize: (v) => v.set(800, 600), getDrawingBufferSize: (v) => v.set(800, 600), getPixelRatio: () => 1,
});

// t: the test, after which the page is gone again. Returns the surface and what its panel has shown.
export async function surfaceForTest(t, more = {}) {      // more: further options of createSurface
  const put = { document: { createElement: element, createElementNS: element, body: element(), querySelector: () => null, addEventListener: nop, removeEventListener: nop, pointerLockElement: null },
    addEventListener: nop, removeEventListener: nop, innerWidth: 800, innerHeight: 600, devicePixelRatio: 1 }, before = {};
  for (const k in put) { before[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: put[k], configurable: true, writable: true }); }
  let seed = 7; const dice = Math.random; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;      // the same every time
  if (!globalThis.window) { put.window = 1; globalThis.window = globalThis; }
  t.after(() => { Math.random = dice; for (const k in put) { delete globalThis[k]; if (before[k]) Object.defineProperty(globalThis, k, before[k]); } });
  const { chooseShip } = await import('../../src/surface/gliders.js'); chooseShip('rocket');      // (it is built on the spot; the gliders would have to fetch their files)
  const { createSurface } = await import('../../src/surface/surface.js'), panels = [];
  return { surface: createSurface({ renderer: renderer(), hud: { say: nop, setPanel: (html) => panels.push(html) }, low: true, ...more }), panels };
}
