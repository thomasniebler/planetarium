"""How the land round Würzburg is used, with its trees, hedges and vineyards, from Overture Maps (AWS open data) into a folder:
python fetch-land.py OUTDIR"""
import os, sys
from concurrent.futures import ThreadPoolExecutor
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

LAT, LON, KM = 49.79, 9.93, (-34.2, 8.2, -8.2, 27.2)      # west, east, south, north of the place's middle: its square and the wide country
proxy = os.environ.get('HTTPS_PROXY')
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': proxy} if proxy else {}))
box = lambda k: ds.field('bbox', k)
x0, x1, y0, y1 = LON + KM[0] / 71.8, LON + KM[1] / 71.8, LAT + KM[2] / 111.2, LAT + KM[3] / 111.2


def fetch(kind):
    d = ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme=base/type={kind}/', filesystem=s3, format='parquet')
    t = d.to_table(filter=(box('xmin') < x1) & (box('xmax') > x0) & (box('ymin') < y1) & (box('ymax') > y0), columns=['id', 'geometry', 'class', 'source_tags'])
    pq.write_table(t, f'{sys.argv[1]}/{kind}.parquet')


with ThreadPoolExecutor(3) as ex: list(ex.map(fetch, ('land_use', 'land', 'infrastructure')))
