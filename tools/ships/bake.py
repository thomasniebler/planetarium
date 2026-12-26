"""python bake.py <ship> <folder with the sheets> <out> [size]: paints everything that kit.py's materials say into one set of
pictures (colour, normal, orm = hidden corners / roughness / metal) and writes the shape beside them.
<ship>.bin: "SHIP", length of the header, header (JSON), then the arrays. Only the right half is in it (src/surface/gliders.js mirrors it).
Axes as in three.js: x right, y up, the nose at -z; metres; the feet stand on y = 0."""
import sys, math, json, struct, importlib, time; sys.path.insert(0, __file__.rsplit('/', 1)[0]); import kit, numpy as np
name, sheets, out, *rest = sys.argv[1:]; SIZE = int(rest[0]) if rest else 2048; bpy = kit.bpy; T0 = time.time()
def say(*a): print(f'{time.time() - T0:.0f}s', name, *a, flush=True)
m = importlib.import_module(name); m.build(sheets); kit.whole(); kind = lambda o: o.data.materials[0]['kind']
for o in kit.parts:
    for key, v in (('gear', o.name.startswith('gear')), ('twin', bool(o['twin']))): a = o.data.attributes.new(key, 'INT', 'FACE'); a.data.foreach_set('value', np.full(len(o.data.polygons), int(v), np.int32))
def join(objs, nm):
    for o in bpy.data.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = nm; return o
groups = {}
for o in kit.parts: groups.setdefault('solid' if kind(o) == 'solid' else o.data.materials[0].name, []).append(o)
groups = {k: join(v, 'all_' + k) for k, v in groups.items()}; body = groups['solid']; me = body.data
# -- a place for every face in the picture
uv = me.uv_layers.new(name='bake'); me.uv_layers.active = uv; uv.active_render = True
for o in bpy.data.objects: o.select_set(False)
body.select_set(True); bpy.context.view_layer.objects.active = body; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0015, area_weight=0.0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
# machinery and whatever has one colour gets fewer pixels, the painted hull more
fine = [M.name in getattr(m, 'FINE', ('bone', 'teal', 'rust', 'grey', 'pearl')) for M in me.materials]; a = np.empty(2 * len(me.loops), np.float32); L = me.uv_layers['bake'].data; L.foreach_get('uv', a); a = a.reshape(-1, 2)
for p in me.polygons:
    if not fine[p.material_index]: a[p.loop_start:p.loop_start + p.loop_total] *= 0.42
L.foreach_set('uv', a.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=0.0012, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
L = me.uv_layers['bake'].data; L.foreach_get('uv', a := np.empty(2 * len(me.loops), np.float32)); a = a.reshape(-1, 2); got, room = 0, 0
for p in me.polygons:
    if fine[p.material_index]: q = a[p.loop_start:p.loop_start + p.loop_total]; n = np.roll(q, -1, 0); got += abs((q[:, 0] * n[:, 1] - n[:, 0] * q[:, 1]).sum()) / 2; room += p.area
say('unwrapped', len(me.polygons), 'faces, the hull', round(100 * got), '% of the picture,', round(SIZE * math.sqrt(got / room)), 'pixels per metre')
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.render.bake.margin = 10; s.render.bake.margin_type = 'EXTEND'; s.render.bake.use_selected_to_active = False
def picture(nm, colour=False):
    i = bpy.data.images.new(nm, SIZE, SIZE, float_buffer=False, is_data=not colour)
    for M in me.materials: t = M.node_tree; n = t.nodes.get('to') or t.nodes.new('ShaderNodeTexImage'); n.name = 'to'; n.image = i; t.nodes.active = n
    return i
def bake(nm, what, samples):
    """what(ends) → the socket or number to paint, or None: normals"""
    i = picture(nm, nm == 'colour'); s.cycles.samples = samples; s.cycles.use_denoising = False
    if what is None:      # (only the relief: the colours take most of the time and do not matter here)
        for n, colour, rough, metal, b, o in kit.ENDS.values():
            for l in [l for i in b.inputs if i.name != 'Normal' for l in i.links]: n.t.links.remove(l)
        bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
        for n, colour, rough, metal, b, o in kit.ENDS.values(): n.put(b.inputs['Base Color'], colour); n.put(b.inputs['Roughness'], rough); n.put(b.inputs['Metallic'], metal)
    elif what == 'AO': bpy.ops.object.bake(type='AO')
    else:
        for n, *_ in kit.ENDS.values():
            e = n.N.get('paint') or n.N.new('ShaderNodeEmission'); e.name = 'paint'; v = what(kit.ENDS[n.m.name]); o = kit.ENDS[n.m.name][5]
            for l in list(e.inputs[0].links): n.t.links.remove(l)
            if hasattr(v, 'is_output'): n.t.links.new(v, e.inputs[0])
            else: e.inputs[0].default_value = (*(v if isinstance(v, tuple) else (v,) * 3), 1)
            n.t.links.new(e.outputs[0], o.inputs[0])
        bpy.ops.object.bake(type='EMIT')
        for n, *_, b, o in kit.ENDS.values(): n.t.links.new(b.outputs[0], o.inputs[0])
    a = np.empty(SIZE * SIZE * 4, np.float32); i.pixels.foreach_get(a); say('baked', nm); return np.clip(a.reshape(SIZE, SIZE, 4)[::-1, :, :3], 0, 1)
from PIL import Image
pic = lambda a: Image.fromarray((a * 255 + 0.5).astype(np.uint8))
both = lambda e: e[0].node('ShaderNodeCombineColor', _0=0.0, _1=e[2], _2=e[3])
if '--shape' not in rest:
    pic(bake('normal', None, 16)).save(f'{out}/{name}-normal.png'); pic(bake('colour', lambda e: e[1], 8)).save(f'{out}/{name}-colour.png')
    a = bake('orm', both, 6); a[..., 0] = bake('ao', 'AO', 32)[..., 0]; pic(a).save(f'{out}/{name}-orm.png')
# -- the shape
head, blob = {'name': name, 'parts': []}, bytearray()
def put(a): 
    while len(blob) % 4: blob.append(0)
    at = len(blob); blob.extend(a.tobytes()); return at
for k, o in groups.items():
    d = o.data; d.calc_loop_triangles(); n = len(d.loop_triangles); L = np.empty(3 * n, np.int32); d.loop_triangles.foreach_get('loops', L); P = np.empty(n, np.int32); d.loop_triangles.foreach_get('polygon_index', P)
    vi = np.empty(len(d.loops), np.int32); d.loops.foreach_get('vertex_index', vi); co = np.empty(3 * len(d.vertices), np.float32); d.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi[L]]
    no = np.empty(3 * len(d.loops), np.float32); d.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)[L]; t = np.zeros((3 * n, 2), np.float32)
    if k == 'solid': u = np.empty(2 * len(d.loops), np.float32); d.uv_layers['bake'].data.foreach_get('uv', u); t = u.reshape(-1, 2)[L]; t[:, 1] = 1 - t[:, 1]
    at = lambda key: (lambda a: (d.attributes[key].data.foreach_get('value', a), a)[1])(np.empty(len(d.polygons), np.int32))[P]
    turn = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1); co, no = turn(co), turn(no); q = np.zeros((3 * n, 8), np.int16); q[:, :3] = np.round(co * 2000); q[:, 3:6] = np.round(no * 32767); q[:, 6:] = (np.round(np.clip(t, 0, 1) * 65535).astype(np.uint16)).view(np.int16)
    for gear in (0, 1):
        for twin in (0, 1):
            on = np.repeat((at('gear') == gear) & (at('twin') == twin), 3)
            if not on.any(): continue
            V, I = np.unique(q[on], axis=0, return_inverse=True); I = I.reshape(-1).astype(np.uint32); mat = d.materials[0]
            head['parts'].append({'kind': 'solid' if k == 'solid' else kind(o), 'name': k, 'gear': gear, 'twin': twin, 'colour': list(mat['colour']) if kind(o) == 'lamp' else None, 'verts': len(V), 'count': len(I), 'at': put(V), 'index': put(I)}); say(k, 'gear' * gear, 'twin' * twin, len(V), 'corners', len(I) // 3, 'triangles')
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open(f'{out}/{name}.bin', 'wb').write(b'SHIP' + struct.pack('<I', len(j)) + j + bytes(blob)); say('done')
