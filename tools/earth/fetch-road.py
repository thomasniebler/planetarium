"""The Grossglockner High Alpine Road from Overture Maps (OpenStreetMap) as lines of longitudes and latitudes:
  python tools/earth/fetch-road.py road.json"""
import json, os, sys
import pyarrow.dataset as ds, pyarrow.fs as fs, shapely

LAT, LON = 47.08, 12.77
proxy = os.environ.get('HTTPS_PROXY')
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': proxy} if proxy else {}))
d = ds.dataset('overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment/', filesystem=s3, format='parquet')
box = lambda k: ds.field('bbox', k)
dy = 8.2 / 111.2; dx = dy / 0.681
q = (box('xmin') < LON + dx) & (box('xmax') > LON - dx) & (box('ymin') < LAT + dy) & (box('ymax') > LAT - dy)
t = d.to_table(columns=['geometry', 'class', 'names'], filter=q).to_pylist()
out = [{'class': r['class'], 'name': (r['names'] or {}).get('primary'), 'line': [list(p) for p in shapely.from_wkb(r['geometry']).coords]}
       for r in t if r['class'] in ('primary', 'secondary', 'tertiary', 'unclassified')]
json.dump(out, open(sys.argv[1], 'w')); print(len(t), 'segments,', len(out), 'roads')
