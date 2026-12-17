# =====================================================================
#  cut_art.py - cuts the generated character sheets (art/source/*.png)
#  into the strips the game loads (art/*.png), and prints the numbers
#  that go into IMAGE_ART in src/images.js.
#  ---------------------------------------------------------------------
#  Run from the game folder:   python tools/cut_art.py
#  Needs:  pip install pillow numpy
#
#  Each source sheet is a row of poses on a transparent background. For
#  every pose the script finds a fixed point on the body (its "anchor":
#  the feet, the eyes, the beak...) and lines all poses of one character
#  up on that point, so the body does not jump about when it animates.
# =====================================================================
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'art', 'source'), os.path.join(ROOT, 'art')

# sheet file -> the characters in it, left to right: (name, number of poses, how to find the anchor)
#   feet   = middle of the feet (the lowest part)     eyes   = middle of the yellow eyes
#   right  = the right-most point (a beak or a head)  ground = under the middle of the body (walking animals)
#   bottom = the middle of the flat bottom edge       middle = the middle of the picture (single poses)
SHEETS = {
    'hero-and-mount.png':      [('mount', 3, 'feet'), ('hero', 5, 'feet')],
    'hero-front.png':          [('herofront', 3, 'feet')],
    'pterodactyl-redclaw.png': [('ptero', 3, 'feet'), ('redclaw', 2, 'feet')],
    'dragonfly-bird-bat.png':  [('dragonfly', 2, 'right'), ('bird', 2, 'right'), ('bat', 2, 'eyes')],
    'boss-sky-tyrant.png':     [('tyrant', 3, 'feet')],
    'baby-pterosaur.png':      [('baby', 3, 'ground')],
    'enemies-knocked-out.png': [('ptero-out', 1, 'middle'), ('redclaw-out', 1, 'middle'), ('dragonfly-out', 1, 'middle'),
                                ('bird-out', 1, 'middle'), ('bat-out', 1, 'middle')],
    'bronto-stego-trike.png':  [('bronto', 2, 'ground'), ('stego', 2, 'ground'), ('trike', 2, 'ground')],
    'mammoth-raptor.png':      [('mammoth', 2, 'ground'), ('raptor', 2, 'ground')],
    'plesiosaur.png':          [('plesiosaur', 2, 'bottom')],
}
PAD = 3


def poses(alpha, gap=22):
    """Split the sheet into poses: runs of columns that have something in them."""
    cols = (alpha > 40).any(axis=0)
    runs, start, empty = [], None, 0
    for x, on in enumerate(cols):
        if on:
            if start is None: start = x
            empty = 0
        elif start is not None:
            empty += 1
            if empty >= gap: runs.append((start, x - empty + 1)); start = None
    if start is not None: runs.append((start, len(cols)))
    return [r for r in runs if r[1] - r[0] > 30]


def anchor(rgba, how):
    a = rgba[..., 3] > 40
    ys, xs = np.nonzero(a)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    if how == 'feet':
        low = ys >= y1 - (y1 - y0) * 0.10
        return (xs[low].min() + xs[low].max()) / 2, float(y1)
    if how == 'ground':                                        # the legs move, the body does not: use the body's middle
        return float(xs.mean()), float(y1)
    if how == 'bottom':
        low = ys >= y1 - 3
        return (xs[low].min() + xs[low].max()) / 2, float(y1)
    if how == 'middle':
        return (x0 + x1) / 2, (y0 + y1) / 2
    if how == 'right':
        edge = xs >= x1 - 4
        return float(x1), float(ys[edge].mean())
    if how == 'eyes':
        r, g, b = (rgba[..., i].astype(int) for i in range(3))
        yellow = a & (r > 200) & (g > 170) & (b < 110)
        yy, yx = np.nonzero(yellow)
        return float(yx.mean()), float(yy.mean())
    raise ValueError(how)


def stone(rgba):
    """Middle of the grey stone club head (None if this pose has no club)."""
    r, g, b = (rgba[..., i].astype(int) for i in range(3))
    grey = (rgba[..., 3] > 200) & (np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b) < 22) & (r > 95) & (r < 190)
    ys, xs = np.nonzero(grey)
    if len(xs) < 400: return None
    return float(np.median(xs)), float(np.median(ys))


meta = {}
for sheet, chars in SHEETS.items():
    img = np.asarray(Image.open(os.path.join(SRC, sheet)).convert('RGBA')).copy()
    img[img[..., 3] < 10] = 0                                  # faint specks in the empty background
    runs = poses(img[..., 3])
    want = sum(n for _, n, _ in chars)
    if len(runs) != want: sys.exit(f'{sheet}: found {len(runs)} poses, expected {want}')
    i = 0
    for name, n, how in chars:
        cuts = []
        for x0, x1 in runs[i:i + n]:
            part = img[:, x0:x1]
            ys = np.nonzero((part[..., 3] > 40).any(axis=1))[0]
            part = part[ys.min():ys.max() + 1]
            ax, ay = anchor(part, how)
            cuts.append((part, ax, ay))
        i += n
        # One cell size for all poses, with the anchor at the same place in every cell
        L = max(ax for _, ax, _ in cuts); R = max(p.shape[1] - ax for p, ax, _ in cuts)
        U = max(ay for _, _, ay in cuts); D = max(p.shape[0] - ay for p, _, ay in cuts)
        cw, ch = int(np.ceil(L + R)) + PAD * 2, int(np.ceil(U + D)) + PAD * 2
        strip = Image.new('RGBA', (cw * n, ch), (0, 0, 0, 0))
        info = {'file': name + '.png', 'frames': n, 'cell': [cw, ch], 'anchor': [round(L + PAD, 1), round(U + PAD, 1)], 'boxes': []}
        for k, (part, ax, ay) in enumerate(cuts):
            ox, oy = int(round(L - ax)) + PAD, int(round(U - ay)) + PAD
            strip.paste(Image.fromarray(part), (k * cw + ox, oy))
            info['boxes'].append([ox, oy, part.shape[1], part.shape[0]])        # where the pose sits in its cell
            if name == 'hero':
                s = stone(part)
                info.setdefault('club', []).append(None if s is None else [round(s[0] + ox, 1), round(s[1] + oy, 1)])
        strip.save(os.path.join(OUT, name + '.png'), optimize=True)
        meta[name] = info
        print(name, json.dumps(info))
