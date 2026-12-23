"""Shared by build-place.py and build-mountains.py: maps resampled onto flat squares centred on a place, at = (lat, lon).
x points east, rows run from north to south, metres on the ground (azimuthal equidistant)."""
import math, os
import numpy as np
import rasterio
from rasterio.warp import transform
from rasterio.windows import from_bounds
from scipy.ndimage import map_coordinates
from sources import mosaic, merc

R = 6371000.0
WC = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}_Map.tif'
os.environ['GDAL_DISABLE_READDIR_ON_OPEN'] = 'EMPTY_DIR'


def grid(at, half, n, mid=(0, 0)):
    """Latitude and longitude of the cell centres. mid: metres east and north of the place where the square's middle is"""
    c = ((np.arange(n) + 0.5) / n * 2 - 1) * half
    x, y = np.meshgrid(c + mid[0], mid[1] - c)
    d = np.hypot(x, y) / R; az = np.arctan2(x, y); la = math.radians(at[0])
    lat = np.arcsin(math.sin(la) * np.cos(d) + math.cos(la) * np.sin(d) * np.cos(az))
    lon = math.radians(at[1]) + np.arctan2(np.sin(az) * np.sin(d) * math.cos(la), np.cos(d) - math.sin(la) * np.sin(lat))
    return np.degrees(lat), np.degrees(lon)


def heights(at, half, n, z, order=1, mid=(0, 0)):
    lat, lon = grid(at, half, n, mid); x, y = merc(lat, lon, z)
    x0, x1, y0, y1 = int(x.min() // 256), int(x.max() // 256), int(y.min() // 256), int(y.max() // 256)
    m = mosaic(z, x0, x1, y0, y1)
    return map_coordinates(m, [y - 0.5 - y0 * 256, x - 0.5 - x0 * 256], order=order, mode='nearest')


def raster(at, urls, half, n, bands, over=1, order=0, mid=(0, 0)):
    """Read rasters at about the wanted resolution and resample; pixels without data stay 0."""
    lat, lon = grid(at, half, n * over, mid); out = np.zeros((bands, *lat.shape), np.float32)
    for url in urls:
        with rasterio.open('/vsicurl/' + url) as d:
            x, y = map(np.asarray, transform('EPSG:4326', d.crs, lon.ravel(), lat.ravel()))
            b = d.bounds; bx = (max(x.min(), b.left), max(y.min(), b.bottom), min(x.max(), b.right), min(y.max(), b.top))
            if bx[0] >= bx[2] or bx[1] >= bx[3]: continue
            w = from_bounds(*bx, d.transform)
            k = max(1, int(2 * half / (n * over) / (abs(d.res[0]) * (111000 if d.crs.is_geographic else 1))))
            a = d.read(list(range(1, bands + 1)), window=w, out_shape=(bands, max(1, int(w.height / k)), max(1, int(w.width / k)))).astype(np.float32)
            u = (x - bx[0]) / (bx[2] - bx[0]) * a.shape[2] - 0.5; v = (bx[3] - y) / (bx[3] - bx[1]) * a.shape[1] - 0.5
            ok = (u > -0.6) & (v > -0.6) & (u < a.shape[2] - 0.4) & (v < a.shape[1] - 0.4)
            for i in range(bands):
                s = map_coordinates(a[i], [v, u], order=order, mode='nearest')
                t = out[i].ravel(); t[ok & (s > 0)] = s[ok & (s > 0)]; out[i] = t.reshape(out[i].shape)
    return out
