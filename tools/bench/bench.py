"""python bench.py [size of the pictures] [--look file.png]: the bench itself, our own design, into public/bench/bench.glb. Needs bpy, numpy, scipy, pillow.

Two cast iron ends, each with a spiral galaxy between its legs, and eleven weathered slats. Metres; x along the bench, y to
the front (what you look at when you sit), z up; the feet stand on z = 0. In the file: y up, the front at -z.
Everything that is a bar is a "sweep": a rounded section carried along a curve in the plane of the end frame. --look only renders it.
"""
import io, json, math, os, random, struct, sys, time
import bpy, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.interpolate import CubicSpline

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../public/bench/bench.glb')
SIZE = next((int(a) for a in sys.argv[1:] if a.isdigit()), 2048); LOOK = sys.argv[sys.argv.index('--look') + 1] if '--look' in sys.argv else None
END, R, T0 = 0.74, random.Random(14), time.time()          # the ends stand at x = ±END
say = lambda *a: print(f'{time.time() - T0:.0f}s', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---- curves in the plane of the end frame: arrays of (y, z), evenly spaced
def even(p, step=0.010):
    p = np.array(p, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); n = max(4, round(s[-1] / step)); t = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(t, s, p[:, k]) for k in (0, 1)], 1)
def through(*pts):
    p = np.array(pts, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); return CubicSpline(s, p, bc_type='natural')(np.linspace(0, s[-1], 400))
def walk(at, heading, bend, length, n=500):
    """from a place on, turning by bend(0..1) radians per metre"""
    ds = length / n; h = heading; p = [np.array(at, float)]
    for i in range(n): h += bend((i + 0.5) / n) * ds; p.append(p[-1] + ds * np.array([math.cos(h), math.sin(h)]))
    return np.array(p)
def curl(p, hand, r0=0.045, r1=0.011, turns=1.35):
    """goes on from the end of p into a volute; hand 1: turning left"""
    d = p[-1] - p[-3]; q = math.log(r0 / r1); length = turns * 2 * math.pi * (r0 - r1) / q
    return np.concatenate([p, walk(p[-1], math.atan2(d[1], d[0]), lambda u: hand / (r0 - (r0 - r1) * u), length)[1:]])
def scroll(mid, heading, length, k, power, odd):
    """a C (odd = False) or an S from the middle outwards, tighter and tighter"""
    half = lambda sign: walk(mid, heading + (0 if sign > 0 else math.pi), lambda u: k * u ** power * (1 if sign > 0 or odd else -1), length / 2)
    return np.concatenate([half(-1)[::-1], half(1)[1:]])

# ---- shapes: every one brings its own unrolled map, in metres. wear: how much of an edge a place is, how near the end, dice, 0
made = {}
def shape(rings, mat, dice=None, closed=False, caps=True, edge=None, ends=None, tag=0.0):
    """rings: list of outlines with the same number of points. closed: the last one meets the first"""
    A = np.array(rings, float); m, n = A.shape[:2]; V = A.reshape(-1, 3); dice = R.random() if dice is None else dice; F, U, W = [], [], []
    round_ = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.roll(A, -1, 1) - A, axis=2), 1)], 1).mean(0); way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=2).mean(1))])
    last = way[-1] + (np.linalg.norm(A[0] - A[-1], axis=1).mean() if closed else 0); edge = np.zeros(n) if edge is None else edge; ends = np.zeros(m) if ends is None else ends
    for j in range(m if closed else m - 1):
        for i in range(n):
            q = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]; F.append([(a % m) * n + b % n for a, b in q]); U += [(last if a == m else way[a], round_[b]) for a, b in q]; W += [(edge[b % n], ends[a % m], dice, tag) for a, b in q]
    if caps and not closed:
        for j in (0, m - 1):
            c = A[j].mean(0); d = A[j] - c; i = int(np.argmax(np.linalg.norm(d, axis=1))); a = d[i] / (np.linalg.norm(d[i]) or 1); nrm = np.cross(d[0], d[n // 4]); b = np.cross(nrm / (np.linalg.norm(nrm) or 1), a)
            order = list(range(n)) if j else list(range(n))[::-1]; F.append([j * n + i for i in order]); U += [(20 + 2 * (j > 0) + d[i] @ a, 20 + d[i] @ b) for i in order]; W += [(0.3, 1, dice, tag) for i in order]
    made.setdefault(mat, []).append((V, F, U, W))
def section(w, t, n=14, p=3.2):
    """a rounded bar, w wide and t thick: points (across, out) and how much of an edge each is"""
    a = 2 * np.pi * (np.arange(n) + 0.5) / n; c, s = np.cos(a), np.sin(a); f = lambda v: np.sign(v) * np.abs(v) ** (2 / p); return np.stack([f(c) * w / 2, f(s) * t / 2], 1), np.minimum(1, np.minimum(np.abs(f(c)), np.abs(f(s))) ** 2 * 1.3)
def sweep(path, x, w, t, mat='iron', closed=False, taper=None, n=14, p=3.2, step=0.010, **kw):
    """a bar along a curve at x: w along the bench, t in the plane. taper(0..1) → (factor of w, factor of t)"""
    P = even(path, step); P = P[:-1] if closed else P; d = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; N = np.stack([-d[:, 1], d[:, 0]], 1); S, e = section(1, 1, n, p); out = []
    for k, (q, v) in enumerate(zip(P, N)): a, b = taper(k / (len(P) - 1)) if taper else (1, 1); out.append([(x + s[0] * w * a, *(q + v * s[1] * t * b)) for s in S])
    shape(out, mat, closed=closed, edge=e, **kw)
def lathe(prof, at, axis, mat='iron', n=16, **kw):
    """prof: [(radius, along)]; axis: a direction"""
    a = np.array(axis, float); a /= np.linalg.norm(a); u = np.cross(a, (0, 0, 1) if abs(a[2]) < 0.9 else (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(a, u); g = 2 * np.pi * np.arange(n) / n
    shape([[np.array(at) + a * h + (u * math.cos(k) + v * math.sin(k)) * max(r, 2e-4) for k in g] for r, h in prof], mat, **kw)
ball = lambda at, r, mat='iron', axis=(1, 0, 0), flat=1.0, n=14: lathe([(r * math.sin(t), -r * flat * math.cos(t)) for t in np.linspace(0.02, math.pi - 0.02, 9)], at, axis, mat, n=n, caps=False)
end = lambda a, b=0.0, k=0.45: (lambda u: (1, 1 - k * max(0, (u - (1 - a)) / a) - (k * max(0, (b - u) / b) if b else 0)))      # thinner towards the end(s)

# ---- the end frames
back = through((-0.300, 0.012), (-0.262, 0.10), (-0.212, 0.22), (-0.188, 0.33), (-0.196, 0.43), (-0.226, 0.58), (-0.264, 0.74), (-0.298, 0.865))
front = through((0.285, 0.012), (0.240, 0.09), (0.206, 0.20), (0.212, 0.31), (0.236, 0.41), (0.226, 0.52), (0.212, 0.60), (0.226, 0.655))
rail = through((-0.190, 0.392), (-0.10, 0.378), (0.03, 0.383), (0.15, 0.402), (0.215, 0.410), (0.258, 0.396))
arm = through((-0.246, 0.648), (-0.13, 0.664), (0.02, 0.671), (0.16, 0.668), (0.245, 0.655))
HUB, HR = (0.002, 0.244), 0.118
for x in (-END, END):
    out = math.copysign(1, x)
    sweep(curl(back, 1, 0.040, 0.010), x, 0.046, 0.030, taper=end(0.22)); sweep(front, x, 0.046, 0.030); sweep(rail, x, 0.044, 0.026)
    sweep(curl(arm, -1, 0.044, 0.010), x, 0.062, 0.021, taper=lambda u: (1 - 0.35 * max(0, (u - 0.7) / 0.3), 1 - 0.35 * max(0, (u - 0.7) / 0.3)))
    for p, r in ((curl(back, 1, 0.040, 0.010)[-1], 0.0135), (curl(arm, -1, 0.044, 0.010)[-1], 0.013)): ball((x, *p), r, flat=1.9)
    for y in (-0.303, 0.288):       # feet, bolted down
        lathe([(0.052, 0), (0.054, 0.006), (0.047, 0.013), (0.030, 0.019), (0.022, 0.034)], (x, y, -0.004), (0, 0, 1), n=24)
        for a in (0.9, -0.9, 2.24, -2.24): lathe([(0.0068, 0), (0.0068, 0.005), (0.003, 0.007)], (x + 0.038 * math.sin(a), y + 0.038 * math.cos(a), 0.007), (0, 0, 1), n=6)
    # the scrolls under the arm
    s = scroll((0, 0), 0.30, 0.76, 38, 2.6, True); lo, hi = s.min(0), s.max(0); s = np.array((0.004, 0.533)) + (s - (lo + hi) / 2) * min(0.330 / (hi - lo)[0], 0.236 / (hi - lo)[1]); sweep(s, x, 0.026, 0.017, taper=end(0.3, 0.3)); [ball((x, *q), 0.0115, flat=1.5) for q in (s[0], s[-1])]
    # a galaxy between the legs: rim, two arms, the bulge
    ring = lambda c, r, n=120: np.array([(c[0] + r * math.cos(a), c[1] + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, n + 1)])
    sweep(ring(HUB, HR), x, 0.034, 0.017, closed=True, step=0.010)
    for turn in (0, math.pi):
        b = 0.30; g = np.linspace(0, 1.72 * math.pi, 160); r = 0.021 * np.exp(b * g); r *= (HR - 0.004) / r[-1]
        sweep([(HUB[0] + q * math.cos(a + turn + 0.5), HUB[1] + q * math.sin(a + turn + 0.5)) for a, q in zip(g, r)], x, 0.022, 0.020, taper=lambda u: (0.75 + 0.25 * math.sin(math.pi * u), 0.62 + 0.5 * math.sin(math.pi * min(1, u * 1.1))), mat='gold')
    ball((x, *HUB), 0.026, 'gold', flat=0.72, n=20)
    for y in (-1, 1):
        c = (HUB[0] + y * (HR + 0.035), 0.247); sweep(ring(c, 0.028, 60), x, 0.024, 0.011, closed=True, step=0.008, n=10); ball((x, *c), 0.0125, 'gold', n=12)
    sweep(through((-0.262, 0.100), (-0.17, 0.128), (-0.08, 0.128), (0.002, 0.117), (0.084, 0.128), (0.17, 0.128), (0.243, 0.096)), x, 0.030, 0.017)

# ---- what holds the ends together: a turned rod, and a flat iron in the middle under seat and back
k = lambda x: x * END; prof = [(0.0105, k(-1)), (0.0105, k(-0.93)), (0.018, k(-0.925)), (0.018, k(-0.905)), (0.0105, k(-0.90)), (0.0105, -0.10), (0.017, -0.095), (0.017, -0.082), (0.012, -0.076), (0.020, -0.040), (0.024, 0)]
lathe(prof + [(r, -h) for r, h in prof[-2::-1]], (0, HUB[0], 0.117), (1, 0, 0), n=16)
sweep(rail[20:-30], 0, 0.040, 0.009, n=10); sweep(back[190:-6], 0, 0.040, 0.009, n=10)

# ---- the slats
def slat(at, tangent, w, t, mat='wood', half=0.815, tag=0.0):
    """at: middle of it in the plane; tangent: along its width"""
    S, e = section(w, t, 20, 5.5); tv = np.array(tangent) / np.linalg.norm(tangent); nv = np.array([-tv[1], tv[0]]); half += R.uniform(-0.004, 0.004); bow, tw, ph = R.uniform(-0.0022, 0.0022), R.uniform(-0.012, 0.012), R.uniform(0, 6)
    X = [-half, -half + 0.0015, -half + 0.005, -half + 0.012, *np.linspace(-half + 0.06, half - 0.06, 13), half - 0.012, half - 0.005, half - 0.0015, half]; rows = []
    for x in X:
        d = half - abs(x); inset = 0.0045 * max(0, 1 - d / 0.012) ** 2; g = tw * x / half; c, s = math.cos(g), math.sin(g); o = np.array(at) + nv * (bow * (1 - (x / half) ** 2) + 0.0006 * math.sin(5 * x + ph))
        rows.append([(x, *(o + tv * (u * c - v * s) + nv * (u * s + v * c))) for u, v in ((a * (1 - 2 * inset / w), b * (1 - 2 * inset / t)) for a, b in S)])
    shape(rows, mat, edge=e, ends=[max(0, 1 - (half - abs(x)) / 0.05) for x in X], tag=tag)
def along(path, s):
    p = even(path, 0.001); i = min(len(p) - 3, max(2, round(s * (len(p) - 1)))); d = p[i + 2] - p[i - 2]; return p[i], d / np.linalg.norm(d)
bolts = []
for j, s in enumerate(np.linspace(0.115, 0.965, 6)):
    p, d = along(rail, s); n = np.array([-d[1], d[0]]); slat(p + n * 0.0265, d, 0.062, 0.028); bolts.append((p + n * 0.0405, n, p - n * 0.013))
L = even(back, 0.001); L = L[L[:, 1] > 0.46]
for j, s in enumerate(np.linspace(0.075, 0.915, 5)):
    p, d = along(L, s); n = np.array([d[1], -d[0]]); slat(p + n * 0.0275, d, 0.071 if j < 4 else 0.078, 0.025, 'carved' if j == 3 else 'wood', tag=j); bolts.append((p + n * 0.040, n, p - n * 0.015))
p, d = along(L, 0.915); n = np.array([d[1], -d[0]]); PLAQUE = (round(math.atan2(-d[0], d[1]), 4), *(p + n * (0.0275 - 0.0125 - 0.0015))[::-1].round(4) * (1, -1))
for a, n, b in bolts:
    for x in (-END, 0, END):
        q = 0 if x else 0.0105; lathe([(0.0105, -0.001), (0.0100, 0.0016), (0.0072, 0.0040), (0.0025, 0.0052)], (x, *a), (0, *n), 'bolt', n=12); lathe([(0.0088, -0.002), (0.0088, 0.006), (0.0070, 0.0078)], (x, *(b + n * q)), (0, *-n), 'bolt', n=6); lathe([(0.0045, 0.006), (0.0045, 0.0125)], (x, *(b + n * q)), (0, *-n), 'bolt', n=8)

# ---- what it is made of
from_ = {}
class Nodes:
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear()
    def put(s, sock, v):
        if hasattr(v, 'is_output'): s.t.links.new(v, sock)
        elif v is not None: sock.default_value = (*v, 1) if isinstance(v, (tuple, list)) and len(v) == 3 and len(sock.default_value) == 4 else v
    def node(s, kind, out=0, props=None, **ins):
        n = s.t.nodes.new(kind); [setattr(n, a, b) for a, b in (props or {}).items()]
        for a, v in ins.items(): s.put(n.inputs[int(a[1:])] if a[1:].isdigit() else n.inputs[a.replace('_', ' ')], v)
        return n.outputs[out]
    def math(s, op, a, b=0.0): return s.node('ShaderNodeMath', props={'operation': op}, _0=a, _1=b)
    add = lambda s, *a: a[0] if len(a) == 1 else s.math('ADD', a[0], s.add(*a[1:]))
    mul = lambda s, *a: a[0] if len(a) == 1 else s.math('MULTIPLY', a[0], s.mul(*a[1:]))
    def step(s, x, lo, hi): return s.node('ShaderNodeMapRange', props={'interpolation_type': 'SMOOTHSTEP'}, Value=x, From_Min=lo, From_Max=hi)
    def mix(s, k, a, b): n = s.t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; s.put(n.inputs[0], k); s.put(n.inputs[6], a); s.put(n.inputs[7], b); return n.outputs[2]
    def vec(s, *v): return s.node('ShaderNodeCombineXYZ', _0=v[0], _1=v[1], _2=v[2])
    def parts(s, v): n = s.t.nodes.new('ShaderNodeSeparateXYZ'); s.put(n.inputs[0], v); return n.outputs
    def noise(s, v, scale=1.0, detail=5, rough=0.6): return s.node('ShaderNodeTexNoise', Vector=v, Scale=scale, Detail=detail, Roughness=rough)
    def start(s):
        w = s.t.nodes.new('ShaderNodeAttribute'); w.attribute_name = 'wear'; q = s.t.nodes.new('ShaderNodeSeparateColor'); s.put(q.inputs[0], w.outputs['Color']); s.edge, s.end, s.dice = q.outputs; s.at = s.node('ShaderNodeNewGeometry'); s.x, s.y, s.z = s.parts(s.at); s.plan = s.node('ShaderNodeUVMap', props={'uv_map': 'plan'})
        s.hid = lambda d, n=12: s.math('SUBTRACT', 1, s.node('ShaderNodeAmbientOcclusion', 1, {'samples': n}, Distance=d)); s.up = s.parts(s.node('ShaderNodeNewGeometry', 1))[2]; return s
    def finish(s, colour, rough, metal, height, deep):
        b = s.t.nodes.new('ShaderNodeBsdfPrincipled'); s.put(b.inputs['Base Color'], colour); s.put(b.inputs['Roughness'], rough); s.put(b.inputs['Metallic'], metal); s.put(b.inputs['Normal'], s.node('ShaderNodeBump', Height=height, Strength=1.0, Distance=deep))
        o = s.t.nodes.new('ShaderNodeOutputMaterial'); s.t.links.new(b.outputs[0], o.inputs[0]); from_[s.m.name] = (s, colour, rough, metal, b, o)

def cut():
    """what somebody cut into the back, once: two galaxies in love. White: gone"""
    im = Image.new('L', (1200, 260), 0); d = ImageDraw.Draw(im); r = random.Random(3)
    def line(*p, w=15):
        p = [(x + r.uniform(-3, 3), y + r.uniform(-3, 3)) for x, y in p]; d.line(p, fill=255, width=w, joint='curve'); [d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255) for x, y in p]
    M = lambda x: line((x, 205), (x + 8, 60), (x + 52, 150), (x + 98, 55), (x + 108, 205)); W = lambda x: line((x, 60), (x + 32, 205), (x + 70, 100), (x + 104, 205), (x + 140, 55))
    M(110); W(262); h = [(600 + 5.4 * 16 * math.sin(t) ** 3, 128 - 5.4 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in np.linspace(0, 2 * math.pi, 26)]; line(*h, w=16)
    M(760); line((912, 72), (960, 58), (1000, 78), (958, 122), (1002, 160), (962, 204), (908, 190)); line((1048, 92), (1082, 58), (1084, 206)); return im.filter(ImageFilter.GaussianBlur(3))

def wood(name, carved=False):
    n = Nodes(name).start(); off = n.mul(n.dice, 37.0); u, v, _ = n.parts(n.plan)
    # a board out of a trunk: rings round a heart that lies somewhere beside it
    sway = n.noise(n.vec(n.add(n.mul(n.x, 1.3), off), off, 0.0), 1.0, 2); wob = n.noise(n.vec(n.add(n.mul(n.x, 2.2), off), n.mul(n.y, 16), n.mul(n.z, 16)), 1.0, 3)
    cy, cz = n.add(n.y, n.mul(n.math('SUBTRACT', n.dice, 0.5), 0.5), n.mul(sway, 0.07)), n.add(n.z, -0.36, n.mul(n.dice, -0.22), n.mul(wob, 0.020)); far = n.math('SQRT', n.add(n.mul(cy, cy), n.mul(cz, cz)))
    ring = n.math('FRACT', n.add(n.mul(far, 135), off)); late = n.mul(n.step(ring, 0.25, 0.93), n.step(ring, 1.0, 0.95))
    fibre = n.noise(n.vec(n.add(n.mul(n.x, 9), off), n.mul(n.y, 420), n.mul(n.z, 420)), 1.0, 4, 0.7); streak = n.noise(n.vec(n.add(n.mul(n.x, 2.5), off), n.mul(n.y, 90), n.mul(n.z, 90)), 1.0, 4, 0.65); big = n.noise(n.vec(n.add(n.mul(n.x, 3.5), off), n.mul(n.y, 9), n.mul(n.z, 9)), 1.0, 4)
    split = n.mul(n.step(n.noise(n.vec(n.add(n.mul(n.x, 3.2), off, 5), n.mul(n.y, 150), n.mul(n.z, 150)), 1.0, 2, 0.4), n.add(0.75, n.mul(n.end, -0.03)), n.add(0.80, n.mul(n.end, -0.03))), 1.0)
    c = n.mix(n.step(n.dice, 0.1, 0.9), (0.30, 0.140, 0.055), (0.22, 0.095, 0.036)); c = n.mix(n.mul(late, 0.62), c, (0.155, 0.062, 0.022)); c = n.mix(n.mul(n.step(fibre, 0.45, 0.75), 0.40), c, (0.13, 0.055, 0.022)); c = n.mix(n.mul(n.step(streak, 0.52, 0.72), 0.35), c, (0.40, 0.215, 0.095))
    # the weather: silver where rain and hands get at it, varnish left over elsewhere
    worn = n.step(n.add(n.mul(big, 0.95), n.mul(n.edge, 0.17), n.mul(n.end, 0.22), n.mul(n.step(n.up, 0.2, 0.9), 0.07), n.mul(streak, 0.25)), 0.60, 0.84)
    grey = n.mix(n.mul(late, 0.6), (0.33, 0.285, 0.235), (0.15, 0.12, 0.095)); grey = n.mix(n.mul(n.step(fibre, 0.42, 0.7), 0.5), grey, (0.16, 0.125, 0.095)); c = n.mix(n.mul(worn, 0.78), c, grey)
    c = n.mix(n.mul(n.hid(0.05), 0.75), c, (0.035, 0.024, 0.015)); c = n.mix(split, c, (0.022, 0.014, 0.009)); high = n.add(n.mul(late, n.add(0.10, n.mul(worn, 0.35))), n.mul(fibre, n.add(0.12, n.mul(worn, 0.45))), n.mul(split, -2.2), n.mul(big, 0.4))
    if carved:
        im = cut(); p = '/tmp/bench-cut.png'; im.save(p); img = bpy.data.images.load(p); img.colorspace_settings.name = 'Non-Color'; cc = np.array(along(L, 0.705)[0]); q = n.node('ShaderNodeVectorMath', props={'operation': 'ADD'}, _0=n.vec(n.mul(n.x, 1 / 0.285), n.mul(n.z, 1 / 0.0605), 0), _1=(0.5 + 0.20 / 0.285, 0.5 - cc[1] / 0.0605, 0))
        gone = n.mul(n.node('ShaderNodeTexImage', props={'image': img, 'extension': 'CLIP'}, Vector=q), n.step(n.parts(n.node('ShaderNodeNewGeometry', 1))[1], -0.6, -0.9)); c = n.mix(n.mul(gone, 0.86), c, (0.050, 0.026, 0.012)); high = n.add(high, n.mul(gone, -3.2)); worn = n.math('MAXIMUM', worn, gone)
    n.finish(c, n.add(0.40, n.mul(worn, 0.36), n.mul(fibre, 0.10)), 0.0, high, 0.0008)

def iron(name, base, gilt=False, bare=0.0):
    n = Nodes(name).start(); P = n.at; big, mid, fine = n.noise(P, 7), n.noise(P, 45, 5), n.noise(P, 260, 4, 0.65)
    rub = n.add(n.mul(n.edge, 0.34), n.mul(mid, 0.50), n.mul(big, 0.28), bare); chip = n.step(rub, 0.715, 0.745); rust = n.mul(n.step(n.add(n.mul(big, 0.75), n.mul(mid, 0.35), n.mul(n.hid(0.05), 0.24), n.mul(n.step(n.z, 0.16, 0.0), 0.16)), 0.66, 0.80), 1.0)
    c = n.mix(n.mul(n.step(mid, 0.3, 0.7), 0.45), base, tuple(min(1, v * 1.7 + 0.004) for v in base)); under = n.mix(n.step(fine, 0.35, 0.65), (0.12, 0.045, 0.017), (0.27, 0.105, 0.036)); c = n.mix(n.mul(chip, 0.9), c, under if not gilt else (0.12, 0.075, 0.035)); c = n.mix(n.mul(rust, 0.8), c, under if not gilt else (0.18, 0.10, 0.04))
    c = n.mix(n.mul(n.hid(0.035), 0.6), c, (0.018, 0.014, 0.010)); off = n.math('MAXIMUM', n.mul(chip, 0.9), n.mul(rust, 0.8)); rough = n.add(0.30 if gilt else 0.36, n.mul(off, 0.42), n.mul(mid, 0.14))
    n.finish(c, rough, n.mul(0.95 if gilt else 0.25, n.math('SUBTRACT', 1, n.mul(off, 0.8))), n.add(n.mul(big, 0.5), n.mul(mid, 0.55), n.mul(fine, 0.28), n.mul(chip, -0.42), n.mul(rust, n.mul(fine, 0.7))), 0.0011)
wood('wood'); wood('carved', True); iron('iron', (0.020, 0.042, 0.036)); iron('gold', (0.62, 0.36, 0.10), gilt=True, bare=-0.05); iron('bolt', (0.075, 0.072, 0.066), bare=0.05)

# ---- one mesh, one map
V, F, U, W, M, names = [], [], [], [], [], list(made); base = 0
for k, mat in enumerate(names):
    for v, f, uv, wear in made[mat]: V.append(v); F += [[base + i for i in q] for q in f]; U += uv; W += wear; M += [k] * len(f); base += len(v)
me = bpy.data.meshes.new('bench'); me.from_pydata(np.concatenate(V).tolist(), [], F); [me.materials.append(bpy.data.materials[k]) for k in names]; me.polygons.foreach_set('material_index', M)
for nm in ('plan', 'bake'): me.uv_layers.new(name=nm).data.foreach_set('uv', np.array(U, np.float32).ravel())
me.attributes.new('wear', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.array(W, np.float32).ravel())
o = bpy.data.objects.new('bench', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); me.polygons.foreach_set('use_smooth', [True] * len(F))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); me.set_sharp_from_angle(angle=math.radians(50))
say(len(me.vertices), 'points', sum(len(f) - 2 for f in F), 'triangles')

s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
ground = bpy.data.objects.new('ground', bpy.data.meshes.new('ground')); ground.data.from_pydata([(-3, -3, -0.004), (3, -3, -0.004), (3, 3, -0.004), (-3, 3, -0.004)], [], [(0, 1, 2, 3)]); bpy.context.collection.objects.link(ground)
if LOOK:
    from mathutils import Vector
    g = Nodes('g'); g.m.node_tree.nodes.new('ShaderNodeBsdfPrincipled'); b = g.t.nodes[-1]; b.inputs['Base Color'].default_value = (0.3, 0.29, 0.28, 1); oo = g.t.nodes.new('ShaderNodeOutputMaterial'); g.t.links.new(b.outputs[0], oo.inputs[0]); ground.data.materials.append(g.m)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.55, 0.75, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    for at, e, c, r in (((-2.5, -2.5, 3.2), 260, (1, 0.86, 0.68), 0.5), ((2.5, 3, 2.5), 160, (1, 0.93, 0.85), 1.0)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.size = r; q = bpy.data.objects.new('l', l); q.location = at; q.rotation_euler = (Vector((0, 0, 0.4)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(q)
    s.cycles.samples = 40; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 1000, 640; s.view_settings.view_transform = 'AgX'; shots = []
    for i, (at, to, lens) in enumerate((((-1.7, -2.3, 1.25), (0, 0, 0.42), 42), ((1.6, 2.2, 1.35), (0, 0, 0.42), 42), ((2.6, 0.1, 0.55), (0.7, 0, 0.44), 60), ((0.1, -1.15, 0.95), (0.05, -0.2, 0.68), 38))):
        c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.data.lens = lens; c.location = at; c.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(c); s.camera = c; s.render.filepath = f'/tmp/bench-look-{i}.png'; bpy.ops.render.render(write_still=True); shots.append(Image.open(s.render.filepath).convert('RGB')); say('view', i)
    im = Image.new('RGB', (2000, 1280)); [im.paste(p, (1000 * (i % 2), 640 * (i // 2))) for i, p in enumerate(shots)]; im.save(LOOK); sys.exit()

# ---- paint it
me.uv_layers.active = me.uv_layers['bake']; me.uv_layers['bake'].active_render = True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=0.0012); bpy.ops.object.mode_set(mode='OBJECT'); say('packed')
s.render.bake.margin = 8; s.render.bake.margin_type = 'EXTEND'; s.cycles.use_denoising = False
def bake(what, samples, colour=False):
    i = bpy.data.images.new(what, SIZE, SIZE, is_data=not colour); s.cycles.samples = samples
    for n, *_ in from_.values(): t = n.t.nodes.get('to') or n.t.nodes.new('ShaderNodeTexImage'); t.name = 'to'; t.image = i; n.t.nodes.active = t
    if what == 'NORMAL': bpy.ops.object.bake(type=what)
    elif what == 'AO':      # (as plain grey: with the grain in the way every ray costs ten times as much)
        for n, *_, out in from_.values(): n.t.links.new(n.node('ShaderNodeBsdfDiffuse'), out.inputs[0])
        bpy.ops.object.bake(type='AO')
    else:
        for n, c, r, m, b, out in from_.values():
            e = n.t.nodes.get('paint') or n.t.nodes.new('ShaderNodeEmission'); e.name = 'paint'; v = c if what == 'colour' else n.vec(0.0, r, m); [n.t.links.remove(l) for l in list(e.inputs[0].links)]; n.put(e.inputs[0], v); n.t.links.new(e.outputs[0], out.inputs[0])
        bpy.ops.object.bake(type='EMIT'); [n.t.links.new(b.outputs[0], out.inputs[0]) for n, _, _, _, b, out in from_.values()]
    a = np.empty(SIZE * SIZE * 4, np.float32); i.pixels.foreach_get(a); say('baked', what); return np.clip(a.reshape(SIZE, SIZE, 4)[::-1, :, :3], 0, 1)
colour, normal, orm = bake('colour', 12, True), bake('NORMAL', 8), bake('orm', 6); orm[..., 0] = bake('AO', 48)[..., 0]
def webp(a, q): b = io.BytesIO(); Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(b, 'WEBP', quality=q, method=6); return b.getvalue()

# ---- and write it down
me.calc_loop_triangles(); n = len(me.loop_triangles); I = np.empty(3 * n, np.int32); me.loop_triangles.foreach_get('loops', I); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
co, no, uv = np.empty(3 * len(me.vertices), np.float32), np.empty(3 * len(me.loops), np.float32), np.empty(2 * len(me.loops), np.float32); me.vertices.foreach_get('co', co); me.corner_normals.foreach_get('vector', no); me.uv_layers['bake'].data.foreach_get('uv', uv)
turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); UNIT = 1 / 8192
P = np.round(turn(co.reshape(-1, 3)[vi]) / UNIT).astype(np.int16); N = np.round(turn(no.reshape(-1, 3)) * 127).astype(np.int8); uv = uv.reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]; Q = np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16)
rec = np.zeros(len(P), np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('u', '<u2', 2)])); rec['p'][:, :3] = P; rec['n'][:, :3] = N; rec['u'] = Q; rec, back_ = np.unique(rec, return_inverse=True); I = back_.reshape(-1)[I].astype(np.uint32 if len(rec) > 65535 else np.uint16)
blob, views = bytearray(), []
def view(data, **kw): blob.extend(b'\0' * (-len(blob) % 4)); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **kw}); blob.extend(data); return len(views) - 1
view(rec.tobytes(), byteStride=16, target=34962); view(I.tobytes(), target=34963); pics = [view(webp(a, q)) for a, q in ((colour, 86), (normal, 88), (orm, 82))]; blob.extend(b'\0' * (-len(blob) % 4)); tex = lambda i: {'index': i}
acc = lambda off, ct, kind, **kw: {'bufferView': 0, 'byteOffset': off, 'componentType': ct, 'count': len(rec), 'type': kind, **kw}
doc = json.dumps({'asset': {'version': '2.0', 'generator': 'tools/bench/bench.py'}, 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [0]}],
    'nodes': [{'name': 'bench', 'mesh': 0, 'scale': [UNIT] * 3}], 'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
    'materials': [{'name': 'bench', 'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicRoughnessTexture': tex(2)}, 'normalTexture': tex(1), 'occlusionTexture': tex(2)}], 'textures': [{'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(3)], 'images': [{'bufferView': i, 'mimeType': 'image/webp'} for i in pics],
    'accessors': [acc(0, 5122, 'VEC3', min=rec['p'][:, :3].min(0).tolist(), max=rec['p'][:, :3].max(0).tolist()), acc(8, 5120, 'VEC3', normalized=True), acc(12, 5123, 'VEC2', normalized=True), {'bufferView': 1, 'componentType': 5125 if I.dtype == np.uint32 else 5123, 'count': len(I), 'type': 'SCALAR'}],
    'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}, separators=(',', ':')).encode(); doc += b' ' * (-len(doc) % 4)
with open(OUT, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(doc) + len(blob)) + struct.pack('<I4s', len(doc), b'JSON') + doc + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
say('written', os.path.getsize(OUT) // 1024, 'kB;', len(rec), 'corners; a plaque on the top slat: tilt, height, depth', *PLAQUE)
