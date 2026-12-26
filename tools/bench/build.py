"""The bench at the end of time: public/bench/bench.glb and the paving under it, from scans and models by Poly Haven (CC0).

    python3 tools/bench/build.py [cache folder]        needs Pillow with WebP, fetches about 9 MB from polyhaven.org

modular_street_seating (Stuart Attenborrow) is a kit: what makes one bench of it is picked out below and merged by material.
street_lamp_01 (Josh Dean) comes along in the same file, as nodes of its own. The page only ever sees the result.
"""
import json, math, os, struct, sys, urllib.request
from io import BytesIO
from PIL import Image

CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/polyhaven'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'bench')
AGENT = {'User-Agent': 'Mozilla/5.0 (asset build script)'}


def fetch(url, name):
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT)) as r, open(path, 'wb') as f:
            f.write(r.read())
    return path


def listing(asset):
    return json.load(open(fetch(f'https://api.polyhaven.com/files/{asset}', f'{asset}.json')))


def model(asset):
    f = listing(asset)['gltf']['1k']['gltf']
    path = fetch(f['url'], f'{asset}/{asset}.gltf')
    for name, inc in f['include'].items():
        fetch(inc['url'], f'{asset}/{name}')
    g = json.load(open(path))
    g['folder'] = os.path.dirname(path)
    g['data'] = [open(os.path.join(g['folder'], b['uri']), 'rb').read() for b in g['buffers']]
    return g


def read(g, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    code, size = {5121: ('B', 1), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}[a['componentType']]
    start, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or n * size
    d = g['data'][v['buffer']]
    return [struct.unpack_from(f'<{n}{code}', d, start + k * step) for k in range(a['count'])]


def turn(q, p):
    x, y, z, w = q; a, b, c = p
    tx, ty, tz = 2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)
    return (a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx)


# [node, turned about the vertical, shift]. The kit's bench runs from x = -2.32 to 0 and faces +z; ours stands in the middle and faces -z
BENCH = [['crossbar'], ['legs_single'], ['legs_single', True, (-2.32, 0, 0)], ['suspended_support_01'], ['back_support_r'], ['back_support_l'],
         ['arm_rest_01'], ['arm_rest_01', True, (-2.32, 0, 0)], ['seat'], ['seat_back']]
# file, longest side of its pictures
SIZE = {'timber': 1024, 'supports': 512, 'armrests': 512, 'lamp': 1024, 'glass': 0, 'bulb': 0}

buf, views, access, meshes, nodes, materials, images, textures = bytearray(), [], [], [], [], [], [], []


def view(data, target=None):
    while len(buf) % 4: buf.append(0)
    views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data), **({'target': target} if target else {})})
    buf.extend(data)
    return len(views) - 1


def picture(path, size, quality):
    im = Image.open(path).convert('RGB')
    if im.width > size: im = im.resize((size, size), Image.LANCZOS)
    b = BytesIO(); im.save(b, 'WEBP', quality=quality, method=6)
    images.append({'bufferView': view(b.getvalue()), 'mimeType': 'image/webp'})
    textures.append({'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}})
    return {'index': len(textures) - 1}


def emit(name, g, mat, tris, pos, nor, uv):
    m = {'name': name}
    if SIZE[name]:
        pbr = g['materials'][mat]['pbrMetallicRoughness']
        src = lambda t: os.path.join(g['folder'], g['images'][g['textures'][t['index']]['source']]['uri'])
        s = SIZE[name]; arm = picture(src(pbr['metallicRoughnessTexture']), s, 80)
        m |= {'pbrMetallicRoughness': {'baseColorTexture': picture(src(pbr['baseColorTexture']), s, 84), 'metallicRoughnessTexture': arm},
              'normalTexture': picture(src(g['materials'][mat]['normalTexture']), s, 86), 'occlusionTexture': arm}
    materials.append(m)
    a = {}
    def put(key, data, kind, comp, **more):
        access.append({'bufferView': view(data, 34962), 'componentType': comp, 'count': len(pos), 'type': kind, **more}); a[key] = len(access) - 1
    put('POSITION', b''.join(struct.pack('<3f', *p) for p in pos), 'VEC3', 5126, min=[min(p[k] for p in pos) for k in range(3)], max=[max(p[k] for p in pos) for k in range(3)])
    put('NORMAL', b''.join(struct.pack('<4b', *(round(127 * c) for c in n), 0) for n in nor), 'VEC3', 5120, normalized=True)
    views[-1]['byteStride'] = 4
    put('TEXCOORD_0', b''.join(struct.pack('<2f', *t) for t in uv), 'VEC2', 5126)
    wide = len(pos) > 65535
    access.append({'bufferView': view(struct.pack(f'<{len(tris)}{"I" if wide else "H"}', *tris), 34963), 'componentType': 5125 if wide else 5123, 'count': len(tris), 'type': 'SCALAR'})
    meshes.append({'primitives': [{'attributes': a, 'indices': len(access) - 1, 'material': len(materials) - 1}]})
    nodes.append({'name': name, 'mesh': len(meshes) - 1})


def collect(g, pieces, name_of):
    parts = {}
    byname = {n['name']: n for n in g['nodes']}
    for piece in pieces:
        node, about, shift = byname[piece[0]], len(piece) > 1 and piece[1], piece[2] if len(piece) > 2 else (0, 0, 0)
        q, t = node.get('rotation', (0, 0, 0, 1)), node.get('translation', (0, 0, 0))
        def way(p, move=True):
            p = turn(q, p)
            if move: p = tuple(p[k] + t[k] for k in range(3))
            if about: p = (-p[0], p[1], -p[2])
            if move: p = tuple(p[k] + shift[k] for k in range(3))
            return p
        for prim in g['meshes'][node['mesh']]['primitives']:
            tris, pos, nor, uv = parts.setdefault(prim['material'], ([], [], [], []))
            base = len(pos); at = prim['attributes']
            pos += [way(p) for p in read(g, at['POSITION'])]; nor += [way(n, False) for n in read(g, at['NORMAL'])]; uv += read(g, at['TEXCOORD_0'])
            tris += [base + i[0] for i in read(g, prim['indices'])]
    for mat, (tris, pos, nor, uv) in parts.items():
        name = name_of(g['materials'][mat]['name'])
        if name in ('timber', 'supports', 'armrests'):      # to the middle, facing -z
            pos = [(-(p[0] + 1.16), p[1], -p[2]) for p in pos]; nor = [(-n[0], n[1], -n[2]) for n in nor]
        emit(name, g, mat, tris, pos, nor, uv)


collect(model('modular_street_seating'), BENCH, lambda s: s.split('_')[-1])
collect(model('street_lamp_01'), [['street_lamp_01']], lambda s: {'glass': 'glass', 'bulb': 'bulb'}.get(s.split('_')[-1], 'lamp'))
while len(buf) % 4: buf.append(0)
doc = json.dumps({'asset': {'version': '2.0', 'generator': 'tools/bench/build.py', 'copyright': 'CC0, Poly Haven'}, 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'],
                  'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
                  'materials': materials, 'textures': textures, 'images': images, 'accessors': access, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}, separators=(',', ':')).encode()
doc += b' ' * (-len(doc) % 4)
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'bench.glb'), 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(doc) + len(buf)) + struct.pack('<I4s', len(doc), b'JSON') + doc + struct.pack('<I4s', len(buf), b'BIN\0') + buf)

# the paving on top, the rock it was torn out of below
for asset, short, size in (('cobblestone_floor_08', 'paving', 1024), ('rock_face_03', 'rock', 512)):
    f = listing(asset)
    for key, ending, quality in (('Diffuse', '', 80), ('nor_gl', '-n', 84), ('arm', '-arm', 76)):
        im = Image.open(fetch(f[key]['1k']['jpg']['url'], f'{asset}-{key}.jpg')).convert('RGB')
        im.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, f'{short}{ending}.webp'), quality=quality, method=6)
for name in sorted(os.listdir(OUT)): print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, 'kB')
