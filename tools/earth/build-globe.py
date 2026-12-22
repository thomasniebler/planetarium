"""The globe: public/earth/colour.jpg (NASA Blue Marble) and height.bin (relief and coastline).
  npm pack three-globe && tar xzf three-globe-*.tgz        # carries NASA's picture, 4096 x 2048
  python tools/earth/build-globe.py package/example/img/earth-blue-marble.jpg package/example/img/earth-topology.png
Needs numpy, pillow and scipy. height.bin (see pack in sources.py), 2048 x 1024, equirectangular from 180 W, north up:
  1. height above the sea in m, plus 12000 (rounded more coarsely away from the coast)
  2. share of land, 0..255, from the coastlines of Natural Earth (world-atlas, 1:10 million)"""
import json, shutil, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates
from sources import mosaic, merc, pack

W, H = 2048, 1024
Z = 5
n = 2 ** Z
world = mosaic(Z, 0, n - 1, 0, n - 1)
ss = 2
lon = (np.arange(W * ss) + 0.5) / (W * ss) * 360 - 180
lat = np.clip(90 - (np.arange(H * ss) + 0.5) / (H * ss) * 180, -85, 85)   # the tiles end at 85 degrees
x, _ = merc(0, lon, Z); _, y = merc(lat, 0, Z)
yy, xx = np.meshgrid(y - 0.5, x - 0.5, indexing='ij')
h = map_coordinates(world, [yy, xx], order=1, mode='grid-wrap').reshape(H, ss, W, ss).mean((1, 3))

# coastline: TopoJSON arcs, delta-encoded
topo = json.load(open('node_modules/world-atlas/land-10m.json'))
sx, sy = topo['transform']['scale']; tx, ty = topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    p = np.cumsum(np.array(a), axis=0); arcs.append(np.stack([p[:, 0] * sx + tx, p[:, 1] * sy + ty], 1))
S = 4
im = Image.new('L', (W * S, H * S), 0); d = ImageDraw.Draw(im)
rings = []
for g in topo['objects']['land']['geometries']:
    for poly in (g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]):
        for k, ring in enumerate(poly):
            pts = np.concatenate([arcs[i] if i >= 0 else arcs[~i][::-1] for i in ring])
            rings.append((k > 0, pts))
for hole, pts in sorted(rings, key=lambda r: r[0]):
    a = np.degrees(np.unwrap(np.radians(pts[:, 0]))); b = pts[:, 1]          # rings go on across the date line
    if abs(a[-1] - a[0]) > 300: a, b = np.r_[a, a[-1], a[0]], np.r_[b, -90, -90]   # Antarctica goes all the way round
    for turn in (-360, 0, 360):
        d.polygon(list(zip((a + turn + 180) / 360 * W * S, (90 - b) / 180 * H * S)), fill=0 if hole else 255)
land = np.asarray(im, np.float32).reshape(H, S, W, S).mean((1, 3))

# The tiles give the rock under the ice sheets. The surface of the ice comes from NASA's grey relief map (second argument,
# earth-topology.png in the same package), whose scale follows from the land elsewhere.
topo8 = np.asarray(Image.open(sys.argv[2]).convert('L').resize((W, H)), np.float32)
la, lo = np.meshgrid(90 - (np.arange(H) + 0.5) / H * 180, (np.arange(W) + 0.5) / W * 360 - 180, indexing='ij')
ref = (abs(la) < 55) & (land > 250) & (h > 500)
k = np.median(h[ref] / np.maximum(topo8[ref], 1))
sheet = ((la < -62) | ((la > 59.5) & (lo > -73) & (lo < -11) & ~((la < 67.5) & (lo > -26)))) & (land > 60)
h = np.where(sheet, np.maximum(h, topo8 * k), h)
print('one step of the grey map: %.1f m, highest ice %.0f m' % (k, h[sheet].max()))

step = np.where(h > 0, np.clip(h * 0.01, 1, 20), np.clip(-h * 0.03, 2, 100))
pack('public/earth/height.bin', np.round(np.round(h / step) * step) + 12000, np.round(land))
shutil.copy(sys.argv[1], 'public/earth/colour.jpg')
print(h.min(), h.max(), land.mean() / 255)
