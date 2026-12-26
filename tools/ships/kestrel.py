"""The Kestrel: an old, much repaired blockade of a ship. A gull with two engines too big for it. Our own design."""
import math, random, sys; from kit import *
SHEET = None

def hull(name, base, accent=None, sheets='', chips=1.0):
    n = Nodes(name); tone, high, dirt = n.sheet(sheets + '/rugged.png'); at = n.place()
    c = n.mix(1.0, base, n.node('ShaderNodeCombineColor', _0=n.add(0.5, tone), _1=n.add(0.5, tone), _2=n.add(0.49, tone)), 'MULTIPLY')
    if accent is not None: c = n.mix(n.math('GREATER_THAN', tone, 0.60), c, accent)
    big, fine = n.noise(1.3), n.noise(14, detail=8, rough=0.7); edge = n.step(n.edges(0.03), 0.01, 0.22); hid = n.hidden(0.6)
    seam = n.step(high, 0.35, 0.2); chip = n.step(n.add(n.add(n.mul(edge, 0.55), n.mul(dirt, 0.16)), n.mul(fine, 0.62)), 0.70 - 0.05 * chips, 0.735 - 0.05 * chips)
    streak = n.step(n.mul(n.noise(5, (1, 0.12, 1), add=7), n.add(0.55, n.mul(big, 0.9))), 0.50, 0.78)
    c = n.mix(n.mul(streak, 0.5), c, (0.12, 0.085, 0.055)); c = n.mix(n.mul(dirt, 0.42), c, (0.09, 0.07, 0.05)); c = n.mix(n.mul(chip, 0.92), c, (0.33, 0.31, 0.29)); c = n.mix(n.mul(hid, 0.7), c, (0.03, 0.024, 0.018)); c = n.mix(seam, c, (0.02, 0.018, 0.016))
    rough = n.lerp(chip, n.add(0.42, n.add(n.mul(dirt, 0.25), n.mul(big, 0.12))), 0.36)
    return n.finish(c, rough, n.mul(chip, 0.9), n.add(high, n.add(n.mul(chip, -0.10), n.mul(fine, 0.035))), 0.022)

def build(sheets):
    reset(); R = random.Random(12)
    hull('bone', (0.62, 0.59, 0.52), (0.50, 0.47, 0.41), sheets); hull('teal', (0.045, 0.17, 0.19), (0.07, 0.24, 0.25), sheets, 1.5); hull('rust', (0.56, 0.17, 0.035), None, sheets, 1.6); hull('grey', (0.20, 0.205, 0.21), None, sheets)
    plain('metal', (0.17, 0.165, 0.16), 0.45, 0.85); plain('dark', (0.035, 0.036, 0.04), 0.6, 0.4, 0.2); plain('raw', (0.42, 0.36, 0.29), 0.35, 0.95, 0.5); plain('burnt', (0.16, 0.115, 0.09), 0.42, 0.95, 0.5); glass('glass')
    lamp('glow', (1.0, 0.42, 0.12), 25); lamp('core', (1.0, 0.75, 0.45), 60); lamp('red', (1, 0.05, 0.02), 12); lamp('white', (1, 0.9, 0.7), 12)
    # -- fuselage: a faceted wedge, half of it (the middle is x = 0)
    S = [  # y, half width, shoulder height, belly height, top, bottom, width on top, width below
        (8.1, 0.16, 1.86, 1.66, 1.93, 1.60, 0.07, 0.07), (7.7, 0.38, 1.92, 1.58, 2.06, 1.47, 0.18, 0.18), (6.2, 0.70, 2.04, 1.46, 2.38, 1.28, 0.36, 0.34), (4.2, 0.98, 2.16, 1.38, 2.72, 1.12, 0.52, 0.5),
        (2.2, 1.16, 2.26, 1.34, 3.02, 1.03, 0.62, 0.62), (0.6, 1.30, 2.32, 1.34, 3.08, 1.00, 0.70, 0.7), (-1.6, 1.34, 2.34, 1.36, 3.06, 1.02, 0.76, 0.74), (-3.8, 1.24, 2.36, 1.44, 2.98, 1.12, 0.72, 0.7), (-5.2, 1.02, 2.34, 1.58, 2.80, 1.30, 0.6, 0.6)]
    ring = lambda s, g=0.0: [(0, s[0], s[4] + g), (s[6] + g * .4, s[0], s[4] + g), (s[1] + g, s[0], s[2] + g * .3), (s[1] + g, s[0], s[3] - g * .3), (s[7] + g * .4, s[0], s[5] - g), (0, s[0], s[5] - g)]
    at = lambda y: next([a + (b - a) * (y - p[0]) / (q[0] - p[0]) for a, b in zip(p, q)] for p, q in zip(S, S[1:]) if q[0] <= y <= p[0])
    loft([ring(s) for s in S], 'bone', closed=False, caps=(True, True), smooth=12)
    # raised armour over it, in pieces with gaps between them
    def armour(y0, y1, i, j, mat, g=0.055, n=3, cut=0.0):
        P = []
        for k in range(n + 1):
            s = at(y0 + (y1 - y0) * k / n); a, b = ring(s, g), ring(s, -0.05); P.append(b[i:i + 1] + a[i:j + 1] + b[j:j + 1])
        loft(P, mat, closed=True, smooth=12, shift=(R.uniform(0, 8), R.uniform(0, 8)))
    armour(6.05, 4.95, 1, 2, 'teal'); armour(4.85, 2.1, 2, 3, 'bone', 0.07); armour(1.95, -0.5, 2, 3, 'grey', 0.05); armour(7.4, 6.15, 2, 3, 'grey', 0.03); armour(-0.62, -3.6, 2, 3, 'bone', 0.07); armour(1.7, 0.75, 1, 2, 'rust', 0.045); armour(0.65, -1.5, 1, 2, 'bone', 0.06); armour(-1.62, -2.5, 1, 2, 'bone', 0.05); armour(-2.6, -3.55, 1, 2, 'teal', 0.06); armour(-3.65, -4.15, 1, 2, 'bone', 0.045); armour(-4.25, -5.05, 1, 2, 'rust', 0.05); armour(-3.7, -5.05, 2, 3, 'teal', 0.05); armour(4.8, 1.0, 3, 4, 'grey', 0.05); armour(0.9, -4.6, 3, 4, 'bone', 0.05)
    # chin: sensor bay under the nose
    loft([[(0, y, z0), (w, y, z0), (w * .8, y, z1), (0, y, z1)] for y, w, z0, z1 in ((7.2, 0.2, 1.52, 1.40), (6.9, 0.34, 1.5, 1.22), (5.6, 0.42, 1.36, 1.02), (5.1, 0.36, 1.3, 1.10))], 'metal', closed=False); lathe([(0.10, 0), (0.12, 0.05), (0.12, 0.3), (0.0, 0.36)], (0.17, 7.0, 1.36), 'raw', 20)
    # -- cockpit: flat panes in heavy frames
    C = [(5.35, 0.30, 2.50, 0.18, 2.56), (4.35, 0.50, 2.70, 0.34, 3.18), (3.1, 0.58, 2.88, 0.40, 3.42), (2.05, 0.60, 3.0, 0.40, 3.30)]        # y, foot (x, z), roof (x, z)
    loft([[(0, y, rz), (rx, y, rz), (fx, y, fz), (fx + 0.02, y, fz - 0.35), (0, y, fz - 0.35)] for y, fx, fz, rx, rz in C], 'glass', closed=False, smooth=5)
    for a, b in zip(C, C[1:]): tube([(a[3], a[0], a[4]), (b[3], b[0], b[4])], 0.034, 'dark', 6); tube([(a[1], a[0], a[2]), (b[1], b[0], b[2])], 0.045, 'grey', 6)
    for i, (y, fx, fz, rx, rz) in enumerate(C): tube([(0, y, rz), (rx, y, rz), (fx, y, fz)], 0.036 if i else 0.05, 'grey', 6)
    tube([(0, 5.35, 2.56), (0, 4.35, 3.18), (0, 3.1, 3.42)], 0.026, 'dark', 6)
    loft([[(0, y, zt), (w * .6, y, zt), (w, y, zt - 0.28), (w * 1.05, y, 2.9), (0, y, 2.9)] for y, w, zt in ((2.12, 0.66, 3.44), (1.7, 0.72, 3.62), (0.5, 0.70, 3.56), (-0.9, 0.56, 3.34))], 'bone', closed=False, smooth=15)     # the hump behind
    loft([[(0, y, 3.66), (w, y, 3.66), (w, y, 3.5), (0, y, 3.5)] for y, w in ((1.72, 0.3), (0.62, 0.26))], 'rust', closed=False)
    # -- the back: machinery nobody has covered up again
    M = Matrix.Translation((0.42, -2.75, 3.03)); greeble(R, M, 0.62, 3.1, 34, 0.30, pipes=5); lathe([(0.17, -1.2), (0.2, -1.15), (0.2, 0.9), (0.16, 1.0), (0.05, 1.03)], (0.34, -2.6, 3.24), 'raw', 24); lathe([(0.215, 0), (0.215, 0.09)], (0.34, -3.0, 3.24), 'dark', 24); lathe([(0.215, 0), (0.215, 0.09)], (0.34, -2.2, 3.24), 'dark', 24)
    tube([(0.12, -0.9, 3.25), (0.12, -2, 3.35), (0.6, -2.6, 3.4), (1.2, -2.9, 3.3), (1.6, -3.0, 3.1)], 0.06, 'dark'); tube([(0.3, -0.9, 3.2), (0.7, -1.4, 3.3), (1.2, -1.6, 3.25), (1.7, -1.7, 3.1)], 0.045, 'raw')
    # belly: hatch and pipes
    greeble(R, Matrix.Translation((0.35, 0.2, 1.02)) @ Matrix.Rotation(math.pi, 4, 'Y'), 0.5, 2.6, 16, 0.13, pipes=3)
    # rear of the fuselage
    greeble(R, Matrix.Translation((0.45, -5.2, 2.05)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), 0.8, 0.8, 18, 0.24, pipes=2); lathe([(0.16, 0), (0.19, -0.35), (0.17, -0.36), (0.12, -0.1)], (0.36, -5.2, 1.75), 'burnt', 24); lathe([(0.12, -0.12), (0.0, -0.121)], (0.36, -5.2, 1.75), 'glow', 20)
    # -- the engines
    E = (2.32, 0, 2.28); T = lambda p, m, n=56, **k: lathe(p, E, m, n, **k)
    T([(0.72, 1.55), (0.90, 1.86), (0.99, 1.88), (1.05, 1.80), (1.07, 1.55), (1.07, 1.12)], 'rust', caps=(False, False)); T([(0.72, 1.6), (0.66, 1.0), (0.64, 0.5)], 'dark', caps=(False, True))
    lathe([(0.30, 0), (0.27, 0.35), (0.12, 0.72), (0.0, 0.8)], (E[0], 0.7, E[2]), 'raw', 32)
    for i in range(18):         # blades in the intake
        a = 2 * math.pi * i / 18; M = Matrix.Translation((E[0], 1.1, E[2])) @ Matrix.Rotation(a, 4, 'Y'); loft([[tuple(M @ Vector(p)) for p in ((x, -w * math.cos(t), w * math.sin(t)), (x, 0, 0.012), (x, w * math.cos(t), -w * math.sin(t)), (x, 0, -0.012))] for x, w, t in ((0.24, 0.10, 0.5), (0.45, 0.13, 0.8), (0.69, 0.15, 1.05))], 'metal', smooth=60)
    T([(0.98, 1.12), (0.98, -0.1)], 'metal', caps=(False, False))
    for i in range(10):         # the front cowl in pieces, one of them never found again
        if i == 1: greeble(R, Matrix.Translation(E) @ Matrix.Rotation(-(i + .5) * math.pi / 5, 4, 'Y') @ Matrix.Translation((0.98, 0.5, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), 0.5, 1.0, 26, 0.09, pipes=4); continue
        A = [2 * math.pi * (i + 0.03 + 0.94 * k / 6) / 10 for k in range(7)]; f = lambda r, y: [(E[0] + r * math.cos(a), y, E[2] + r * math.sin(a)) for a in A]
        loft([f(0.97, 1.07) + f(1.085, 1.07)[::-1], f(0.97, -0.02) + f(1.12, -0.02)[::-1]], 'teal' if i in (3, 4) else 'bone', smooth=20, shift=(R.uniform(0, 8), R.uniform(0, 8)))
    T([(0.92, 0.0), (0.92, -1.35)], 'dark', caps=(False, False))
    for i in range(7): T([(0.92, -0.12 - i * .17), (1.02, -0.13 - i * .17), (1.02, -0.21 - i * .17), (0.92, -0.22 - i * .17)], 'metal' if i % 3 else 'raw', caps=(False, False))
    for a in (0.5, 0.75, 1.9, 2.15, 2.4, 4.0, 5.3, 5.5): c, s = math.cos(a), math.sin(a); tube([(E[0] + c * r, y, E[2] + s * r) for r, y in ((0.95, 0.12), (1.08, 0.02), (1.09, -1.35), (0.95, -1.5))], R.uniform(0.022, 0.045), R.choice(['raw', 'dark', 'burnt']), 8)
    T([(0.94, -1.32), (1.10, -1.36), (1.13, -1.6), (1.13, -2.75), (1.10, -2.9), (0.95, -2.92)], 'bone', caps=(False, False), smooth=20)
    for i in range(6): a = 2 * math.pi * (i + 0.5) / 6; box((E[0] + 1.14 * math.cos(a), -2.1, E[2] + 1.14 * math.sin(a)), (0.10, 1.05, 0.34), 'grey' if i % 2 else 'rust', turn=Matrix.Rotation(-a, 4, 'Y'), taper=0.85)
    T([(0.95, -2.9), (1.02, -2.95), (1.03, -3.25), (0.96, -3.3)], 'metal', caps=(False, False))
    for i in range(16):         # petals of the nozzle
        A = [2 * math.pi * (i + 0.05 + 0.9 * k / 4) / 16 for k in range(5)]; f = lambda r, y: [(E[0] + r * math.cos(a), y, E[2] + r * math.sin(a)) for a in A]
        loft([f(0.90, -3.2) + f(1.0, -3.2)[::-1], f(0.84, -3.8) + f(0.97, -3.75)[::-1], f(0.70, -4.55) + f(0.76, -4.5)[::-1]], 'burnt', smooth=25)
    T([(0.88, -3.2), (0.82, -3.8), (0.66, -4.4)], 'dark', caps=(False, False)); T([(0.86, -3.25), (0.5, -3.3)], 'burnt', caps=(False, False)); T([(0.80, -3.32), (0.44, -3.33)], 'glow', caps=(False, False)); T([(0.42, -3.3), (0.36, -3.7), (0.0, -4.1)], 'burnt', caps=(False, False)); T([(0.62, -3.345), (0.50, -3.346)], 'core', caps=(False, False))
    # what holds it: two beams and a fairing
    loft([[(1.1, y, 2.75), (1.75, y, 3.05), (1.95, y, 2.95), (1.5, y, 1.75), (1.1, y, 1.55)] for y in (0.5, -2.6)], 'grey', smooth=15); greeble(R, Matrix.Translation((1.55, -1.0, 2.95)) @ Matrix.Rotation(-0.4, 4, 'Y'), 0.42, 2.6, 18, 0.12, pipes=3)
    # -- wings: up, over the knee and down, swept forward
    W = [((3.05, 0.75, 2.62), 3.3, 0.13, 0.42), ((4.75, 0.55, 3.42), 2.75, 0.105, 0.10), ((6.35, 1.35, 3.02), 1.9, 0.10, -0.36), ((7.55, 2.15, 2.46), 1.15, 0.09, -0.44)]
    mid = lambda a, b, t: (tuple(p + (q - p) * t for p, q in zip(a[0], b[0])), *(p + (q - p) * t for p, q in zip(a[1:], b[1:])))
    sec = lambda w, g=0.0, c0=0.0, c1=1.0: [(x, y, z) for x, y, z in foil((w[0][0], w[0][1], w[0][2]), w[1], w[2], 12, lean=w[3])]
    loft([sec(W[0]), sec(mid(W[0], W[1], 0.5)), sec(W[1])], 'bone', smooth=30); loft([sec(W[1]), sec(mid(W[1], W[2], 0.33))], 'teal', smooth=30); loft([sec(mid(W[1], W[2], 0.33)), sec(W[2])], 'bone', smooth=30); loft([sec(W[2]), sec(mid(W[2], W[3], .3))], 'rust', smooth=30); loft([sec(mid(W[2], W[3], .3)), sec(W[3])], 'bone', smooth=30)
    lathe([(0.0, 0.42), (0.13, 0.3), (0.19, 0), (0.2, -1.2), (0.2, -2.5), (0.14, -2.85), (0.1, -2.9)], (4.75, 0.4, 3.44), 'grey', 24)      # the knee's hinge
    for t in (0.25, 0.6): w = mid(W[0], W[1], t); box((w[0][0], w[0][1] - w[1] * 0.93, w[0][2] - 0.02), (0.62, 0.5, 0.05), 'grey', turn=Matrix.Rotation(-0.42, 4, 'Y') @ Matrix.Rotation(0.12, 4, 'X'))
    # lance at the tip
    P = (7.62, 2.0, 2.43); lathe([(0.0, 1.7), (0.03, 1.68), (0.035, 0.7), (0.06, 0.66), (0.065, 0.2), (0.15, 0.1), (0.17, -0.3), (0.17, -1.2), (0.12, -1.55), (0.0, -1.6)], P, 'grey', 24); lathe([(0.18, 0), (0.18, -0.14)], (P[0], 1.55, P[2]), 'rust', 24); lathe([(0.05, 0), (0.0, -0.01)], (P[0], 0.395, P[2]), 'red', 12)
    # fins on the engines
    loft([foil((2.75, -0.9, 3.26), 1.9, 0.09, 10, lean=1.25), foil((3.12, -2.35, 4.75), 0.8, 0.08, 10, lean=1.25)], 'bone', smooth=30); loft([foil((3.12, -2.35, 4.75), 0.8, 0.08, 10, lean=1.25), foil((3.2, -2.55, 5.05), 0.62, 0.08, 10, lean=1.25)], 'rust', smooth=30)
    # small things: antennas, lamps, vents
    tube([(0.5, 0.2, 3.5), (0.62, -0.1, 4.35)], 0.012, 'dark', 6); tube([(0.5, 0.6, 3.5), (0.56, 0.5, 4.0)], 0.010, 'dark', 6); lathe([(0.05, 0.0), (0.05, 0.05), (0, 0.09)], (0.45, 7.55, 1.72), 'white', 12); box((1.0, 6.0, 1.62), (0.06, 0.24, 0.12), 'white')
    # -- the gear, only there when it stands: separate parts whose names begin with "gear"
    k0 = len(parts)
    for x, y, top in ((0.0, 5.0, 1.25), (2.35, -1.6, 1.35)):
        tw = x > 0
        for dx in ((0.12,) if not tw else (0,)):
            tube([(x + dx, y - 0.35, top + 0.1), (x + dx, y, 0.62)], 0.075, 'grey', 16); tube([(x + dx, y, 0.75), (x + dx, y + 0.12, 0.2)], 0.05, 'raw', 16); tube([(x + dx + 0.1, y + 0.4, top), (x + dx + .04, y + 0.02, 0.55)], 0.03, 'raw', 10)
        loft([[(x + sx, y + 0.12 + sy, z) for sx, sy in q] for z, q in ((0.24, ((-0.1, -.2), (.1, -.2), (.1, .2), (-.1, .2))), (0.12, ((-0.24, -.5), (.24, -.5), (.24, .55), (-.24, .55))), (0.0, ((-0.26, -.55), (.26, -.55), (.26, .5), (-.26, .5))))], 'metal', smooth=15, twin=tw)
    for o in parts[k0:]: o.name = 'gear_' + o.name
