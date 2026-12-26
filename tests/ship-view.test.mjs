import test from 'node:test';
import assert from 'node:assert/strict';
import { createShipView } from '../src/galaxy/ship-view.js';
import { chooseShip } from '../src/surface/gliders.js';

test('ship and pulse render in a separate camera pass, including when the model is hidden', t => {
  const nop = () => {};
  const ctx = { fillRect: nop, roundRect: nop, ellipse: nop, closePath: nop, quadraticCurveTo: nop, bezierCurveTo: nop, strokeRect: nop, beginPath: nop, moveTo: nop, lineTo: nop, stroke: nop, arc: nop, fill: nop,
    save: nop, translate: nop, rotate: nop, scale: nop, fillText: nop, restore: nop, createLinearGradient: () => ({ addColorStop: nop }) };
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  chooseShip('rocket');      // (the gliders would fetch their files)
  const view = createShipView(undefined, true);
  const frames = [];
  const renderer = { autoClear: true, clearDepth: nop, render(scene, camera) {
    frames.push({ scene, camera, beam: scene.children.find(c => c.geometry?.type === 'CylinderGeometry' && c.material?.transparent),
      ship: scene.children.find(c => c.isGroup) });
  } };
  view.render(renderer, 0.6, 0.016, false);
  assert.equal(frames.length, 0);
  view.render(renderer, 0.6, 0.016, true);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].ship.visible, true);
  assert.equal(renderer.autoClear, true);
  view.fire(true);
  view.render(renderer, 0.6, 0.016, false);
  assert.equal(frames.length, 2);
  assert.equal(frames[1].ship.visible, false);
  assert.equal(frames[1].beam.visible, true);
  assert.equal(frames[1].beam.material.color.getHex(), 0xffa7ff);
  view.render(renderer, 1.8, 1, false);
  assert.equal(frames.length, 2);
});
