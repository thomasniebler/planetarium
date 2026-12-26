"""python look.py <ship> <folder with the sheets> <out> [view ...]: pictures of a ship before anything is baked"""
import sys, importlib; sys.path.insert(0, __file__.rsplit('/', 1)[0]); import kit
name, sheets, out, *views = sys.argv[1:]; m = importlib.import_module(name); m.build(sheets); kit.whole(); kit.light()
if any(v.startswith('fly') for v in views):
    for o in kit.bpy.data.objects:
        if o.name.startswith('gear'): o.hide_render = True
V = {'hero': ((11.5, 15.5, 3.0), (-0.3, 0.2, 2.5)) if name == 'kestrel' else ((13.5, 15.5, 7.6), (-0.2, 0.6, 2.5)), 'front': ((9, 15, 5.5), (0, 0.8, 2)), 'back': ((-7, -17, 8), (0, 0, 2.2)), 'flychase': ((0, -24, 8.6), (0, 0, 2.6)), 'side': ((20, 1, 3), (0, 1, 2.3)), 'top': ((0.01, 0.5, 24), (0, 0.5, 0)), 'close': ((6, 8, 4.2), (1, 1.5, 2.4)), 'engine': ((5.5, -8.5, 4), (1.8, -2.5, 2.4))}
if 'hero' in views:      # in the evening sun on a plain
    B = kit.bpy; w = B.data.worlds['w'].node_tree; s = w.nodes.new('ShaderNodeTexSky'); s.sun_elevation = 0.30; s.sun_rotation = 0.9; s.sun_disc = False; w.links.new(s.outputs[0], w.nodes['Background'].inputs[0]); w.nodes['Background'].inputs[1].default_value = 0.11
    l = B.data.objects['sun']; l.data.energy = 4.5; l.data.color = (1, 0.80, 0.60); l.rotation_euler = kit.Vector((0.85, 0.55, 0.42)).to_track_quat('Z', 'Y').to_euler()
    n = kit.Nodes('plain'); g = n.noise(0.35); f = n.noise(7, detail=9); n.finish(n.mix(g, (0.30, 0.17, 0.10), (0.42, 0.27, 0.17)), 0.9, 0, n.add(g, n.mul(f, 0.12)), 0.35)
    me = B.data.meshes.new('ground'); S = 4000; me.from_pydata([(-S, -S, 0), (S, -S, 0), (S, S, 0), (-S, S, 0)], [], [(0, 1, 2, 3)]); me.materials.append(kit.mats['plain']); B.context.collection.objects.link(B.data.objects.new('ground', me))
for v in views: eye, look = V[v]; kit.shoot(f'{out}/{name}-{v}.jpg', eye, look, size=(1600, 900) if v == 'hero' else (1100, 620), samples=16)
print(name, sum(len(o.data.polygons) for o in kit.bpy.data.objects if o.type == 'MESH'), 'faces')
