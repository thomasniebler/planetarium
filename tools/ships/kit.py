"""What the ships are made of. Metres; x to the right, y ahead, z up; the ground is z = 0. Every part is built on the
right (x >= 0) and mirrored. Each part carries a map "plates" in metres, for the painted sheets (sheet.py)."""
import math, bpy, bmesh, numpy as np
from mathutils import Matrix, Vector

parts, mats = [], {}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); parts.clear(); mats.clear()

def part(verts, faces, uvs, mat, smooth=35, twin=True, name='part', more=None):
    """uvs: one pair per corner of each face. twin: mirrored to the left"""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); L = me.uv_layers.new(name='plates')
    k = 0
    for f in uvs:
        for q in f: L.data[k].uv = q; k += 1
    for layer, faces2 in (more or {}).items():      # (now: what follows may turn faces round, and their corners with them)
        X = me.uv_layers.new(name=layer); k = 0
        for f in faces2:
            for q in f: X.data[k].uv = q; k += 1
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mats[mat])
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    a = math.radians(smooth)
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > a)
    bm.to_mesh(me); bm.free(); o['twin'] = twin; parts.append(o); return o

def outside(o):
    """normals of an open half shell: away from the middle line of the part"""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts); c.x = 0
    s = sum((f.calc_center_median() - c).dot(f.normal) * f.calc_area() for f in bm.faces)
    if s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); return o

def loft(rings, mat, closed=True, caps=(True, True), smooth=35, shift=(0, 0), **kw):
    """rings: outlines with the same number of points, one behind the other"""
    R = [np.array(r, float) for r in rings]; n = len(R[0]); m = n if closed else n - 1; V = [p for r in R for p in r]; F, U = [], []
    arc = []; 
    for r in R:
        s = [0.0]
        for i in range(m): s.append(s[-1] + float(np.linalg.norm(r[(i + 1) % n] - r[i])))
        arc.append(s)
    way = [0.0]
    for a, b in zip(R, R[1:]): way.append(way[-1] + float(np.mean(np.linalg.norm(b - a, axis=1))))
    for j in range(len(R) - 1):
        for i in range(m):
            q = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]; F.append([a * n + b % n for a, b in q]); U.append([(arc[a][b] + shift[0], way[a] + shift[1]) for a, b in q])
    for end, on in zip((0, len(R) - 1), caps):
        if on: F.append([end * n + i for i in range(n)]); U.append([(p[0] + shift[0], p[2] + shift[1]) for p in R[end]])
    return outside(part(V, F, U, mat, smooth, **kw)) if not closed else part(V, F, U, mat, smooth, **kw)

def lathe(prof, at, mat, n=48, axis='y', caps=(True, True), smooth=35, **kw):
    """prof: [(radius, along)]"""
    ring = lambda r, a: [(at[0] + r * math.cos(t), at[1] + a, at[2] + r * math.sin(t)) if axis == 'y' else (at[0] + r * math.cos(t), at[1] + r * math.sin(t), at[2] + a) for t in (2 * math.pi * i / n for i in range(n))]
    return loft([ring(max(r, 1e-3), a) for r, a in prof], mat, caps=caps, smooth=smooth, **kw)

def box(c, s, mat, turn=None, taper=1.0, **kw):
    x, y, z = (v / 2 for v in s); k = taper
    lo, hi = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z)], [(-x * k, -y * k, z), (x * k, -y * k, z), (x * k, y * k, z), (-x * k, y * k, z)]
    M = turn or Matrix(); T = lambda p: tuple(M @ Vector(p) + Vector(c)); return loft([[T(p) for p in lo], [T(p) for p in hi]], mat, smooth=20, **kw)

def tube(path, r, mat, n=10, **kw):
    """a pipe along points, its bends rounded"""
    P = [Vector(p) for p in path]; Q = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        d = min((b - a).length, (c - b).length, 5 * r) * 0.45; s, e = b + (a - b).normalized() * d, b + (c - b).normalized() * d; Q += [s.lerp(b, t).lerp(b.lerp(e, t), t) for t in (0, 0.25, 0.5, 0.75, 1)]
    Q.append(P[-1]); rings, side = [], None
    for i, p in enumerate(Q):
        t = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized()
        side = (side - t * side.dot(t)).normalized() if side else t.orthogonal().normalized(); up = t.cross(side); rings.append([tuple(p + (side * math.cos(a) + up * math.sin(a)) * r) for a in (2 * math.pi * k / n for k in range(n))])
    return loft(rings, mat, smooth=60, **kw)

def foil(at, chord, thick, n=14, lean=0.0, twist=0.0, sharp=1.0, camber=0.0):
    """a wing's section: at = its leading edge, chord backwards (-y), thick in z, lean: turned about y (0: flat, 90: upright)"""
    out = []; t = [0.5 - 0.5 * math.cos(math.pi * i / n) for i in range(n + 1)]
    h = lambda s: thick / 0.2 * (0.2969 * math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1036 * s ** 4) * chord
    pts = [(s, h(s) + camber * chord * 4 * s * (1 - s)) for s in t] + [(s, -h(s) * sharp + camber * chord * 4 * s * (1 - s)) for s in reversed(t[1:-1])]
    c, w = math.cos(lean), math.sin(lean)
    for s, z in pts: y = -s * chord; z += y * math.tan(twist); out.append((at[0] - z * w, at[1] + y, at[2] + z * c))
    return out

def greeble(R, frame, w, h, count, tall, mat='metal', pipes=4):
    """technical odds and ends on a rectangle. frame: Matrix whose x and y span it, z outwards"""
    for _ in range(count):
        a, b = R.uniform(0.06, 0.34) * w ** 0.5, R.uniform(0.06, 0.4) * h ** 0.5; c = (R.uniform(-w / 2 + a / 2, w / 2 - a / 2), R.uniform(-h / 2 + b / 2, h / 2 - b / 2)); t = tall * R.uniform(0.25, 1)
        M = frame @ Matrix.Translation((c[0], c[1], t / 2)); k = R.random()
        if k < 0.72: box(M.translation, (a, b, t), mat if R.random() < 0.75 else 'dark', turn=M.to_3x3().to_4x4(), taper=R.choice([1, 0.9, 0.8]))
        else:
            r = min(a, b) / 2; u, v, n = (M.to_3x3() @ Vector(q) for q in ((1, 0, 0), (0, 1, 0), (0, 0, 1))); o = M.translation - n * t / 2
            loft([[tuple(o + n * z + (u * math.cos(f) + v * math.sin(f)) * q) for f in (2 * math.pi * i / 18 for i in range(18))] for q, z in ((r, 0), (r, t * .7), (r * .8, t * .75), (r * .8, t))], mat)
    for i in range(pipes):
        x = R.uniform(-w / 2, w / 2) * 0.92; e = R.uniform(-0.25, 0.25) * w; z = tall * R.uniform(0.4, 0.95); y = [-h / 2, R.uniform(-h / 4, 0), R.uniform(0, h / 4), h / 2]; x2 = max(-w / 2, min(w / 2, x + e))
        tube([frame @ Vector(p) for p in ((x, y[0], z), (x, y[1], z), (x2, y[2], z), (x2, y[3], z))], R.uniform(0.012, 0.03), 'raw' if R.random() < 0.5 else 'dark', n=8)

# ---- materials -------------------------------------------------------------------------------------------------------
class Nodes:
    """a few words for wiring nodes. Everything is a socket or a number."""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.N = s.t.nodes; mats[name] = s.m
    def put(s, sock, v):
        if v is None: return
        if hasattr(v, 'is_output'): s.t.links.new(v, sock)
        else: sock.default_value = (*v, 1) if isinstance(v, (tuple, list)) and len(v) == 3 and len(sock.default_value) == 4 else v
    def node(s, kind, out=0, props=None, **ins):
        n = s.N.new(kind)
        for k, v in (props or {}).items(): setattr(n, k, v)
        for k, v in ins.items(): s.put(n.inputs[int(k[1:])] if k[0] == '_' and k[1:].isdigit() else n.inputs[k.replace('_', ' ')], v)
        return n.outputs[out]
    def math(s, op, a, b=0.0, c=0.0): return s.node('ShaderNodeMath', props={'operation': op}, _0=a, _1=b, _2=c)
    def add(s, a, b): return s.math('ADD', a, b)
    def mul(s, a, b): return s.math('MULTIPLY', a, b)
    def step(s, x, lo, hi): return s.node('ShaderNodeMapRange', props={'interpolation_type': 'SMOOTHSTEP'}, Value=x, From_Min=lo, From_Max=hi)
    def mix(s, k, a, b, how='MIX'):
        n = s.N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = how; s.put(n.inputs[0], k); s.put(n.inputs[6], a); s.put(n.inputs[7], b); return n.outputs[2]
    def lerp(s, k, a, b): return s.node('ShaderNodeMix', props={'data_type': 'FLOAT'}, _0=k, _2=a, _3=b)
    def noise(s, scale, stretch=(1, 1, 1), detail=6, rough=0.6, add=0.0):
        return s.node('ShaderNodeTexNoise', Vector=s.node('ShaderNodeVectorMath', props={'operation': 'MULTIPLY_ADD'}, _0=s.place(), _1=stretch, _2=(add, add, add)), Scale=scale, Detail=detail, Roughness=rough)
    def place(s):
        """where it is on the ship, the same on both sides"""
        if not hasattr(s, 'at'): s.at = s.node('ShaderNodeVectorMath', props={'operation': 'ABSOLUTE'}, _0=s.node('ShaderNodeNewGeometry')); a = s.node('ShaderNodeNewGeometry'); q = s.N.new('ShaderNodeSeparateXYZ'); s.put(q.inputs[0], a); x = s.math('ABSOLUTE', q.outputs[0]); s.at = s.node('ShaderNodeCombineXYZ', _0=x, _1=q.outputs[1], _2=q.outputs[2]); s.X, s.Y, s.Z = x, q.outputs[1], q.outputs[2]
        return s.at
    def sheet(s, path, scale=1 / 8):
        img = bpy.data.images.load(path, check_existing=True); img.colorspace_settings.name = 'Non-Color'
        uv = s.node('ShaderNodeVectorMath', props={'operation': 'SCALE'}, _0=s.node('ShaderNodeUVMap', props={'uv_map': 'plates'}), Scale=scale); q = s.N.new('ShaderNodeSeparateColor'); s.put(q.inputs[0], s.node('ShaderNodeTexImage', props={'image': img, 'interpolation': 'Cubic'}, Vector=uv)); return q.outputs
    def edges(s, r=0.02):
        """1 on convex edges and in corners"""
        g = s.node('ShaderNodeNewGeometry', 1); return s.math('SUBTRACT', 1, s.node('ShaderNodeVectorMath', 1, {'operation': 'DOT_PRODUCT'}, _0=g, _1=s.node('ShaderNodeBevel', props={'samples': 8}, Radius=r)))
    def hidden(s, d=0.8): return s.math('SUBTRACT', 1, s.node('ShaderNodeAmbientOcclusion', 1, {'samples': 12}, Distance=d))
    def finish(s, colour, rough, metal, height=None, deep=0.01, round=0.012, coat=0.0):
        nrm = s.node('ShaderNodeBevel', props={'samples': 6}, Radius=round)
        if height is not None: nrm = s.node('ShaderNodeBump', Height=height, Strength=1.0, Distance=deep, Normal=nrm)
        b = s.N.new('ShaderNodeBsdfPrincipled'); s.put(b.inputs['Base Color'], colour); s.put(b.inputs['Roughness'], rough); s.put(b.inputs['Metallic'], metal); s.put(b.inputs['Normal'], nrm); s.put(b.inputs['Coat Weight'], coat)
        o = s.N.new('ShaderNodeOutputMaterial'); s.t.links.new(b.outputs[0], o.inputs[0]); s.m['ends'] = 1; s.ends = (colour, rough, metal); s.m['kind'] = 'solid'; ENDS[s.m.name] = (s, colour, rough, metal, b, o); return s.m

ENDS = {}

def plain(name, colour, rough, metal, worn=0.35):
    n = Nodes(name); e = n.step(n.edges(0.012), 0.02, 0.25); w = n.noise(3.1); d = n.hidden(0.35)
    c = n.mix(n.mul(e, worn), n.mix(n.mul(w, 0.5), colour, tuple(v * 0.55 for v in colour)), tuple(min(1, v * 1.5 + 0.18) for v in colour)); c = n.mix(n.mul(d, 0.75), c, (0.02, 0.016, 0.012))
    return n.finish(c, n.add(rough - 0.12, n.mul(w, 0.25)), metal, n.noise(60, detail=2), 0.0006)

def lamp(name, colour, power):
    n = Nodes(name); o = n.N.new('ShaderNodeOutputMaterial'); n.t.links.new(n.node('ShaderNodeEmission', Color=colour, Strength=power), o.inputs[0]); n.m['kind'] = 'lamp'; n.m['colour'] = [*colour]; return n.m

def glass(name, tint=(0.02, 0.03, 0.035)):
    n = Nodes(name); b = n.N.new('ShaderNodeBsdfPrincipled'); n.put(b.inputs['Base Color'], tint); n.put(b.inputs['Roughness'], 0.04); n.put(b.inputs['Metallic'], 0.3); n.put(b.inputs['Coat Weight'], 1.0); o = n.N.new('ShaderNodeOutputMaterial'); n.t.links.new(b.outputs[0], o.inputs[0]); n.m['kind'] = 'glass'; return n.m

# ---- putting it together -----------------------------------------------------------------------------------------------
def whole(only=None):
    """all parts, mirrored: one object per kind of material"""
    out = []
    for o in list(parts):
        if o['twin']:
            c = o.copy(); c.data = o.data.copy(); c.name = o.name + '_left'; bpy.context.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data)
            for v in bm.verts: v.co.x *= -1
            bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(c.data); bm.free(); c['left'] = True; out.append(c)
        out.append(o)
    return out

def light(sky=1.0, sun=4.0, at=(0.9, 0.2, 0.8)):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; T = w.node_tree; g = T.nodes.new('ShaderNodeTexGradient'); c = T.nodes.new('ShaderNodeTexCoord'); m = T.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value = (0, math.radians(90), 0)
    r = T.nodes.new('ShaderNodeValToRGB'); E = r.color_ramp.elements; E[0].position = 0.42; E[0].color = (0.05, 0.045, 0.04, 1); E[1].position = 1; E[1].color = (0.12, 0.25, 0.5, 1); x = E.new(0.5); x.color = (0.75, 0.8, 0.85, 1)
    s = T.nodes.new('ShaderNodeSeparateXYZ'); T.links.new(c.outputs['Generated'], s.inputs[0]); k = T.nodes.new('ShaderNodeMapRange'); k.inputs['From Min'].default_value = -1; T.links.new(s.outputs[2], k.inputs[0]); T.links.new(k.outputs[0], r.inputs[0]); T.links.new(r.outputs[0], T.nodes['Background'].inputs[0]); T.nodes['Background'].inputs[1].default_value = sky
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = sun; l.data.angle = 0.02; l.rotation_euler = Vector(at).to_track_quat('Z', 'Y').to_euler(); bpy.context.collection.objects.link(l)

def shoot(path, eye, look=(0, 0, 2), fov=40, size=(960, 540), samples=24):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'AgX'
    c = bpy.data.objects.get('cam')
    if not c: c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(c); s.camera = c
    c.data.angle = math.radians(fov); c.location = eye; c.rotation_euler = (Vector(eye) - Vector(look)).to_track_quat('Z', 'Y').to_euler(); s.render.image_settings.file_format = 'JPEG'; s.render.filepath = path; bpy.ops.render.render(write_still=True)
