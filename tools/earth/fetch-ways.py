"""Streets, railways, the river's course, lamps, benches and the names of the towns round Würzburg from Overture Maps (AWS open data) into a folder:
python fetch-ways.py OUTDIR [lat lon [km]]"""
import os, sys
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

LAT, LON = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (49.79, 9.93)
REACH = float(sys.argv[4]) if len(sys.argv) > 4 else 8.5      # km
proxy = os.environ.get('HTTPS_PROXY')
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': proxy} if proxy else {}))
box = lambda k: ds.field('bbox', k)
dy = REACH / 111.2; dx = dy / 0.645
q = (box('xmin') < LON + dx) & (box('xmax') > LON - dx) & (box('ymin') < LAT + dy) & (box('ymax') > LAT - dy)
for theme, kind in (('transportation', 'segment'), ('base', 'water'), ('base', 'infrastructure'), ('divisions', 'division')):
    d = ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={theme}/type={kind}/', filesystem=s3, format='parquet')
    pq.write_table(d.to_table(filter=q), f'{sys.argv[1]}/{kind}.parquet')
