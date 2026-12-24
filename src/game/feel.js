// What makes a hit feel like one: a camera that shakes, and dies down again. Knocks add up to at most 1, and the picture
// moves with the square of it, so that small ones are felt and only big ones are seen. No randomness: the same knock looks the same.
export function createShake({ calm = () => false } = {}) {      // calm(): somebody has asked their device for less motion
  let trauma = 0, hum = 0, t = 0; const out = { x: 0, y: 0, roll: 0 };
  const wave = (a, b) => 0.6 * Math.sin(t * a) + 0.4 * Math.sin(t * b + a);
  return {
    knock(k) { trauma = Math.min(1, trauma + k); },
    // hum: 0..1, a steady tremble as long as it is given (an engine)
    update(dt, steady = 0) {
      t += dt; trauma = Math.max(0, trauma - 1.1 * dt); hum += (steady - hum) * Math.min(1, 10 * dt);
      const k = calm() ? 0 : trauma * trauma + 0.018 * hum;
      out.x = 0.045 * k * wave(37, 61); out.y = 0.045 * k * wave(43, 71); out.roll = 0.03 * k * wave(29, 53);      // rad
      return out;
    },
    get strength() { return trauma; }, stop() { trauma = hum = 0; },
  };
}
// A tap for the hand that holds the phone. iPhones do not offer this to web pages, there nothing happens
export function buzz(pattern) { try { globalThis.navigator?.vibrate?.(pattern); } catch { /* not allowed here */ } }
