"""Builds branch and leaf pictures from photo-scanned plants (Poly Haven, CC0).
usage: foliage.py <folder with asset__map.png files> <public>"""
import math, random, sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
SRC, OUT = sys.argv[1], sys.argv[2] + '/tex/leaf/'
import os; os.makedirs(OUT, exist_ok=True); random.seed(7); rnd = random.random
def grey(f):
    im = Image.open(f); a = np.asarray(im).astype(float)
    if a.ndim == 3: a = a[..., 0]
    return (a / a.max() * 255).astype(np.uint8)
def sprites(name, al, di, lo, hi):
    """Cuts single leaves or twigs out of a sheet, leaving out the filler around them."""
    A = grey(f'{SRC}/{name}__{al}.png'); D = Image.open(f'{SRC}/{name}__{di}.png').convert('RGB'); n = 256; s = A.shape[0] // n; m = np.asarray(Image.fromarray(A).resize((n, n), Image.BOX)) > 70; seen = np.zeros_like(m); out = []
    for y in range(n):
        for x in range(n):
            if not m[y, x] or seen[y, x]: continue
            q = deque([(y, x)]); seen[y, x] = True; c = []
            while q:
                b, a = q.popleft(); c.append((b, a))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        v, u = b + dy, a + dx
                        if 0 <= v < n and 0 <= u < n and m[v, u] and not seen[v, u]: seen[v, u] = True; q.append((v, u))
            c = np.array(c); y0, x0 = c.min(0); y1, x1 = c.max(0)
            if not lo < len(c) < hi or x0 == 0 or x1 == n - 1 or y1 - y0 < 9: continue
            keep = np.zeros_like(m); keep[c[:, 0], c[:, 1]] = True; k = np.asarray(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).resize((A.shape[1], A.shape[0]), Image.NEAREST))
            box = (max(0, x0 - 1) * s, max(0, y0 - 1) * s, min(n, x1 + 2) * s, min(n, y1 + 2) * s); im = D.copy(); im.putalpha(Image.fromarray(np.minimum(A, k))); out.append(im.crop(box))
    print(name, len(out), [o.size for o in out]); return out
def put(W, sp, x, y, ang, size, light):
    """Places a sprite by the foot of its stem; angle 0 points right."""
    k = size / sp.height; s = sp.resize((max(1, int(sp.width * k)), max(1, int(sp.height * k))), Image.LANCZOS); P = Image.new('RGBA', (int(size * 2.4),) * 2); c = P.width // 2; P.paste(s, (c - s.width // 2, c - s.height)); P = P.rotate(-90 - math.degrees(ang), Image.BICUBIC)
    a = P.getchannel('A'); r = ImageEnhance.Brightness(P.convert('RGB')).enhance(light); r.putalpha(a); W.alpha_composite(r, (int(x - c) + PAD, int(y - c) + PAD))
PAD = 300
def sheet(w, h): return Image.new('RGBA', (w + PAD * 2, h + PAD * 2))
def save(W, w, h, name, q=86, grey_to=None, mean_to=None):
    W = W.crop((PAD, PAD, PAD + w, PAD + h)); a = np.asarray(W).astype(float); m = a[..., 3] > 128; rgb = a[..., :3]
    if grey_to: l = rgb @ [.3, .6, .1]; l = l / l[m].mean(); rgb = np.clip((l[..., None] * .82 + .18 * rgb / rgb[m].mean(0)) * grey_to, 0, 255)
    if mean_to is not None: rgb = np.clip(rgb * (np.array(mean_to) / rgb[m].mean(0)), 0, 255)
    fill = rgb[m].mean(0) * .8; k = (a[..., 3:] / 255) ** .5; rgb = rgb * k + fill * (1 - k)
    Image.fromarray(np.dstack([rgb, a[..., 3]]).astype(np.uint8), 'RGBA').save(OUT + name + '.webp', quality=q, exact=True); print(name, w, h, 'cover', round(m.mean(), 2), 'mean', rgb[m].mean(0).astype(int), os.path.getsize(OUT + name + '.webp') // 1024, 'KB')
# Fir bough: real sprigs along a drooping stem, back ones darker.
tw = [s for s in sprites('fir_tree_01', 'twig_alpha', 'twig_diff', 250, 9000) if s.height > 230 and s.width < s.height * 1.4]; W = sheet(1024, 512); d = ImageDraw.Draw(W)
def limb(x0, y0, a, n, w, col=(52, 38, 27, 255)): d.line([(x0 + PAD, y0 + PAD), (x0 + math.cos(a) * n + PAD, y0 + math.sin(a) * n + PAD)], fill=col, width=w)
for lay in range(3):
    lit = (.62, .86, 1.1)[lay]
    for i in range(15):
        t = (i + rnd() * .5) / 15.5; x = 20 + t * 900; reach = 225 * (1 - t * .72) * (.8 + rnd() * .35)
        for s in (1, -1):
            a = s * (1.02 - t * .42 + (rnd() - .5) * .3)
            if lay == 0: limb(x, 256, a, reach * .8, 4)
            for j in range(3):
                u = (j + rnd() * .7) / 3; put(W, random.choice(tw), x + math.cos(a) * reach * u, 256 + math.sin(a) * reach * u, a + (rnd() - .5) * 1.0, (92 + rnd() * 55) * (1 - t * .25), lit * (.85 + rnd() * .3))
    if lay == 1: d = ImageDraw.Draw(W); limb(0, 256, 0, 940, 9)
    d = ImageDraw.Draw(W)
for k in range(3): put(W, tw[k % len(tw)], 880, 256, (k - 1) * .35, 135, 1.05)
save(W, 1024, 512, 'fir', mean_to=(58, 78, 44))
def clusters(leaves, name, n, size, w, tiles, **kw):
    global d
    W = sheet(w * tiles, w * tiles)
    for ty in range(tiles):
        for tx in range(tiles):
            cx, cy = (tx + .5) * w, (ty + .5) * w; d = ImageDraw.Draw(W); tips = []
            for i in range(9): a = i * .7 + rnd() * .5; r = w * (.2 + rnd() * .14); limb(cx, cy, a, r, 3, (64, 58, 48, 255)); tips += [(a, r * q) for q in (.25, .5, .75, 1)]
            for lay in range(3):
                for i in range(n):
                    a, r = random.choice(tips); a += (rnd() - .5) * .35; b = a + (rnd() - .5) * 2; L = size * (.7 + rnd() * .5); r = min(r, w * .47 - L); put(W, random.choice(leaves), cx + math.cos(a) * r, cy + math.sin(a) * r, b, L, (.55, .85, 1.12)[lay] * (.8 + rnd() * .4))
    save(W, w * tiles, w * tiles, name, **kw)
clusters([s for s in sprites('island_tree_02', 'leaves_alpha', 'leaves_diff', 500, 6000)], 'leaf', 62, 80, 512, 2, grey_to=196)
clusters([s for s in sprites('shrub_04', 'Alpha', 'Diffuse', 200, 3000)], 'shrub', 66, 70, 512, 1, grey_to=190)
f = max(sprites('fern_02', 'Alpha', 'Diffuse', 500, 9000), key=lambda s: s.height); f = f.resize((192, 768), Image.LANCZOS); W = sheet(192, 768); W.alpha_composite(f, (PAD, PAD)); save(W, 192, 768, 'fern', mean_to=(66, 92, 40))
