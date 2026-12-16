#!/usr/bin/env python3
"""Checks where each photograph really sits on the sky.

The image archives publish a centre, field of view and orientation for every picture, but those are not always right
(the ESO Eagle Nebula frame is listed 3 arcminutes from where it is). This script fetches a cut-out of the Digitized
Sky Survey for the published footprint (CDS hips2fits), brings the photograph to the same scale with north up, and
finds the shift, scale and rotation that line the two up (normalised cross-correlation of the high-pass filtered
images). It prints corrected values for PHOTOS in objects.mjs.

Usage: python3 tools/sky/register.py [key ...]     (needs numpy and Pillow; reads tools/sky/.cache/photo_*.jpg)
"""
import io, json, math, os, subprocess, sys, urllib.parse
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('SKY_CACHE', os.path.join(HERE, '.cache'))
SURVEY = os.environ.get('SKY_SURVEY', 'CDS/P/DSS2/color')

def photos():
    js = "import('%s').then(m => console.log(JSON.stringify(m.PHOTOS)))" % ('file://' + os.path.join(HERE, 'objects.mjs'))
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)

def survey(ra, dec, fov_deg, px):
    name = os.path.join(CACHE, 'ref_%s_%.5f_%.5f_%.5f_%d.jpg' % (SURVEY.replace('/', '-'), ra, dec, fov_deg, px))
    if not os.path.exists(name):
        q = urllib.parse.urlencode(dict(hips=SURVEY, ra=ra, dec=dec, fov=fov_deg, width=px, height=px, projection='TAN', format='jpg'))
        subprocess.run(['curl', '-sfL', '--retry', '3', '-m', '120', '-o', name, 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?' + q], check=True)
    return Image.open(name).convert('L')

def prep(img, sigma):
    a = np.asarray(img, dtype=np.float32)
    a = a - np.asarray(img.filter(ImageFilter.GaussianBlur(sigma)), dtype=np.float32)  # keep stars and edges, drop the glow
    return a

def ncc_peak(ref, tpl, mask):
    """Best position of the template inside the reference: (score, y, x of the template's top-left corner)."""
    H, W = ref.shape; h, w = tpl.shape
    t = (tpl - tpl[mask].mean()) * mask
    F = lambda a: np.fft.rfft2(a, s=(H, W))
    corr = np.fft.irfft2(F(ref) * np.conj(F(t)), s=(H, W))[:H - h + 1, :W - w + 1]
    m = mask.astype(np.float32)
    n = m.sum()
    s1 = np.fft.irfft2(F(ref) * np.conj(F(m)), s=(H, W))[:H - h + 1, :W - w + 1]
    s2 = np.fft.irfft2(F(ref * ref) * np.conj(F(m)), s=(H, W))[:H - h + 1, :W - w + 1]
    var = np.maximum(s2 - s1 * s1 / n, 1e-6)
    score = corr / np.sqrt(var * (t * t).sum())
    y, x = np.unravel_index(np.argmax(score), score.shape)
    return float(score[y, x]), int(y), int(x), score

def register(p, verbose=True):
    src = Image.open(os.path.join(CACHE, 'photo_%s.jpg' % p['key'])).convert('L')
    fw, fh = p['fov']                                   # arcminutes
    span = max(fw, fh)
    REF = 1000                                          # reference cut-out, pixels
    best = None
    for margin in (2.2,):
        ref_fov = span * margin / 60
        ref_img = survey(p['ra'], p['dec'], ref_fov, REF)
        asec = ref_fov * 3600 / REF                     # arcseconds per reference pixel
        sigma = max(2.0, 6.0 / max(asec, 0.3))
        ref = prep(ref_img, sigma)
        for scale in [1 + 0.01 * k for k in range(-12, 13)]:
            for rot in ([0] if abs(scale - 1) > 0.045 else [-3, -2, -1, 0, 1, 2, 3]):
                w = max(16, round(fw * 60 * scale / asec)); h = max(16, round(fh * 60 * scale / asec))
                im = src.resize((w, h), Image.LANCZOS)
                # "north is `north` degrees left of up": turn the picture clockwise by that much to put north up
                ang = -(p['north'] + rot)
                rgba = Image.merge('LA', (im, Image.new('L', im.size, 255))).rotate(ang, resample=Image.BICUBIC, expand=True)
                g, a = rgba.split()
                tpl = prep(g, sigma); mask = np.asarray(a.filter(ImageFilter.MinFilter(9))) > 128
                if tpl.shape[0] >= REF or tpl.shape[1] >= REF: continue
                s, y, x, sc = ncc_peak(ref, tpl, mask)
                if best is None or s > best[0]:
                    best = (s, y, x, scale, rot, tpl.shape, asec, sc)
    s, y, x, scale, rot, shape, asec, sc = best
    # how much better than the runner-up away from the peak
    sc2 = sc.copy(); sc2[max(0, y - 12):y + 13, max(0, x - 12):x + 13] = -1
    dx = (x + shape[1] / 2 - REF / 2) * asec            # arcseconds; +x is west on a north-up TAN image
    dy = (y + shape[0] / 2 - REF / 2) * asec            # +y is south
    dec = p['dec'] - dy / 3600
    ra = p['ra'] - dx / 3600 / math.cos(math.radians(dec))
    out = dict(key=p['key'], ra=round(ra, 5), dec=round(dec, 5), fov=[round(fw * scale, 2), round(fh * scale, 2)], north=round(p['north'] + rot, 1),
               shift_arcsec=[round(-dx, 1), round(-dy, 1)], scale=round(scale, 3), rot=rot, score=round(s, 3), runner_up=round(float(sc2.max()), 3))
    if verbose: print(json.dumps(out))
    return out

if __name__ == '__main__':
    want = sys.argv[1:]
    for p in photos():
        if want and p['key'] not in want: continue
        try: register(p)
        except Exception as e: print(p['key'], 'FAILED', e)
