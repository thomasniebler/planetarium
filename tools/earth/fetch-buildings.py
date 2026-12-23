"""Building footprints round Würzburg from Overture Maps (AWS open data) into a parquet file: python fetch-buildings.py OUT [lat lon [km]]"""
import os, sys
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

LAT, LON = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (49.79, 9.93)
REACH = float(sys.argv[4]) if len(sys.argv) > 4 else 8.5      # km
proxy = os.environ.get('HTTPS_PROXY')
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': proxy} if proxy else {}))
d = ds.dataset('overturemaps-us-west-2/release/2026-12-16.0/theme=buildings/type=building/', filesystem=s3, format='parquet')
box = lambda k: ds.field('bbox', k)
dy = REACH / 111.2; dx = dy / 0.645
q = (box('xmin') < LON + dx) & (box('xmax') > LON - dx) & (box('ymin') < LAT + dy) & (box('ymax') > LAT - dy)
pq.write_table(d.to_table(columns=['geometry', 'height', 'num_floors', 'class', 'roof_shape'], filter=q), sys.argv[1])
