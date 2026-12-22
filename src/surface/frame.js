// Where one is on a planet, in metres. A frame hangs on a point of the globe: x points east, y straight up, z south,
// all three constant directions. The ground falls away below y = 0 as the globe curves. Works for spheres, for the
// flattened giants and for potatoes like Phobos: the globe is any matrix that takes the unit sphere to its true shape.
//
// A place on the globe is named by its direction on the unit sphere the planet's map is painted on (`u`). That name is
// the same in every frame, which is what keeps the ground the same from wherever one looks at it. No three.js in here:
// it also runs in a worker and in the tests.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mul = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];                       // m: three rows
const transpose = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]);
function invert(m) {
  const c = [cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1])], d = dot(m[0], c[0]);
  return transpose(c.map((r) => r.map((x) => x / d)));
}

// globe: rows of the matrix from the unit sphere (map axes) to the planet's true shape in metres, in the axes of the
// scene around it. u: the place (map axes). east: a direction to take for x as far as it is level (default: any).
// at: what x and z are at that place (travel.js counts on from frame to frame)
export function createFrame(globe, u, east = null, at = [0, 0]) {
  const back = invert(globe), u0 = unit(u), O = mul(globe, u0), Y = unit(mul(transpose(back), u0));
  let e = east && east.map((v, i) => v - dot(east, Y) * Y[i]);
  if (!e || Math.hypot(...e) < 1e-6) e = cross(Math.abs(Y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], Y);
  const X = unit(e), Z = cross(X, Y);
  return frameFrom({ u0, O, X, Y, Z, bx: mul(back, X), by: mul(back, Y), bz: mul(back, Z), R: Math.cbrt(Math.abs(dot(globe[0], cross(globe[1], globe[2])))), x0: at[0], z0: at[1] });
}

// (from plain numbers: a frame that has been posted to a worker gets its functions back)
export function frameFrom(data) {
  const { u0, O, X, Y, Z, bx, by, bz, x0 = 0, z0 = 0 } = data;
  const bxx = dot(bx, bx), bzz = dot(bz, bz), byy = dot(by, by), bxz = dot(bx, bz), bxy = dot(bx, by), byz = dot(by, bz), b0 = dot(u0, by);
  const inv = invert([0, 1, 2].map((k) => [bx[k], by[k], bz[k]]));
  // height of the bare globe at (x, z): 0 at the frame's own place, negative around it. Past the horizon of the frame: its rim.
  function sag(x, z) {
    x -= x0; z -= z0;
    const c = x * x * bxx + z * z * bzz + 2 * x * z * bxz, b = b0 + x * bxy + z * byz;
    return -c / (b + Math.sqrt(Math.max(0, b * b - byy * c)));
  }
  return {
    ...data, data, sag,
    // the place under a point of the frame (its direction on the map's sphere; length 1 on the bare globe)
    place(x, y, z, out = [0, 0, 0]) { x -= x0; z -= z0; for (let k = 0; k < 3; k++) out[k] = u0[k] + x * bx[k] + y * by[k] + z * bz[k]; return out; },
    // and back: where in the frame a place is, on the bare globe. u: length 1
    at(u, out = [0, 0, 0]) { const a = u[0] - u0[0], b = u[1] - u0[1], c = u[2] - u0[2]; for (let k = 0; k < 3; k++) out[k] = inv[k][0] * a + inv[k][1] * b + inv[k][2] * c; out[0] += x0; out[2] += z0; return out; },
    // from metres round the planet's centre (scene axes) and back
    toFrame(v, out = [0, 0, 0]) { const a = v[0] - O[0], b = v[1] - O[1], c = v[2] - O[2]; out[0] = a * X[0] + b * X[1] + c * X[2] + x0; out[1] = a * Y[0] + b * Y[1] + c * Y[2]; out[2] = a * Z[0] + b * Z[1] + c * Z[2] + z0; return out; },
    fromFrame(p, out = [0, 0, 0]) { const a = p[0] - x0, b = p[1], c = p[2] - z0; for (let k = 0; k < 3; k++) out[k] = O[k] + a * X[k] + b * Y[k] + c * Z[k]; return out; },
    // turns only
    turnIn: (v) => [dot(v, X), dot(v, Y), dot(v, Z)],
  };
}

// height above the bare globe along the line to its centre, m. v: metres round the centre (scene axes); back: the
// inverse of the globe's matrix (rows)
export function heightAbove(back, v) {
  const u = mul(back, v), l = Math.hypot(u[0], u[1], u[2]) || 1e-12;
  return Math.hypot(v[0], v[1], v[2]) * (1 - 1 / l);
}
export { invert as invertRows };

// ---- the map's sphere as a cube: six faces, each with its own flat coordinates ---------------------------------------
export const FACES = [
  { c: [1, 0, 0], e: [0, 0, -1], n: [0, 1, 0] }, { c: [-1, 0, 0], e: [0, 0, 1], n: [0, 1, 0] },
  { c: [0, 1, 0], e: [1, 0, 0], n: [0, 0, -1] }, { c: [0, -1, 0], e: [1, 0, 0], n: [0, 0, 1] },
  { c: [0, 0, 1], e: [1, 0, 0], n: [0, 1, 0] }, { c: [0, 0, -1], e: [-1, 0, 0], n: [0, 1, 0] },
];
export function faceOf(u) {
  const x = Math.abs(u[0]), y = Math.abs(u[1]), z = Math.abs(u[2]);
  return x >= y && x >= z ? (u[0] > 0 ? 0 : 1) : y >= z ? (u[1] > 0 ? 2 : 3) : u[2] > 0 ? 4 : 5;
}
// coordinates on a face, as the tangent of the angle from its middle: -1..1 (a little more past its edge)
export function onFace(f, u, out = [0, 0]) {
  const F = FACES[f], d = dot(u, F.c);
  out[0] = dot(u, F.e) / d; out[1] = dot(u, F.n) / d; return out;
}
