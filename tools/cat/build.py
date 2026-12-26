"""python build.py [out folder]: makes public/cat/cat.bin (shape, bones, hair) and public/cat/coat.webp from shape.py.
Needs bpy, numpy, scipy, scikit-image, pillow. Shape and picture belong together: the unwrapping is new every time.
cat.bin: "CAT1", length of the header, header (JSON: arrays with type, offset, length; bones), then the arrays."""
import sys, os, json, struct, warnings; warnings.simplefilter('ignore'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, shape as S
from skimage.measure import marching_cubes
from scipy import ndimage
from PIL import Image
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/cat'); os.makedirs(out, exist_ok=True)
FACES, SIZE, H = 23000, 1024, 0.004

lo, hi = (-0.25, -0.03, -0.42), (0.36, 1.02, 0.36); ax = [np.arange(a, b, H, np.float32) for a, b in zip(lo, hi)]; D = np.empty([len(a) for a in ax], np.float32)
yz = np.stack(np.meshgrid(ax[1], ax[2], indexing='ij'), -1)
for i in range(0, len(ax[0]), 16):
    xs = ax[0][i:i + 16]; P = np.empty((len(xs),) + yz.shape[:2] + (3,), np.float32); P[..., 0] = xs[:, None, None]; P[..., 1:] = yz; D[i:i + 16] = S.sdf(P)
v, t, _, _ = marching_cubes(D, 0, spacing=(H,) * 3); v = v.astype(np.float32) + np.array(lo, np.float32); t = t.copy()
for _ in range(2): v = v - S.grad(S.sdf, v) * S.sdf(v)[:, None] * 0.9
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('cat'); me.from_pydata(v.tolist(), [], t.tolist()); o = bpy.data.objects.new('cat', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
# the face keeps the most, the feet and the elbow that bends some
q = S.mirror(S.inside(v)); w = 1 - 0.97 * S.step(0.13, 0.06, np.linalg.norm(q - S.V(0.02, 0.72, 0.25), axis=1)); w = np.minimum(w, 1 - 0.7 * S.step(0.10, 0.06, v[:, 1])); w = np.minimum(w, np.where(v[:, 1] > 0.83, 0.5, 1)); w = np.minimum(w, 1 - 0.8 * S.step(0.13, 0.08, np.linalg.norm(v - S.V(-0.07, 0.27, 0.07), axis=1)))
g = o.vertex_groups.new(name='w')
for k in range(21): m = np.nonzero(np.round(w * 20) == k)[0]; len(m) and g.add(m.tolist(), max(0.001, k / 20), 'REPLACE')
d = o.modifiers.new('d', 'DECIMATE'); d.ratio = FACES / len(t); d.vertex_group = 'w'; d.vertex_group_factor = 1.0; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.uv.smart_project(angle_limit=1.2, island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
me = o.data; n = len(me.vertices); co = np.empty(3 * n, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); L = len(me.loops); vi = np.empty(L, np.int32); me.loops.foreach_get('vertex_index', vi); uv = np.empty(2 * L, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
key = np.c_[vi, np.round(uv * 65535)].astype(np.int64); _, first, idx = np.unique(key, axis=0, return_index=True, return_inverse=True); idx = idx.reshape(-1, 3); p, tex = co[vi[first]], uv[first]
nor = S.grad(S.sdf, p); _, length, comb = S.coat(p, nor); W = S.weights(p); top = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, top, 1); ww /= ww.sum(1, keepdims=True); wb = np.round(ww * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
ao = np.ones(len(p))        # how much sky a spot of the skin sees, from the field itself
for h in (0.02, 0.05, 0.10, 0.18): ao -= 0.30 * np.clip(h - S.sdf(p + nor * h), 0, h) / h
ao = np.clip(ao, 0.12, 1)

# the picture of the coat
pos = np.zeros((SIZE, SIZE, 3), np.float32); got = np.zeros((SIZE, SIZE), bool)
for a in idx:
    q = tex[a] * SIZE; x0, y0 = np.floor(q.min(0) - 1).astype(int).clip(0); x1, y1 = np.ceil(q.max(0) + 1).astype(int).clip(None, SIZE); X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); (ax_, ay), (bx, by), (cx, cy) = q
    den = (by - cy) * (ax_ - cx) + (cx - bx) * (ay - cy)
    if abs(den) < 1e-9: continue
    u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den; w = ((cy - ay) * (X - cx) + (ax_ - cx) * (Y - cy)) / den; r = 1 - u - w; e = -0.02; m = (u >= e) & (w >= e) & (r >= e)
    pos[Y[m].astype(int), X[m].astype(int)] = u[m][:, None] * p[a[0]] + w[m][:, None] * p[a[1]] + r[m][:, None] * p[a[2]]; got[Y[m].astype(int), X[m].astype(int)] = True
P = pos[got]; N = np.concatenate([S.grad(S.sdf, P[i:i + 100000]) for i in range(0, len(P), 100000)]); c = np.concatenate([S.coat(P[i:i + 100000], N[i:i + 100000])[0] for i in range(0, len(P), 100000)])
img = np.zeros((SIZE, SIZE, 3), np.float32); img[got] = c; near = ndimage.distance_transform_edt(~got, return_distances=False, return_indices=True); img = img[tuple(near)]
Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(f'{out}/coat.webp', quality=88, method=6)

i8 = lambda a: np.clip(np.round(a * 127), -127, 127).astype(np.int8); four = lambda a: np.c_[a, np.zeros(len(a), a.dtype)]
box = [float(x) for x in (*p.min(0), *(p.max(0) - p.min(0)))]; pq = np.round((p - box[:3]) / np.array(box[3:]) * 65535).astype(np.uint16)
arrays = {'position': four(pq), 'uv': np.round(tex.clip(0, 1) * 65535).astype(np.uint16), 'normal': four(i8(nor)), 'comb': np.c_[i8(comb), np.round(length * 127).astype(np.int8)], 'ao': four(np.c_[np.round(ao * 255), np.zeros(len(p)), np.zeros(len(p))].astype(np.uint8)), 'bone': top.astype(np.uint8), 'weight': wb.astype(np.uint8), 'index': idx.astype(np.uint16)}
assert len(p) < 65536
head = {'box': box, 'n': len(p), 'bones': S.BONES, 'at': {'neck': S.NECK.tolist(), 'spine': S.SPINE.tolist(), 'shoulder': (S.SHOULDER * S.V(-1, 1, 1)).tolist(), 'elbow': (S.ELBOW * S.V(-1, 1, 1)).tolist(), 'wrist': (S.WRIST * S.V(-1, 1, 1)).tolist(), 'eye': S.outside(S.EYE).tolist(), 'eyeR': S.EYE_R * S.BIG, 'head': [*S.HEAD.tolist(), S.BIG, *S.DROP.tolist()], 'tail': S.TAIL, 'ear': S.outside(S.V(0.074, 0.83, 0.115)).tolist()}, 'arrays': {}}
off, blob = 0, b''
for k, a in arrays.items(): b = a.tobytes(); b += b'\0' * (-len(b) % 4); head['arrays'][k] = {'type': a.dtype.name, 'at': off, 'length': int(a.size)}; blob += b; off += len(b)
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(f'{out}/cat.bin', 'wb').write(b'CAT1' + struct.pack('<I', len(j)) + j + blob)
print(len(p), 'places', len(idx), 'faces', round(got.mean() * 100), '% of the picture', os.path.getsize(f'{out}/cat.bin'), os.path.getsize(f'{out}/coat.webp'))
