"""The Halcyon: one single surface, from the nose over the wings up into the arch that closes above it. Our own design."""
import math, random, numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from mathutils.bvhtree import BVHTree
from kit import *

# along the span (0: the middle of the hull, 1: the top of the arch): place of the leading edge, chord, thickness, how full the front is
SPAN = [ # t, x, z, y of the leading edge, chord, thickness / chord
    (0.00, 0.00, 2.35, 8.60, 13.6, 0.128), (0.05, 0.55, 2.34, 7.95, 12.6, 0.126), (0.11, 1.15, 2.30, 6.10, 10.4, 0.116), (0.18, 1.85, 2.24, 3.35, 7.7, 0.092), (0.26, 2.75, 2.18, 1.35, 5.75, 0.066), (0.37, 4.20, 2.16, -0.30, 4.1, 0.055),
    (0.49, 5.70, 2.36, -1.75, 3.05, 0.056), (0.59, 6.72, 2.98, -2.95, 2.45, 0.062), (0.67, 6.92, 3.90, -3.75, 2.15, 0.066), (0.76, 6.05, 4.78, -4.35, 1.95, 0.066), (0.87, 3.55, 5.42, -4.85, 1.85, 0.064), (1.00, 0.00, 5.66, -5.15, 1.9, 0.066)]

def pearl(name, sheets, base, dark, line):
    n = Nodes(name); tone, high, gloss = n.sheet(sheets + '/smooth.png'); n.place(); sk = n.N.new('ShaderNodeSeparateXYZ'); n.put(sk.inputs[0], n.node('ShaderNodeUVMap', props={'uv_map': 'skin'})); s, t = sk.outputs[0], sk.outputs[1]
    c = n.mix(1.0, base, n.node('ShaderNodeCombineColor', _0=n.add(0.44, n.mul(tone, 1.12)), _1=n.add(0.44, n.mul(tone, 1.12)), _2=n.add(0.46, n.mul(tone, 1.10))), 'MULTIPLY')
    # the colour runs out along the wings: pearl, water, night, violet
    w = n.math('SUBTRACT', t, n.mul(2, n.math('GREATER_THAN', t, 1.5))); w = n.add(w, n.mul(n.math('SUBTRACT', s, 0.4), 0.10))
    for lo, hi, col in ((0.26, 0.46, (0.20, 0.52, 0.62)), (0.42, 0.64, (0.035, 0.15, 0.40)), (0.66, 1.0, (0.20, 0.085, 0.42))): c = n.mix(n.step(w, lo, hi), c, n.mix(1.0, col, n.node('ShaderNodeCombineColor', _0=n.add(0.5, tone), _1=n.add(0.5, tone), _2=n.add(0.5, tone)), 'MULTIPLY'))
    back = n.step(s, 0.800, 0.802); rim = n.mul(n.step(s, 0.785, 0.787), n.step(s, 0.801, 0.799)); front = n.step(s, 0.030, 0.028)
    zone = n.math('MAXIMUM', back, front); c = n.mix(zone, c, dark); c = n.mix(rim, c, line)
    big = n.noise(0.8); hid = n.hidden(0.5); c = n.mix(n.mul(hid, 0.45), c, (0.05, 0.06, 0.08)); c = n.mix(n.step(high, 0.42, 0.25), c, (0.16, 0.18, 0.21))
    rough = n.add(n.add(0.13, n.mul(gloss, 0.30)), n.mul(big, 0.06)); rough = n.lerp(zone, rough, 0.33); rough = n.lerp(rim, rough, 0.2)
    return n.finish(c, rough, n.lerp(rim, n.lerp(zone, 0.22, 0.6), 1.0), n.add(high, n.mul(rim, 0.6)), 0.006, round=0.006, coat=0.6)

def build(sheets):
    reset(); R = random.Random(4)
    pearl('pearl', sheets, (0.70, 0.735, 0.78), (0.045, 0.055, 0.075), (0.78, 0.52, 0.22)); plain('graphite', (0.05, 0.058, 0.075), 0.32, 0.7, 0.1); plain('gold', (0.80, 0.53, 0.22), 0.22, 1.0, 0.1); plain('satin', (0.55, 0.58, 0.62), 0.3, 0.7, 0.1); plain('metal', (0.2, 0.21, 0.23), 0.35, 0.9, 0.2)
    glass('glass', (0.008, 0.016, 0.03)); lamp('glow', (0.25, 0.75, 1.0), 14); lamp('core', (0.75, 0.95, 1.0), 45); lamp('warm', (1.0, 0.80, 0.52), 9); lamp('red', (1, 0.04, 0.02), 12); lamp('green', (0.05, 1, 0.25), 12)
    A = np.array(SPAN); P = [PchipInterpolator(A[:, 0], A[:, k]) for k in range(1, 6)]; path = CubicSpline(A[:, 0], A[:, 1:3], bc_type=((1, (11.0, 0.0)), (1, (-29.0, 0.0))))
    N, M = 96, 44; T = np.concatenate([np.linspace(0, 0.3, 40, endpoint=False), np.linspace(0.3, 1, N - 40)]); u = np.linspace(0, 1, M + 1); S = 0.5 - 0.5 * np.cos(np.pi * u)
    def section(t):
        (x, z), (dx, dz) = path(t), path(t, 1); y, chord, thick = float(P[2](t)), float(P[3](t)), float(P[4](t)); l = math.hypot(dx, dz); nx, nz = -dz / l, dx / l; full = max(0.0, 1 - t / 0.2)
        def h(s): return thick / 0.2 * chord * (0.2969 * s ** (0.5 + 0.10 * full) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1036 * s ** 4)
        pts = [(s, h(s) * (1 + 0.16 * full)) for s in S] + [(s, -h(s) * (1 - 0.16 * full)) for s in S[::-1][1:-1]]
        return [(float(x + nx * v), y - s * chord, float(z + nz * v + 0.25 * full * math.sin(math.pi * min(1, s * 1.1)) * 0.6)) for s, v in pts], [s for s, _ in pts] + [0.0]
    rings, V, F, U, K = [], [], [], [], []; n = 2 * M
    for t in T: r, s = section(t); rings.append((r, s)); V += r
    arc = [np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.array(r + r[:1]), axis=0), axis=1))]) for r, _ in rings]; way = np.concatenate([[0], np.cumsum([np.linalg.norm(np.array(a[0][20]) - np.array(b[0][20])) for a, b in zip(rings, rings[1:])])])
    for j in range(len(T) - 1):
        for i in range(n):
            q = [(j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1)]; F.append([a * n + b % n for a, b in q]); top = i < M
            U.append([(V[a * n + b % n][1] + 20, (way[a] if j > 38 else abs(V[a * n + b % n][0])) + (0 if top else 13.0)) for a, b in q]); K.append([(rings[a][1][b], T[a] + (0 if top else 2)) for a, b in q])
    skin = part(V, F, U, 'pearl', smooth=60, name='skin', more={'skin': K})
    tree = BVHTree.FromPolygons([Vector(v) for v in V], F)
    def drape(x, y, up=1, off=0.0):
        hit = tree.ray_cast(Vector((x, y, 12 if up > 0 else -4)), Vector((0, 0, -up))) if abs(x) < 6 and up < 0 or y > -4.6 else tree.ray_cast(Vector((x, y, 4.4)), Vector((0, 0, -up)))
        return hit[0] + hit[1] * (off if hit[1].z * up > 0 else -off) if hit[0] else None
    def ribbon(line, wide, mat, up=1, off=0.004, deep=0.02, **kw):
        """a strip along (x, y) places on the skin"""
        Q = [Vector((*p, 0)) for p in line]; out = []
        for i, p in enumerate(Q):
            d = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized(); s = Vector((-d.y, d.x, 0)) * wide(i / (len(Q) - 1)) / 2 if callable(wide) else Vector((-d.y, d.x, 0)) * wide / 2
            a, b = drape(p.x + s.x, p.y + s.y, up, off), drape(p.x - s.x, p.y - s.y, up, off)
            if a is None or b is None: continue
            z = Vector((0, 0, -deep * up)); out.append([tuple(a), tuple(b), tuple(b + z), tuple(a + z)])
        if len(out) > 1: loft(out, mat, smooth=40, **kw)
    lead = lambda s, t0, t1, n=40: [((lambda r: (r[0], r[1]))(np.array(section(t)[0][0]) + np.array([0, -s * float(P[3](t)), 0]))) for t in np.linspace(t0, t1, n)]
    # -- light: along the back edge of the wings, and one line where nose and wing meet
    ribbon(lead(0.70, 0.17, 0.475), 0.075, 'glow'); ribbon(lead(0.70, 0.17, 0.475), 0.15, 'graphite', off=0.002); ribbon(lead(0.70, 0.17, 0.475), 0.06, 'glow', up=-1)
    ribbon(lead(0.10, 0.10, 0.40), lambda k: 0.03, 'gold')
    # -- the window in front: a long drop of dark glass, framed in gold
    def drop(k, w): return [(w * math.sin(a) * (0.72 + 0.28 * math.cos(a)), 4.35 + k * 2.05 * math.cos(a)) for a in np.linspace(0, math.pi, 34)]
    for w, k, off, m in ((0.585, 1.05, 0.010, 'gold'), (0.55, 1.0, 0.018, 'glass')):
        edge = [drape(max(0, x), y, 1, off) for x, y in drop(k, w)]; rows = []
        for f in np.linspace(1, 0, 9): rows.append([tuple(drape(max(0, x * f), y, 1, off + (0.24 * (1 - f * f) ** 1.4 * math.sqrt(x / w) if m == 'glass' else 0))) for x, y in drop(k, w)])
        loft(rows, m, closed=False, caps=(False, False), smooth=80); E = [tuple(p) for p in edge]; loft([E, [(x, y, z - 0.05) for x, y, z in E]], m, closed=False, caps=(False, False), smooth=80)
    # portholes: two rows of warm windows along the hull
    for x0, y0, y1, n, a in ((0.98, 3.6, -0.9, 21, 0.10), (1.30, 1.9, -0.6, 12, 0.075)):
        for i in range(n):
            if R.random() < 0.16: continue
            y = y0 + (y1 - y0) * i / n; x = x0 * (1 if y < 2.4 else 1 - 0.10 * (y - 2.4)); ribbon([(x, y), (x, y - 0.06), (x, y - 0.125)], a, 'warm' if R.random() < 0.82 else 'glass', off=0.004)
    # -- the back of the hull: a spine that rises towards the drive
    loft([[(0, y, z1), (w * .55, y, z1 - 0.012), (w, y, z1 - 0.10), (w * 1.25, y, z1 - 0.55), (0, y, z1 - 1.0)] for y, w, z1 in ((2.4, 0.10, 3.36), (1.4, 0.24, 3.46), (-0.5, 0.33, 3.44), (-2.6, 0.34, 3.18), (-4.4, 0.26, 2.86), (-5.3, 0.16, 2.72))], 'satin', closed=False, smooth=50)
    loft([[(0, y, z1), (w, y, z1), (w, y, z1 - 0.05), (0, y, z1 - 0.05)] for y, w, z1 in ((1.2, 0.05, 3.485), (-0.5, 0.075, 3.462), (-2.6, 0.075, 3.202), (-4.3, 0.05, 2.892))], 'glow', closed=False)
    # a pylon that carries the arch: thin as a blade, swept back
    loft([foil((0.0, -1.75, 2.5), 2.75, 0.085, 14, lean=math.pi / 2), foil((0, -3.3, 4.2), 1.75, 0.07, 14, lean=math.pi / 2), foil((0, -4.6, 5.45), 1.45, 0.07, 14, lean=math.pi / 2), foil((0, -4.95, 5.7), 1.3, 0.07, 14, lean=math.pi / 2)], 'graphite', twin=False, smooth=60)
    # -- the drives: two spindles that grow out of the wings
    D = (2.62, 0, 2.20); prof = lambda y: 0.50 * max(0, math.sin(math.pi * min(1, max(0, (2.6 - y) / 7.6)) ** 0.62)) ** 0.75
    lathe([(max(0.001, prof(y)), y) for y in np.linspace(2.6, -4.2, 44)], D, 'pearl', 56, caps=(False, False), smooth=60)
    for y in (1.3, 1.16): r = prof(y); lathe([(r + 0.002, y + 0.03), (r + 0.012, y + 0.02), (r + 0.012, y - 0.02), (r + 0.002, y - 0.03)], D, 'gold', 56, caps=(False, False))
    for a in (0.62, math.pi - 0.62, -0.62, math.pi + 0.62):      # slits that glow
        Y = np.linspace(0.75, -2.7, 26); w = lambda y: 0.085 * math.sin(math.pi * (0.75 - y) / 3.45) ** 0.6 + 0.001
        for k, m, off in ((1.0, 'glow', 0.006), (1.7, 'graphite', 0.002)): loft([[(D[0] + (prof(y) + o) * math.cos(a + e * k * w(y) / prof(y)), y, D[2] + (prof(y) + o) * math.sin(a + e * k * w(y) / prof(y))) for e, o in ((-1, off), (0, off * 1.6), (1, off), (1, -0.03), (-1, -0.03))] for y in Y], m, smooth=50)
    re = prof(-4.2); lathe([(re, -4.2), (re + 0.03, -4.24), (re + 0.01, -4.42), (re - 0.05, -4.42), (re - 0.08, -4.2)], D, 'gold', 56, caps=(False, False)); lathe([(re - 0.05, -4.3), (0.001, -4.24)], D, 'glow', 40, caps=(False, False)); lathe([(0.13, -4.29), (0.001, -4.40)], D, 'core', 32, caps=(False, False))
    for i in range(12): a = 2 * math.pi * i / 12; box((D[0] + (re - 0.10) * math.cos(a), -4.36, D[2] + (re - 0.10) * math.sin(a)), (0.10, 0.10, 0.012), 'graphite', turn=Matrix.Rotation(-a, 4, 'Y'))
    # the middle one: a wide slot in the stern
    lens = lambda w, h, y, z, n=22: [(max(0.0, w * math.sin(a)), y, z + h * math.cos(a)) for a in np.linspace(0, math.pi, n)]
    loft([lens(0.10, 0.10, -3.9, 2.36), lens(0.62, 0.30, -4.3, 2.36), lens(0.80, 0.33, -4.9, 2.37), lens(0.80, 0.27, -5.5, 2.38), lens(0.74, 0.22, -5.62, 2.38), lens(0.68, 0.18, -5.5, 2.38), lens(0.62, 0.15, -5.1, 2.38)], 'satin', closed=False, caps=(False, False), smooth=50); loft([lens(0.75, 0.232, -5.60, 2.38), lens(0.72, 0.205, -5.635, 2.38)], 'gold', closed=False, caps=(False, False), smooth=60)
    loft([lens(0.64, 0.16, -5.30, 2.38), lens(0.30, 0.07, -5.24, 2.38), lens(0.001, 0.001, -5.22, 2.38)], 'glow', closed=False, caps=(False, False), smooth=60); loft([lens(0.42, 0.045, -5.36, 2.38), lens(0.001, 0.001, -5.40, 2.38)], 'core', closed=False, caps=(False, False), smooth=60)
    for x in (0.16, 0.36, 0.54): box((x, -5.42, 2.38), (0.014, 0.16, 0.36 * math.sqrt(1 - (x / 0.7) ** 2)), 'graphite')
    # -- under the arch: a line of light all along it
    I = [];
    for t in np.linspace(0.60, 1.0, 60): r, _ = section(t); i = int(M * 0.52); p = Vector(r[n - i]); q = Vector(r[n - i - 1]); nn = (Vector(r[i]) - p).normalized(); w = (q - p).normalized() * 0.035; I.append([tuple(p + w - nn * .006), tuple(p - w - nn * .006), tuple(p - w + nn * .02), tuple(p + w + nn * .02)])
    loft(I, 'glow', smooth=60)
    lathe([(0.0, 0.10), (0.05, 0.05), (0.06, 0), (0.05, -0.12), (0, -0.2)], (6.98, -3.68, 3.6), 'red', 14)
    # -- below: a round eye that looks at the ground, and two long panels
    z = drape(0, 1.2, -1).z
    for r0, r1, m, d in ((0.62, 0.52, 'gold', 0.03), (0.52, 0.40, 'graphite', 0.02), (0.40, 0.0, 'glow', 0.012)): lathe([(r0, 0.05), (r0, -d), (max(r1, 0.001), -d)], (0, 1.2, z), m, 48, axis='z', caps=(False, False), twin=False)
    ribbon([(0.62, y) for y in np.linspace(3.6, -2.6, 30)], 0.05, 'glow', up=-1)
    # -- the gear: three blades
    k0 = len(parts)
    for x, y, top, tw in ((0.0, 4.6, 1.75, False), (2.62, -1.6, 1.95, True)):
        loft([[(x + sx * w, y + 0.25 * (1 - f) * 2 + sy * c, z) for sx, sy in ((-.5, 0), (-.3, .45), (0, .5), (.3, .45), (.5, 0), (.3, -.45), (0, -.5), (-.3, -.45))] for f, z, w, c in ((0, top, 0.24, 0.8), (0.5, (top + .1) / 2, 0.16, 0.5), (0.95, 0.12, 0.10, 0.34))], 'satin', smooth=50, twin=tw); lathe([(0.10, 0.16), (0.30, 0.06), (0.33, 0.02), (0.31, 0.0)], (x, y + 0.02, 0), 'graphite', 32, axis='z', twin=tw)
    for o in parts[k0:]: o.name = 'gear_' + o.name
