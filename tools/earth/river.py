"""Shared by build-place.py and build-west.py: the Main falls by about 30 m on its way past Würzburg, in steps at its locks.
The page draws open water at one level, so the whole landscape is shifted up or down, smoothly, by as much as the river
differs from its level at the place's middle."""
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter, label, map_coordinates, minimum_filter
from squares import heights

FAR = 42000


class River:
    def __init__(self, at, wide):
        """wide: the land cover (WorldCover's numbers) of the square of 2 FAR round the place"""
        nc = self.nc = len(wide); hw = heights(at, FAR, nc, 11)
        lab, _ = label(gaussian_filter((wide == 80).astype(float), 1.5) > 0.12)
        size = np.bincount(lab.ravel()); size[0] = 0
        main = self.main = (lab == size.argmax()) & (wide == 80)
        low = minimum_filter(hw, 7)
        _, idx = distance_transform_edt(~main, return_indices=True)
        self.off = gaussian_filter(low[idx[0], idx[1]], 30)
        mid = nc // 2; near = main[mid - 60:mid + 60, mid - 60:mid + 60]
        self.level = float(np.median(low[mid - 60:mid + 60, mid - 60:mid + 60][near]))

    def shape(self, h, c, half, fine, mid=(0, 0)):
        """h: heights of a square, c: its land cover, some times finer; → heights with the river at one level, in its bed"""
        n = len(h); k = len(c) // n; ax = lambda m: (((np.arange(n) + 0.5) / n * 2 - 1) * half + m + FAR) / (2 * FAR) * self.nc - 0.5
        y, x = np.meshgrid(ax(-mid[1]), ax(mid[0]), indexing='ij')
        d = map_coordinates(self.off, [y, x], order=1, mode='nearest') - self.level
        m = map_coordinates(self.main.astype(np.float32), [y, x], order=1, mode='nearest')
        w = (c == 80).astype(np.float32).reshape(n, k, n, k).mean((1, 3)) * (gaussian_filter(m, 3 if fine else 1) > 0.02)
        return np.where(w > (0.5 if fine else 0.35), self.level - 1 - 2.5 * w, np.maximum(h - d, self.level + 1.2))
