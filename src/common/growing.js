// A list of numbers that grows. The walls and railings of a town are millions of numbers: as ordinary lists they take several
// times the memory for a moment, and a telephone closes the page then (docs/lessons-learned.md, LL-95).
export function growing(Type, size = 1024) {
  let a = new Type(size), n = 0;
  return {
    get length() { return n; },
    push(...v) { if (n + v.length > a.length) { const b = new Type(Math.max(n + v.length, a.length * 2)); b.set(a); a = b; } for (let i = 0; i < v.length; i++) a[n++] = v[i]; return n; },
    // the numbers, once: the list lets go of its own
    done() { const out = a.subarray(0, n).slice(); a = null; return out; },
  };
}
