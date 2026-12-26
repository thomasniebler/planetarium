// pow(x, 2.0) is not defined in GLSL for a negative x. Software and most desktop chips give the square, others "not a number",
// which then spreads over the picture (LL-71). What may be negative is squared by multiplying, or goes through abs() or max().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const files = readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js'));
function powers(text) {      // the first argument of every shader pow(…, 2.0)
  const found = [];
  for (const m of text.matchAll(/(?<![.\w])pow\(/g)) {
    let depth = 0, i = m.index + 4, from = i; for (; i < text.length; i++) { const c = text[i]; if (c === '(') depth++; else if (c === ')') depth--; else if (c === ',' && !depth) break; if (depth < 0) break; }
    if (/^,\s*2\.0?\s*\)/.test(text.slice(i, i + 9))) found.push(text.slice(from, i).trim());
  }
  return found;
}
// a difference at the top level of the expression, or a dot product or sine: may fall below zero
function maybeNegative(x) {
  let depth = 0, top = ''; for (const c of x) { if (c === '(') depth++; if (!depth) top += c; if (c === ')') depth--; }
  if (/^1\.0? - /.test(top)) return false;      // (1 - something from 0 to 1: the usual rim, and points that end there)
  if (/^\(/.test(x) && /^\s*[/*]/.test(top)) return maybeNegative(x.slice(1, x.indexOf(')')));
  return / - |^-/.test(top) || /^(dot|sin|cos)\b/.test(top);
}

test('no shader squares with pow() what may be negative', () => {
  assert.ok(maybeNegative('(r - 0.86) / 0.10') && maybeNegative('dot(n, v) * 3.2') && maybeNegative('fract(l) - 0.5') && !maybeNegative('abs(a - b)') && !maybeNegative('max(c - 0.1, 0.0) * 1.2'));
  const bad = files.flatMap((f) => powers(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).filter(maybeNegative).map((x) => `${f}: pow(${x}, …)`));
  assert.deepEqual(bad, []);
});
