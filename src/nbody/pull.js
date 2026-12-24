// Gravity of a tree (tree.js) on its own particles, group by group: neighbours share one list of what pulls on them
// (Barnes 1990), and the sum over the list is a few lines of WebAssembly that take four sources at a time (kernel.wat).
// Browsers without that get the same sum in JavaScript, several times slower.
const KERNEL = 'AGFzbQEAAAABDwJgBn9/f39/fQBgAXsBfQMDAgABBQMBAAEHEQIGbWVtb3J5AgAEcHVsbAAACqYDAokDAgJ/DXsgBf0TIQsgACABQQZ0aiEHAkADQCAERQ0BIAL9CQIAIQggAv0JAgQhCSAC/QkCCCEK/QwAAAAAAAAAAAAAAAAAAAAAIRH9DAAAAAAAAAAAAAAAAAAAAAAhEv0MAAAAAAAAAAAAAAAAAAAAACET/QwAAAAAAAAAAAAAAAAAAAAAIRQgACEGAkADQCAGIAdPDQEgBv0ABAAgCP3lASEMIAb9AAQQIAn95QEhDSAG/QAEICAK/eUBIQ79DAAAgD8AAIA/AACAPwAAgD8gCyAMIAz95gEgDSAN/eYBIA4gDv3mAf3kAf3kAf3kAf3nASEPIAb9AAQwIA/94wH95gEhECAUIBD95QEhFCAQIA/95gEhECARIBAgDP3mAf3kASERIBIgECAN/eYB/eQBIRIgEyAQIA795gH95AEhEyAGQcAAaiEGDAALCyADIBEQATgCACADIBIQATgCBCADIBMQATgCCCADIBQQATgCDCACQRBqIQIgA0EQaiEDIARBAWshBAwACwsLGQAgAP0fACAA/R8BkiAA/R8CIAD9HwOSkgs=';
export const GROUP = 48;     // particles that share a list

export async function createPull(max, { plain = false } = {}) {
  // bytes: targets and results of one group, then the list
  const AT = 0, OUT = GROUP * 16, SRC = 2 * GROUP * 16, cap = 2 * max + 64, bytes = SRC + 16 * cap;
  let memory = null, kernel = null;
  if (!plain) try {
    const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(KERNEL), (c) => c.charCodeAt(0)));
    memory = instance.exports.memory; memory.grow(Math.ceil(bytes / 65536)); kernel = instance.exports.pull;
  } catch { /* an old browser */ }
  const f = new Float32Array(kernel ? memory.buffer : new ArrayBuffer(bytes)), src = SRC / 4, res = OUT / 4;

  function list(A, B, n, x, y, z, R) {          // all that pulls on a ball of radius R; returns the number of blocks
    let c = 0;
    for (let j = 0; j < n;) {
      const q = 4 * j, dx = A[q] - x, dy = A[q + 1] - y, dz = A[q + 2] - z, open = B[q];
      if (open >= 0) { const far = Math.sqrt(open) + R; if (dx * dx + dy * dy + dz * dz <= far * far) { j++; continue; } }
      const o = src + ((c >> 2) << 4) + (c & 3); c++;
      f[o] = A[q]; f[o + 4] = A[q + 1]; f[o + 8] = A[q + 2]; f[o + 12] = A[q + 3];
      j = B[q + 1];
    }
    while (c & 3) { const o = src + ((c >> 2) << 4) + (c & 3); c++; f[o] = f[o + 4] = f[o + 8] = f[o + 12] = 0; }
    return c >> 2;
  }
  function sum(blocks, k, eps2) {
    if (kernel) { kernel(SRC, blocks, AT, OUT, k, eps2); return; }
    const end = src + 16 * blocks;
    for (let i = 0; i < k; i++) {
      const x = f[4 * i], y = f[4 * i + 1], z = f[4 * i + 2]; let ax = 0, ay = 0, az = 0, phi = 0;
      for (let b = src; b < end; b += 16) for (let o = b; o < b + 4; o++) {
        const dx = f[o] - x, dy = f[o + 4] - y, dz = f[o + 8] - z, i2 = 1 / (dx * dx + dy * dy + dz * dz + eps2), m = f[o + 12] * Math.sqrt(i2), g = m * i2;
        ax += g * dx; ay += g * dy; az += g * dz; phi -= m;
      }
      const o = res + 4 * i; f[o] = ax; f[o + 1] = ay; f[o + 2] = az; f[o + 3] = phi;
    }
  }
  // The particles among the nodes from..to (where a group begins, see shares), in the order of the walk. out[4k..]: the
  // acceleration without G, and the potential. Returns how many particles there were
  function pull({ A, B, n, eps2 }, from, to, out) {
    const own = 1 / Math.sqrt(eps2); let done = 0;
    for (let i = from; i < to;) {
      if (B[4 * i] >= 0 && B[4 * i + 3] > GROUP) { i++; continue; }
      const end = B[4 * i + 1]; let k = 0, x = 0, y = 0, z = 0;
      for (let j = i; j < end; j++) if (B[4 * j] < 0) { const o = 4 * k++; x += f[o] = A[4 * j]; y += f[o + 1] = A[4 * j + 1]; z += f[o + 2] = A[4 * j + 2]; f[o + 3] = A[4 * j + 3]; }
      x /= k; y /= k; z /= k;
      let R2 = 0; for (let j = 0; j < k; j++) R2 = Math.max(R2, (f[4 * j] - x) ** 2 + (f[4 * j + 1] - y) ** 2 + (f[4 * j + 2] - z) ** 2);
      sum(list(A, B, n, x, y, z, Math.sqrt(R2)), k, eps2);
      for (let j = 0; j < k; j++) { const o = res + 4 * j, d = 4 * done++; out[d] = f[o]; out[d + 1] = f[o + 1]; out[d + 2] = f[o + 2]; out[d + 3] = f[o + 3] + f[4 * j + 3] * own; }   // (not its own potential)
      i = end;
    }
    return done;
  }
  return { pull, fast: !!kernel };
}

// The nodes cut into `parts` pieces with about equal numbers of particles, between groups: [0, …, n], and how many
// particles lie before each cut
export function shares({ B, n }, parts) {
  const total = B[0] >= 0 ? B[3] : 1, cut = [0], before = [0]; let seen = 0;
  for (let i = 0; i < n;) {
    if (B[4 * i] >= 0 && B[4 * i + 3] > GROUP) { i++; continue; }
    if (cut.length < parts && seen >= cut.length * total / parts) { cut.push(i); before.push(seen); }
    seen += B[4 * i] >= 0 ? B[4 * i + 3] : 1; i = B[4 * i + 1];
  }
  while (cut.length <= parts) { cut.push(n); before.push(total); }
  return { cut, before };
}
