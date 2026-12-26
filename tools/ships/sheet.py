"""Sheets of hull plates, painted in metres: colour (tone), height and wear. They repeat every SIZE metres."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def split(R, x, y, w, h, least, most, out):
    if (w < most and h < most * 0.8 and R.random() < 0.55) or (w < 2 * least and h < 2 * least): out.append((x, y, w, h)); return
    f = R.uniform(0.3, 0.7)
    if (w > h * R.uniform(0.7, 1.4) and w >= 2 * least) or h < 2 * least: split(R, x, y, w * f, h, least, most, out); split(R, x + w * f, y, w * (1 - f), h, least, most, out)
    else: split(R, x, y, w, h * f, least, most, out); split(R, x, y + h * f, w, h * (1 - f), least, most, out)

def blur(a, r): return np.asarray(Image.fromarray(np.uint8(np.clip(np.pad(a, ((40, 40), (40, 40)), mode='wrap'), 0, 1) * 255)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32)[40:-40, 40:-40] / 255

def noise(R, n, octaves):
    a = np.zeros((n, n), np.float32); k = 1.0
    for o in octaves: a += k * np.asarray(Image.fromarray(np.float32(np.pad(R.random((o, o)), ((0, 1), (0, 1)), mode='wrap'))).resize((n, n), Image.BICUBIC)); k *= 0.55
    a -= a.min(); return a / a.max()

def rugged(path, size=8.0, n=4096, seed=3):
    """tone (R), height (G), dirt (B): plates of all sizes, bolts, hatches, louvres"""
    R = np.random.default_rng(seed); px = n / size; plates = []; split(R, 0, 0, size, size, 0.32, 1.7, plates)
    tone, high = Image.new('L', (n, n), 128), Image.new('L', (n, n), 60); T, H = ImageDraw.Draw(tone), ImageDraw.Draw(high); P = lambda v: int(round(v * px))
    for x, y, w, h in plates:
        g = 0.008; box = [P(x + g), P(y + g), P(x + w - g), P(y + h - g)]; v = int(128 + R.normal(0, 13)); up = int(150 + R.integers(-2, 3) * 9)
        if R.random() < 0.10: v += int(R.choice([-52, 38]))
        T.rectangle(box, fill=v); H.rounded_rectangle(box, P(0.012), fill=up)
        if min(w, h) > 0.3:       # bolts along the rim
            s = R.choice([0.09, 0.13]); m = 0.035; r = max(2, P(0.0085))
            pts = [(x + m + i * (w - 2 * m) / max(1, round((w - 2 * m) / s)), yy) for i in range(round((w - 2 * m) / s) + 1) for yy in (y + m, y + h - m)] + [(xx, y + m + i * (h - 2 * m) / max(1, round((h - 2 * m) / s))) for i in range(round((h - 2 * m) / s) + 1) for xx in (x + m, x + w - m)]
            for a, b in pts: H.ellipse([P(a) - r, P(b) - r, P(a) + r, P(b) + r], fill=up + 26); T.ellipse([P(a) - r, P(b) - r, P(a) + r, P(b) + r], fill=v - 16)
        q = R.random()
        if w > 0.6 and h > 0.45 and q < 0.6:
            a, b = x + w * R.uniform(0.2, 0.45), y + h * R.uniform(0.2, 0.4); c, d = w * R.uniform(0.2, 0.4), h * R.uniform(0.25, 0.45)
            if q < 0.22:          # louvres
                H.rectangle([P(a), P(b), P(a + c), P(b + d)], fill=up - 60); T.rectangle([P(a), P(b), P(a + c), P(b + d)], fill=62); k = 0.045
                for i in range(int(d / k)): H.rectangle([P(a + 0.01), P(b + i * k + 0.006), P(a + c - 0.01), P(b + i * k + k * 0.62)], fill=up + 10); T.rectangle([P(a + 0.01), P(b + i * k + 0.006), P(a + c - 0.01), P(b + i * k + k * 0.62)], fill=v - 30)
            elif q < 0.45:        # a hatch with its hinges
                H.rounded_rectangle([P(a), P(b), P(a + c), P(b + d)], P(0.03), outline=up - 80, width=max(2, P(0.011))); T.rounded_rectangle([P(a + 0.01), P(b + 0.01), P(a + c - 0.01), P(b + d - 0.01)], P(0.03), fill=v + int(R.integers(-14, 14)))
                for e in (0.2, 0.7): H.rectangle([P(a + c * e), P(b - 0.012), P(a + c * (e + 0.1)), P(b + 0.022)], fill=up + 34)
            else:                 # a doubler plate
                H.rounded_rectangle([P(a), P(b), P(a + c), P(b + d)], P(0.02), fill=up + 26); T.rounded_rectangle([P(a), P(b), P(a + c), P(b + d)], P(0.02), fill=v + int(R.integers(-22, 22)))
    t, z = np.asarray(tone, np.float32) / 255, np.asarray(high, np.float32) / 255
    grooves = blur(np.float32(z < 0.3), 9); big, fine = noise(R, n, (5, 11, 23, 47, 95)), noise(R, n, (64, 128, 256, 512, 1024))
    dirt = np.clip(1.6 * grooves + 0.75 * np.clip(big - 0.45, 0, 1) + 0.25 * fine, 0, 1)
    Image.fromarray(np.uint8(np.stack([np.clip(t + 0.05 * (fine - 0.5), 0, 1), blur(z, 1.2), dirt], -1) * 255)).save(path)

def smooth(path, size=8.0, n=4096, seed=9):
    """tone, height, gloss of a calm hull: long plates in a running bond, tones that hardly differ, hair-thin seams"""
    R = np.random.default_rng(seed); px = n / size; tone, high, gloss = (Image.new('L', (n, n), v) for v in (128, 60, 128)); D = [ImageDraw.Draw(i) for i in (tone, high, gloss)]; P = lambda v: int(round(v * px)); y = 0.0
    while y < size - 1e-6:
        h = min(R.choice([0.25, 0.5, 0.5, 0.75]), size - y); x = -R.uniform(0, 1.2)
        while x < size:
            w = R.choice([0.5, 0.75, 1.0, 1.5]); g = 0.0035; v = int(128 + R.normal(0, 7))
            for sx in (x, x + size) if x < 0 else (x,):
                b = [P(sx + g), P(y + g), P(sx + w - g), P(y + h - g)]; D[0].rectangle(b, fill=v); D[1].rectangle(b, fill=150); D[2].rectangle(b, fill=int(128 + R.normal(0, 22)))
                if R.random() < 0.5:      # a smaller figure in it, only to be seen in the gloss
                    c = [P(sx + w * 0.2), P(y + h * 0.25), P(sx + w * 0.8), P(y + h * 0.75)]; D[0].rectangle(c, fill=v + int(R.choice([-6, 6]))); D[2].rectangle(c, fill=int(128 + R.normal(0, 30)))
            x += w
        y += h
    z = np.asarray(high, np.float32) / 255
    Image.fromarray(np.uint8(np.stack([np.asarray(tone, np.float32) / 255, blur(z, 1.0), np.asarray(gloss, np.float32) / 255], -1) * 255)).save(path)

if __name__ == '__main__':
    import sys; rugged(sys.argv[1] + '/rugged.png'); smooth(sys.argv[1] + '/smooth.png')
