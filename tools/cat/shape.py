"""The shape of the cat, as a distance field, and its coat. Everything is written down here, nobody's model or photo is in it.
x to the cat's left, y up, z ahead; the tips of the ears are at about y = 1, the feet stand on y = 0. It sits.
sdf(p): distance to the skin; coat(p, n): colour, length of the hair and which way it lies; weights(p): what moves with which bone."""
import numpy as np

V = lambda *a: np.array(a, np.float32)
def mirror(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q
def ball(p, c, r):                                    # an ellipsoid
    r = V(*r) if np.ndim(r) else V(r, r, r); q = p - V(*c); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1) + 1e-9
    return k0 * (k0 - 1) / k1
def cone(p, a, b, ra, rb, flat=None):                 # a round cone from a to b
    a, b = V(*a), V(*b); d = b - a; q = p - a
    if flat is not None: q = q * V(*flat); d = d * V(*flat)
    t = np.clip((q @ d) / (d @ d), 0, 1); return np.linalg.norm(q - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def join(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k / 4
def cut(a, b, k): return -join(-a, b, k)
def chain(p, pts, rs, k=0.02):
    d = None
    for (a, b), (ra, rb) in zip(zip(pts, pts[1:]), zip(rs, rs[1:])): e = cone(p, a, b, ra, rb); d = e if d is None else join(d, e, k)
    return d
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

EYE = V(0.0535, 0.742, 0.2155); EYE_R = 0.0335          # the left one, in the head's own measure:
HEAD, BIG, DROP = V(0, 0.68, 0.10), 1.13, V(0, -0.055, 0.012)      # the head is written down smaller and higher than it is
inside = lambda p: (p - HEAD - DROP) / BIG + HEAD
outside = lambda p: (p - HEAD) * BIG + HEAD + DROP
TAIL = [(0.0, 0.075, -0.27), (0.10, 0.05, -0.335), (0.225, 0.038, -0.27), (0.295, 0.036, -0.15), (0.318, 0.035, -0.01), (0.305, 0.034, 0.12), (0.255, 0.036, 0.225)]
TAIL_R = [0.046, 0.041, 0.037, 0.035, 0.034, 0.032, 0.022]
SHOULDER, ELBOW, WRIST = V(0.082, 0.40, 0.095), V(0.086, 0.235, 0.075), V(0.074, 0.075, 0.135)
NECK, SPINE = V(0, 0.55, 0.06), V(0, 0.12, -0.12)

hollow = lambda q: cone(q, V(0.074, 0.815, 0.118) + V(0.012, 0.018, 0.034), V(0.112, 0.937, 0.108) + V(0.004, -0.010, 0.022), 0.053, 0.010)      # the inside of the ear
def ear(q):
    base, tip = V(0.074, 0.815, 0.118), V(0.112, 0.937, 0.108)
    out = cone(q, base, tip, 0.063, 0.013)
    # hollow in front, a little to the side
    inn = hollow(q)
    back = (q - (base + V(0, 0, -0.030))) @ (V(0.10, 0.10, -1.0) / 1.01)                     # flat behind
    return np.maximum(cut(np.maximum(out, back * 0.9), inn, 0.008), -(q[..., 1] - 0.77))

def leg(q, front):
    if front:
        d = chain(q, [SHOULDER, ELBOW, WRIST], [0.064, 0.042, 0.031], 0.03); c = V(0.074, 0.030, 0.172); d = join(d, ball(q, c, (0.037, 0.030, 0.046)), 0.035)
    else: c = V(0.172, 0.029, 0.140); d = cone(q, (0.160, 0.034, -0.03), (0.172, 0.031, 0.11), 0.034, 0.030); d = join(d, ball(q, c, (0.037, 0.028, 0.044)), 0.03)
    for k, (x, z) in enumerate(((-0.0245, 0.026), (-0.0085, 0.037), (0.0085, 0.037), (0.0245, 0.026))): d = join(d, ball(q, c + V(x, -0.007, z), (0.0112, 0.019, 0.0195)), 0.006)
    return d

def head(p):
    p = inside(p); q = mirror(p)
    d = ball(p, (0, 0.758, 0.125), (0.118, 0.103, 0.112))                                   # skull
    d = join(d, ball(q, (0.073, 0.712, 0.150), (0.066, 0.058, 0.072)), 0.05)                # cheeks
    d = join(d, cone(p, (0, 0.795, 0.185), (0, 0.722, 0.268), 0.044, 0.021), 0.045)         # forehead and bridge of the nose
    d = join(d, ball(q, (0.050, 0.782, 0.190), (0.044, 0.022, 0.036)), 0.03)                # brows
    d = join(d, ball(q, (0.025, 0.681, 0.252), (0.036, 0.0255, 0.036)), 0.034)             # where the whiskers sit
    d = join(d, ball(p, (0, 0.656, 0.236), (0.030, 0.020, 0.032)), 0.026)                   # chin
    # mouth: a line under the nose, then to both sides
    d = cut(d, cone(p, (0, 0.700, 0.298), (0, 0.676, 0.292), 0.0022, 0.0022), 0.006)
    d = cut(d, chain(q, [(0, 0.677, 0.292), (0.018, 0.663, 0.283), (0.034, 0.663, 0.268), (0.043, 0.668, 0.250)], [0.0026, 0.0024, 0.0018, 0.0008], 0.004), 0.007)
    # nose: a small triangle, broad above
    n = np.maximum(ball(p, (0, 0.7095, 0.2830), (0.0190, 0.0125, 0.0165)), (np.abs(p[..., 0]) * 0.75 - (p[..., 1] - 0.6945)) * 0.8)
    d = join(d, n, 0.006); d = cut(d, ball(q, (0.0088, 0.7065, 0.2985), (0.0042, 0.0030, 0.0065)), 0.003); d = cut(d, cone(q, (0.0105, 0.7050, 0.297), (0.0165, 0.7075, 0.287), 0.0016, 0.0012), 0.003)
    # eyes: the opening is an almond, higher at the outer corner
    e = q - EYE; ca, sa = np.cos(0.30), np.sin(0.30); u, w = e[..., 0] * ca - e[..., 2] * sa, e[..., 0] * sa + e[..., 2] * ca; tilt = 0.24; a, b = u * np.cos(tilt) + e[..., 1] * np.sin(tilt), -u * np.sin(tilt) + e[..., 1] * np.cos(tilt)
    d = join(d, np.linalg.norm(e, axis=-1) - (EYE_R + 0.0035), 0.016)
    a = a + 0.0015; almond = np.maximum(np.hypot(a, b + 0.0110) - 0.0325, np.hypot(a, b - 0.0120) - 0.0315)
    d = cut(d, np.maximum(almond, -(w - 0.004)), 0.004); d = np.where(w > -0.02, np.maximum(d, -(np.linalg.norm(e, axis=-1) - (EYE_R + 0.0008))), d)
    return join(d, ear(q), 0.022) * BIG

def curve(pts, n):                                    # the same line without corners
    P = np.array([pts[0], *pts, pts[-1]], np.float32); out = []
    for t in np.linspace(0, len(pts) - 1, n):
        i = min(int(t), len(pts) - 2); u = t - i; a, b, c, d = P[i:i + 4]; out.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)
BACK = curve([(0, 0.62, 0.045, 0.088), (0, 0.50, 0.010, 0.118), (0, 0.33, -0.085, 0.146), (0, 0.175, -0.165, 0.156)], 13)
def trunk(p):                                         # everything but the front legs
    q = mirror(p)
    d = chain(p, BACK[:, :3], BACK[:, 3], 0.03)
    d = join(d, ball(p, (0, 0.40, 0.095), (0.118, 0.155, 0.094)), 0.08)                     # chest
    d = join(d, ball(p, (0, 0.150, -0.180), (0.172, 0.148, 0.150)), 0.06)
    d = join(d, cone(p, (0, 0.65, 0.085), (0, 0.48, 0.045), 0.096, 0.124), 0.07)            # neck
    d = join(d, ball(q, (0.138, 0.146, -0.090), (0.076, 0.138, 0.128)), 0.016)              # thighs
    d = join(d, leg(q, False), 0.03)
    d = join(d, chain(p, TAIL, TAIL_R, 0.02), 0.025)
    d = join(d, head(p), 0.045); return np.where(p[..., 1] < 0.29, np.maximum(d, step(0.29, 0.25, p[..., 1]) * 0.009 - leg(q, True)), d)
# (a front leg only grows together with the body above the elbow: lower down it has to come away from it)
def sdf(p): return np.maximum(join(trunk(p), leg(mirror(p), True), 0.002 + 0.036 * step(0.27, 0.38, p[..., 1])), -p[..., 1])

def grad(f, p, e=0.0015):
    g = np.stack([f(p + V(*(e * (k == j) for k in range(3)))) - f(p - V(*(e * (k == j) for k in range(3)))) for j in range(3)], -1); return g / (np.linalg.norm(g, axis=-1, keepdims=True) + 1e-9)

# --- the coat: a ginger tabby with white socks, white chest and white round the mouth ---------------------------------------
def noise(p, f, seed=0):
    p = p * f + 17.3 * seed; i = np.floor(p).astype(np.int64); t = p - i; t = t * t * (3 - 2 * t); out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2]); k = i + o; h = (k[..., 0] * 374761393 + k[..., 1] * 668265263 + k[..., 2] * 2147483647 + seed * 974711) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h = (h ^ (h >> 16)) / 4294967296
        out = out + h * np.prod(np.where(o, t, 1 - t), -1)
    return out
def near_line(p, pts):                                 # nearest place along a chain: distance, how far along (0..1)
    pts = np.array(pts, np.float32); L = np.linalg.norm(np.diff(pts, axis=0), axis=1); at = np.concatenate([[0], np.cumsum(L)]); best, along = np.full(p.shape[:-1], 9.0), np.zeros(p.shape[:-1])
    for k in range(len(L)):
        d = pts[k + 1] - pts[k]; t = np.clip(((p - pts[k]) @ d) / (d @ d), 0, 1); r = np.linalg.norm(p - pts[k] - t[..., None] * d, axis=-1); m = r < best; best[m] = r[m]; along[m] = (at[k] + t[m] * L[k]) / at[-1]
    return best, along

def coat(p, n):
    w = noise(p, 9, 1) - 0.5; fine = noise(p, 38, 2) - 0.5; tail_d, tail_s = near_line(p, TAIL); on_tail = tail_d < 0.062
    hd = inside(p)[..., 1] > 0.60 + 0.35 * np.maximum(0, 0.05 - p[..., 2]); whole = p; p = np.where(hd[..., None], inside(p), p); q = mirror(p); x, y, z = q[..., 0], p[..., 1], p[..., 2]
    ginger, dark, cream, white = V(0.72, 0.345, 0.115), V(0.43, 0.150, 0.040), V(0.90, 0.66, 0.42), V(0.93, 0.90, 0.85)
    mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
    # stripes run round the trunk, from the back down
    s = -(0.80 * y + 0.60 * z) * 104 + 5.0 * (noise(p, 5, 4) - 0.5) + 5.0 * noise(whole, 7, 8) + 26 * x * x / 0.04; broken = step(0.18, 0.42, noise(p, 11, 5)); body = step(0.20, 0.85, np.sin(s) + 0.4 * fine) * broken * step(-0.25, 0.35, 0.4 * n[..., 1] - n[..., 2] + 0.45) * step(0.62, 0.54, y)
    body = np.maximum(body, 0.75 * step(0.034, 0.004, np.abs(p[..., 0] + 0.030 * w) + 0.020 * noise(p, 26, 6)) * step(0.1, 0.5, -n[..., 2]) * step(0.66, 0.50, y))                                     # and a line along the spine
    legs = step(0.30, 0.85, np.sin(y * 92 + 3 * w)) * step(0.06, 0.12, y) * step(0.40, 0.30, y) * step(0.05, 0.075, x) * 0.85
    rings = step(0.1, 0.7, np.sin(tail_s * 52)) + step(0.90, 0.97, tail_s)
    # on the head: lines from the brows over the skull (the M), two lines across the cheek, one from the corner of the eye
    top = step(0.755, 0.80, y) * step(0.05, 0.40, n[..., 1] + 0.35 * n[..., 2]); crown = step(0.35, 0.85, np.cos((x - 0.10 * (y - 0.80)) * 172)) * top * step(0.105, 0.085, x)
    line = lambda pts, r: step(r, r * 0.35, near_line(q * V(0, 1, 1), np.array(pts) * V(0, 1, 1))[0] + 0.006 * w) * step(0.05, 0.075, x)      # (seen from the side)
    cheek = line([(0.090, 0.735, 0.205), (0.112, 0.722, 0.165), (0.128, 0.715, 0.110), (0.12, 0.70, 0.04)], 0.0115) + line([(0.082, 0.700, 0.215), (0.108, 0.688, 0.175), (0.122, 0.675, 0.120)], 0.010)
    dk = np.where(on_tail, rings, np.where(hd, np.clip(crown + cheek, 0, 1), np.clip(np.maximum(body, legs), 0, 1)))
    c = mix(np.broadcast_to(ginger, p.shape), dark, 0.80 * dk); c = c * (1 + 0.35 * w + 0.16 * fine)[..., None]
    c = mix(c, cream, 0.45 * step(0.35, -0.5, n[..., 1]) * (~hd)); c = mix(c, cream, 0.75 * step(0.022, 0.008, np.abs(np.linalg.norm(q - EYE, axis=-1) - EYE_R - 0.012)) * step(0.17, 0.2, z) * hd)
    # white: round the mouth and up the nose in a wedge, chin, throat, chest, socks
    blaze = step(0.006, -0.006, x - (0.052 - 0.42 * np.maximum(0, y - 0.690)) + 0.012 * w) * step(0.815, 0.77, y) * step(0.20, 0.235, z); muzzle = step(0.012, -0.010, np.linalg.norm((q - V(0.022, 0.675, 0.255)) / V(1.15, 1, 1.4), axis=-1) - 0.040 + 0.010 * w)
    bib = step(0.02, -0.03, x - 0.075 + 0.10 * np.maximum(0, 0.42 - y) + 0.05 * w) * step(0.35, 0.65, n[..., 2]) * step(0.67, 0.63, y) * step(0.12, 0.2, y) * step(0.0, 0.06, z) + step(0.69, 0.66, y) * step(0.53, 0.58, y) * step(0.0, 0.5, n[..., 2]) * step(0.10, 0.07, x)
    front = q[..., 2] > 0.02; sock = step(0.125, 0.095, y + 0.05 * w) * (np.linalg.norm((q - V(0.074, 0.03, 0.16))[..., [0, 2]], axis=-1) < 0.10) * (x < 0.122) + step(0.110, 0.088, y + 0.04 * w) * (np.linalg.norm((q - V(0.170, 0.03, 0.13))[..., [0, 2]], axis=-1) < 0.10)
    wh = np.clip(np.maximum.reduce([blaze, muzzle, bib, sock * front]), 0, 1) * (~on_tail); c = mix(c, white * (1 + 0.10 * fine)[..., None], wh)
    # bare skin: nose, rims of the eyes, inside of the ears
    nose = step(0.0215, 0.0175, np.linalg.norm((p - V(0, 0.7085, 0.287)) / V(1, 0.72, 0.95), axis=-1)) * step(-0.0015, 0.0015, (y - 0.6930) - 0.72 * x)
    rim = step(EYE_R + 0.0060, EYE_R + 0.0025, np.linalg.norm(q - EYE, axis=-1)) * (z > 0.17)
    inner = np.maximum(step(0.006, 0.002, np.abs(hollow(q))) * step(0.795, 0.81, y), step(0.0, 0.25, n[..., 2] + 0.35 * n[..., 0]) * step(0.85, 0.87, y) * step(0.045, 0.062, x)) * step(0.05, 0.056, x) * hd
    c = mix(c, V(0.83, 0.47, 0.42), inner * 0.8); c = mix(c, V(0.78, 0.40, 0.37), nose); c = mix(c, V(0.10, 0.045, 0.035), rim)
    tuft = inner * step(0.865, 0.825, y); tuft = np.clip(tuft, 0, 1) * hd; c = mix(c, cream * 1.03, tuft)
    line = step(0.0045, 0.002, np.abs(x)) * step(0.70, 0.695, y) * step(0.672, 0.678, y) * step(0.27, 0.28, z); c = mix(c, V(0.30, 0.14, 0.12), line * 0.7)
    # how long the hair is (1 = 0.05)
    l = np.full(p.shape[:-1], 0.58); l = l + 0.30 * step(0.25, 0.5, y) * step(0.66, 0.56, y) * step(-0.1, 0.5, n[..., 2]); l = np.where(on_tail, 0.80, l)
    face = np.linalg.norm((q - V(0.0, 0.715, 0.262)) / V(1, 1, 1.1), axis=-1); l = np.where(hd, 0.10 + 0.52 * step(0.045, 0.155, face), l); l = np.where(hd & (y > 0.83) & (x > 0.045), 0.16, l); l = np.where(hd, l + 0.28 * step(0.075, 0.12, x) * step(0.74, 0.70, y), l)
    paw = np.minimum(np.linalg.norm(q - V(0.074, 0.03, 0.17), axis=-1), np.linalg.norm(q - V(0.171, 0.03, 0.14), axis=-1)); l = np.where(~on_tail, np.minimum(l, 0.14 + 0.45 * step(0.05, 0.22, paw)), l)
    l = l * (1 - nose) * (1 - rim) * (1 - 0.55 * inner * (1 - tuft)) + 0.55 * tuft; l = np.where((y < 0.006) & (n[..., 1] < -0.5), 0.05, l)
    # which way it lies: away from the nose on the head, down and back on the trunk, along the tail and down the legs
    f = p - V(0, 0.70, 0.30); f = f / (np.linalg.norm(f, axis=-1, keepdims=True) + 1e-6); g = np.broadcast_to(V(0, -0.85, -0.5), p.shape).copy(); g[(q[..., 0] > 0.045) & (y < 0.36) & (z > 0.02)] = V(0, -1, 0)
    T = np.array(TAIL, np.float32); D = np.diff(T, axis=0); k = np.clip((tail_s * len(D)).astype(int), 0, len(D) - 1); g = np.where(on_tail[..., None], D[k] / np.linalg.norm(D[k], axis=-1, keepdims=True), g)
    b = step(0.56, 0.68, y)[..., None]; g = g * (1 - b) + (f + V(0, -0.15, -0.3)) * b; g = np.where((hd & (y > 0.83))[..., None], V(0.15, 1, 0), g); g = np.where((tuft > 0.3)[..., None], V(0, 0.9, 0.7) - 0.6 * np.sign(p[..., :1]) * V(1, 0, 0), g)
    g = g - (g * n).sum(-1, keepdims=True) * n; g = g / (np.linalg.norm(g, axis=-1, keepdims=True) + 1e-3)
    return np.clip(c, 0, 1), np.clip(l, 0, 1), g

BONES = ['root', 'chest', 'head', 'upper', 'lower', 'paw', 'tail1', 'tail2', 'tail3', 'tail4', 'earL', 'earR']
# the leg that pushes is the cat's right one (x < 0)
def weights(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; W = np.zeros(p.shape[:-1] + (len(BONES),), np.float32); I = {b: k for k, b in enumerate(BONES)}
    td, ts = near_line(p, TAIL); on = step(0.072, 0.045, td) * step(0.10, 0.2, ts) * (y < 0.12)
    chest = step(0.16, 0.42, y - 0.35 * np.minimum(0, z + 0.05)); hd = step(0.52, 0.625, y + 0.42 * (z - 0.06))
    M = V(-1, 1, 1); S, E, H = SHOULDER * M, ELBOW * M, WRIST * M; d, s = near_line(p, [S, E, H, V(-0.074, 0.02, 0.18)])
    own = trunk(p) - leg(mirror(p), True); soft = 0.007 + 0.025 * step(0.24, 0.36, y); arm = (x < 0) * step(0.48, 0.33, y) * step(-soft, soft, own)       # what is skin of the leg and not of the body
    le = np.array([np.linalg.norm(E - S), np.linalg.norm(H - E)]); a = s * (le.sum() + np.linalg.norm(V(-0.074, 0.02, 0.18) - H))
    lo = step(le[0] - 0.035, le[0] + 0.035, a); pa = step(le.sum() - 0.02, le.sum() + 0.022, a)
    W[..., I['upper']] = arm * (1 - lo); W[..., I['lower']] = arm * lo * (1 - pa); W[..., I['paw']] = arm * lo * pa; r = 1 - arm
    for k, b in enumerate(('tail1', 'tail2', 'tail3', 'tail4')):
        up = step(0.10 + 0.2 * k, 0.26 + 0.2 * k, ts); nx = step(0.30 + 0.2 * k, 0.46 + 0.2 * k, ts) if k < 3 else 0; W[..., I[b]] += on * r * (up - np.minimum(up, nx))
    W[..., I['root']] += on * r * (1 - step(0.10, 0.26, ts)); r = r * (1 - on)
    e = step(0.835, 0.875, inside(p)[..., 1]); W[..., I['earL']] = r * hd * e * (x > 0.03); W[..., I['earR']] = r * hd * e * (x < -0.03); r2 = r * (1 - np.where(np.abs(x) > 0.03, e * hd, 0))
    W[..., I['head']] = r2 * hd; W[..., I['chest']] = r2 * (1 - hd) * chest; W[..., I['root']] += r2 * (1 - hd) * (1 - chest)
    return W / W.sum(-1, keepdims=True)
