"""Bakes realistic heads for the game from MakeHuman's CC0 assets.
Usage: python tools/people.py <makehuman/data> <unpacked system assets> <public>
Needs numpy, pillow and cwebp. Writes public/models/people.{json,bin} and public/tex/people/*.webp."""
import sys, os, json, glob, random, subprocess
import numpy as np
from PIL import Image, ImageEnhance
DATA, SYS, OUT = sys.argv[1:4]; T = DATA + '/targets/'
def obj(path):
    v, t, f, g, cur = [], [], [], [], ''
    for l in open(path):
        q = l.split()
        if not q: continue
        if q[0] == 'v': v.append([float(x) for x in q[1:4]])
        elif q[0] == 'vt': t.append([float(x) for x in q[1:3]])
        elif q[0] == 'g': cur = q[1]
        elif q[0] == 'f':
            c = [tuple(int(y) - 1 if y else 0 for y in x.split('/')[:2]) for x in q[1:]]
            for k in range(1, len(c) - 1): f.append((c[0], c[k], c[k + 1])); g.append(cur)
    return np.array(v), np.array(t), f, g
BV, BT, BF, BG = obj(DATA + '/3dobjs/base.obj')
_t = {}
def target(name):
    if name not in _t:
        d = np.zeros_like(BV)
        for l in open(T + name + '.target'):
            if l[0] == '#': continue
            q = l.split()
            if len(q) == 4: d[int(q[0])] = [float(x) for x in q[1:]]
        _t[name] = d
    return _t[name]
class Clo:
    """A piece fitted to the body: hair, eyes, brows, lashes."""
    def __init__(s, folder):
        p = [x for x in glob.glob(SYS + '/' + folder + '/*.mhclo')][0]; s.scale = {}; s.ref = []; on = False
        for l in open(p, encoding='utf8', errors='ignore'):
            q = l.split()
            if not q or l[0] == '#': continue
            if q[0] in ('x_scale', 'y_scale', 'z_scale'): s.scale['xyz'.index(q[0][0])] = (int(q[1]), int(q[2]), float(q[3]))
            elif q[0] == 'verts': on = True
            elif on:
                if q[0].lstrip('-').isdigit():
                    s.ref.append(([int(q[0])] * 3, [1, 0, 0], [0, 0, 0]) if len(q) == 1 else ([int(x) for x in q[:3]], [float(x) for x in q[3:6]], [float(x) for x in q[6:9]]))
                elif q[0] != 'material': on = False
        s.i = np.array([r[0] for r in s.ref]); s.w = np.array([r[1] for r in s.ref]); s.o = np.array([r[2] for r in s.ref])
        _, s.t, s.f, _ = obj(glob.glob(os.path.dirname(p) + '/*.obj')[0]); s.dir = os.path.dirname(p)
    def fit(s, V):
        k = np.array([abs(V[s.scale[a][0]][a] - V[s.scale[a][1]][a]) / s.scale[a][2] if a in s.scale else 1 for a in range(3)])
        return (V[s.i] * s.w[..., None]).sum(1) + s.o * k
# Name: sex, ages (young, old, child), origin mix, skin, hair, brow, seed, extra features
P = {
  'hero':   ('male', (1, 0, 0), (1, 0, 0), 'young_asian_male', 'short02', '009', 3, {}),
  'ren':    ('male', (.85, .15, 0), (1, 0, 0), 'young_asian_male', 'short01', '009', 3, {'chin/chin-width-incr': .3, 'cheek/l-cheek-bones-incr': .4, 'cheek/r-cheek-bones-incr': .4}),
  'elder':  ('male', (0, 1, 0), (1, 0, 0), 'old_asian_male', 'short04', '012', 11, {'nose/nose-hump-incr': .4}),
  'suzu':   ('female', (.65, .35, 0), (1, 0, 0), 'young_asian_female', 'ponytail01', '001', 21, {}),
  'tomo':   ('male', (.45, 0, .55), (1, 0, 0), 'young_asian_male', 'short01', '012', 31, {}),
  'akane':  ('female', (.55, .45, 0), (.8, .2, 0), 'middleage_asian_female', 'long01', '011', 41, {'cheek/l-cheek-bones-incr': .6, 'cheek/r-cheek-bones-incr': .6}),
  'garo':   ('male', (.5, .5, 0), (.6, .4, 0), 'middleage_asian_male', 'short04', '009', 51, {'nose/nose-hump-incr': .5}),
  'jubei':  ('male', (.25, .75, 0), (.8, .2, 0), 'old_asian_male', 'long01', '009', 61, {'chin/chin-width-incr': .5}),
  'rin':    ('female', (1, 0, 0), (1, 0, 0), 'young_asian_female', 'braid01', '001', 71, {}),
  'sayo':   ('female', (.1, .9, 0), (1, 0, 0), 'old_asian_female', 'long01', '006', 81, {}),
  'isamu':  ('male', (.8, .2, 0), (.7, .3, 0), 'middleage_asian_male', 'short04', '008', 91, {}),
  'yoru':   ('male', (1, 0, 0), (.8, .2, 0), 'young_asian_male', 'short04', '003', 101, {}),
  'man1':   ('male', (.8, .2, 0), (1, 0, 0), 'middleage_asian_male', 'short02', '001', 111, {}),
  'man2':   ('male', (.6, .4, 0), (.7, .1, .2), 'middleage_asian_male', 'short04', '009', 121, {}),
  'woman1': ('female', (.9, .1, 0), (1, 0, 0), 'young_asian_female', 'ponytail01', '011', 131, {}),
  'woman2': ('female', (.6, .4, 0), (.9, 0, .1), 'middleage_asian_female', 'braid01', '010', 141, {}),
}
MOVE = {'blink': [('eye-left-closure', 1), ('eye-right-closure', 1)], 'talk': [('mouth-open', 1)], 'smile': [('mouth-corner-puller', 1)], 'frown': [('eyebrows-left-down', 1), ('eyebrows-right-down', 1), ('mouth-depression', .35)]}
FREE = ['head/head-oval', 'head/head-square', 'head/head-round', 'head/head-diamond', 'chin/chin-prominent-incr', 'chin/chin-height-incr', 'chin/chin-width-decr', 'nose/nose-scale-horiz-incr', 'nose/nose-scale-horiz-decr', 'nose/nose-scale-vert-incr', 'nose/nose-hump-incr', 'mouth/mouth-scale-horiz-incr', 'mouth/mouth-scale-horiz-decr', 'mouth/mouth-lowerlip-volume-incr', 'cheek/{}-cheek-volume-decr', 'cheek/{}-cheek-bones-incr', 'eyes/{}-eye-scale-decr', 'eyes/{}-eye-trans-out', 'eyes/{}-eye-corner1-up']
AGE, ORIGIN = ['young', 'old', 'child'], ['asian', 'caucasian', 'african']
def shape(sex, age, mix, seed, extra):
    V = BV.copy(); r = random.Random(seed)
    for a, ka in zip(AGE, age):
        if ka:
            V = V + target(f'macrodetails/universal-{sex}-{a}-averagemuscle-averageweight') * ka
            for o, ko in zip(ORIGIN, mix):
                if ko: V = V + target(f'macrodetails/{o}-{sex}-{a}') * ka * ko
    for n in r.sample(FREE, 6):
        k = .15 + r.random() * .4
        for s in ('l', 'r') if '{}' in n else ('',):
            if os.path.exists(T + n.format(s) + '.target'): V = V + target(n.format(s)) * k
    for s in 'lr': V = V + target(f'eyes/{s}-eye-scale-incr') * .3 + target(f'eyes/{s}-eye-height2-incr') * .35
    for n, k in extra.items(): V = V + target(n) * k
    return V
CROP = (.62, .16, 1.0, .86)  # part of the skin picture that holds the head: left, top, right, bottom
AW, AH = 1024, 1536
eyes = Clo('eyes/high-poly'); clos = {}
def clo(n):
    if n not in clos: clos[n] = Clo(n)
    return clos[n]
# Head part of the body: triangles above the collar.
ref = shape('male', (1, 0, 0), (1, 0, 0), 0, {}); body = [i for i, g in enumerate(BG) if g == 'body']; bodyv = np.array(sorted({c[0] for i in body for c in BF[i]}))
print('body height', ref[bodyv, 1].min(), ref[bodyv, 1].max())
top = ref[bodyv, 1].max(); H = top - ref[bodyv, 1].min(); 
tri = [BF[i] for i in body if all(ref[c[0], 1] > top - H * .195 and abs(ref[c[0], 0]) < H * .068 for c in BF[i])]
out = lambda t: not (CROP[0] <= BT[t][0] <= CROP[2] and CROP[1] <= 1 - BT[t][1] <= CROP[3])
nk = np.array([[BT[t][0], 1 - BT[t][1]] for f in tri for v, t in f if out(t) and 1 - BT[t][1] < .3]); NECK = (nk[:, 0].min(), nk[:, 1].min(), nk[:, 0].max(), nk[:, 1].max()); print('neck picture', NECK); bfull = ref; full0 = ref; MOUTH = -99
key = {}; hv = []; huv = []; hi = []
for f in tri:
    for v, t in f:
        if (v, t) not in key:
            key[(v, t)] = len(hv); hv.append(v); u, w = BT[t]; iy = 1 - w
            if CROP[0] <= u <= CROP[2] and CROP[1] <= iy <= CROP[3]: huv.append([(u - CROP[0]) / (CROP[2] - CROP[0]) * 778 / AW, (iy - CROP[1]) / (CROP[3] - CROP[1]) * 1434 / AH])
            elif bfull[v, 1] > MOUTH and full0[v, 2] < 9 and u * 1 > .1 and iy > .5: huv.append([900 / AW, 1000 / AH])  # inside of the mouth
            else: huv.append([(790 + min(1, max(0, (u - NECK[0]) / (NECK[2] - NECK[0]))) * 224) / AW, (260 + min(1, max(0, (iy - NECK[1]) / (NECK[3] - NECK[1]))) * 440) / AH])
        hi.append(key[(v, t)])
def flat(c):
    k = {}; v = []; uv = []; ix = []
    for f in c.f:
        for a, t in f:
            if (a, t) not in k: k[(a, t)] = len(v); v.append(a); uv.append([c.t[t][0], 1 - c.t[t][1]])
            ix.append(k[(a, t)])
    return v, uv, ix
def normals(V, F):
    F = np.array(F).reshape(-1, 3); n = np.zeros_like(V); c = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3): np.add.at(n, F[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
blob = bytearray(); meta = {'people': {}, 'geo': {}}
def put(a, kind):
    global blob
    a = np.asarray(a)
    b = {'u16': lambda: a.astype('<u2'), 'pos': lambda: np.clip(np.round(a * 40000), -32767, 32767).astype('<i2'), 'mv': lambda: np.clip(np.round(a * 400000), -32767, 32767).astype('<i2'), 'nor': lambda: np.round(a * 127).astype('i1'), 'uv': lambda: np.clip(np.round(a * 65535), 0, 65535).astype('<u2')}[kind]().tobytes()
    while len(blob) % 4: blob += b'\0'
    o = len(blob); blob += b; return [o, len(a.reshape(-1))]
iris = np.asarray(Image.open(SYS + '/eyes/materials/brown_eye.png').convert('RGBA')); eyes.f = [f for f in eyes.f if all(iris[int((1 - eyes.t[t][1]) * (iris.shape[0] - 1)), int(eyes.t[t][0] * (iris.shape[1] - 1)), 3] > 200 for _, t in f)]  # drop the clear outer layer
ev, euv, ei = flat(eyes); euv = [[(778 + 6 + x * 234) / AW, (6 + y * 234) / AH] for x, y in euv]
skins = set(); hairs = {}
for name, (sex, age, mix, skin, hair, brow, seed, extra) in P.items():
    V = shape(sex, age, mix, seed, extra); hb = V[[v for v in hv]]
    # Same size and place on the shoulders for everybody; children keep big heads on their own body scale.
    topy = V[bodyv, 1].max(); eyeY = eyes.fit(V)[:, 1].mean()
    e = eyes.fit(V); k = .118 / (topy - eyeY); cy = eyeY; back = hb[:, 2][(hb[:, 1] > eyeY)].min(); front = hb[:, 2][(hb[:, 1] > eyeY)].max(); cz = (back + front) / 2
    place = lambda A: (A - np.array([0, cy, cz])) * k
    moves = {}
    for m, l in MOVE.items():
        d = np.zeros_like(V)
        for n, w in l: d += target('expression/units/asian/' + n) * w
        moves[m] = V + d
    full = normals(V, [[c[0] for c in BF[i]] for i in body])
    en = normals(e, [[c[0] for c in f] for f in eyes.f])
    q = lambda W: place(np.concatenate([W[hv], eyes.fit(W)[ev]])); base = q(V)
    if 'move' not in meta: meta['move'] = [put(q(moves[m]) - base, 'mv') for m in MOVE]
    M = {'pos': put(base, 'pos'), 'nor': put(np.concatenate([full[hv], en[ev]]), 'nor'), 'skin': skin, 'hair': hair, 'brow': brow, 'eye': len(hv)}
    # Hair, brows and lashes share one see-through sheet.
    parts = [('hair/' + hair, 0, 1024, 0), ('eyebrows/eyebrow' + brow, 1024, 256, 0), ('eyelashes/eyelashes01', 1024, 256, 512)]; pv = []; pn = []; uv = []; ix = []; pm = [[] for _ in MOVE]; count = []
    for folder, y0, hgt, x0 in parts:
        c = clo(folder); v, u, i = flat(c); W = c.fit(V); n0 = len(uv); pv.append(place(W)[v]); nn = normals(W, [[a[0] for a in f] for f in c.f]); pn.append(nn[v]); wid = 1024 if y0 == 0 else 512
        uv += [[(x0 + min(1, max(0, a)) * wid) / 1024, (y0 + min(1, max(0, b)) * hgt) / 1280] for a, b in u]; ix += [a + n0 for a in i]; count.append(len(i))
        if y0:
            for j, m in enumerate(MOVE): pm[j].append((place(c.fit(moves[m])) - place(W))[v])
        else: hn = len(v)
    M |= {'hpos': put(np.concatenate(pv), 'pos'), 'hnor': put(np.concatenate(pn), 'nor'), 'hairV': hn, 'hairN': count[0], 'sheet': f'{hair}-{brow}', 'hmove': [put(np.concatenate(a), 'mv') for a in pm]}
    if M['sheet'] not in meta['geo']: meta['geo'][M['sheet']] = {'uv': put(np.array(uv), 'uv'), 'idx': put(ix, 'u16')}
    # Cloth over nose and mouth: the lower face, pushed out and smoothed.
    B = place(V); keep = [f for f in tri if all(B[a[0], 1] < -.012 - max(0, .03 - B[a[0], 2]) * .1 and B[a[0], 1] > -.155 for a in f)]
    use = sorted({a[0] for f in keep for a in f}); at = {v: i for i, v in enumerate(use)}; wf = np.array([[at[a[0]] for a in f] for f in keep]); wp = B[use] + full[use] * .004; nb = [set() for _ in use]
    for a, b, c in wf: nb[a] |= {b, c}; nb[b] |= {a, c}; nb[c] |= {a, b}
    edge = {}
    for f in wf:
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): edge[tuple(sorted((a, b)))] = edge.get(tuple(sorted((a, b))), 0) + 1
    # Only the outer skin: drop the inside of the mouth by keeping the largest smooth sheet.
    for _ in range(26): wp = np.array([wp[i] * .4 + np.mean([wp[j] for j in nb[i]], axis=0) * .6 if nb[i] else wp[i] for i in range(len(wp))])
    d = ((wp - B[use]) * full[use]).sum(1); wp = wp + full[use] * np.maximum(0, .0042 - d)[:, None]; wn = normals(wp, wf); M['wpos'] = put(wp, 'pos'); M['wnor'] = put(wn, 'nor'); M['widx'] = put(wf.reshape(-1), 'u16')
    lo = B[hv]; M['box'] = [float(x) for x in (lo[:, 0].max(), lo[:, 1].min(), lo[:, 1].max(), lo[:, 2].min(), lo[:, 2].max())]; meta['people'][name] = M; skins.add(skin); hairs.setdefault((hair, brow), name)
    print(name, len(base), len(uv), len(use), [round(x, 3) for x in M['box']])
for M in meta['people'].values():  # skin colour of cheeks and brow, for the hands
    im = np.asarray(Image.open([x for x in glob.glob(f"{SYS}/skins/{M['skin']}/*") if x.endswith('.png')][0]).convert('RGB').resize((512, 512))).astype(float); c = im[int(.6 * 512):int(.7 * 512), int(.835 * 512):int(.86 * 512)].reshape(-1, 3).mean(0); g = c.mean(); M['tone'] = int('%02x%02x%02x' % tuple(int(x) for x in (g + (c - g) * (.6 if 'old' in M['skin'] else .84)) * (1.08 if 'old' in M['skin'] else .94)), 16)
meta['uv'] = put(np.concatenate([huv, euv]), 'uv'); meta['idx'] = put(list(hi) + [a + len(hv) for a in ei], 'u16')
os.makedirs(OUT + '/tex/people', exist_ok=True); open(OUT + '/models/people.bin', 'wb').write(blob); json.dump(meta, open(OUT + '/models/people.json', 'w'), separators=(',', ':'))
def webp(im, name, q=86): p = OUT + '/tex/people/' + name + '.png'; im.save(p); subprocess.run(['cwebp', '-quiet', '-q', str(q), '-alpha_q', '80', p, '-o', p[:-3] + 'webp'], check=True); os.remove(p)
eye = Image.open(SYS + '/eyes/materials/brown_eye.png').convert('RGB').resize((234, 234), Image.LANCZOS)
for s in skins:
    im = Image.open([x for x in glob.glob(f'{SYS}/skins/{s}/*') if x.endswith('.png')][0]).convert('RGB'); w, h = im.size
    A = Image.new('RGB', (AW, AH), (70, 24, 22)); A.paste(im.crop((int(CROP[0] * w), int(CROP[1] * h), int(CROP[2] * w), int(CROP[3] * h))).resize((778, 1434), Image.LANCZOS), (0, 0)); A.paste(eye, (784, 6)); A.paste(im.crop((int(NECK[0] * w), int(NECK[1] * h), int(NECK[2] * w), int(NECK[3] * h))).resize((224, 440), Image.LANCZOS), (790, 260)); A = ImageEnhance.Color(A).enhance(.6 if 'old' in s else .84); A = ImageEnhance.Brightness(A).enhance(1.16 if 'old' in s else .9 if 'female' in s else .97); webp(A, s)
def grey(path, size):
    im = Image.open(path).convert('RGBA').resize(size, Image.LANCZOS); a = np.asarray(im).astype(float); l = a[..., :3].mean(-1); al = a[..., 3]; m = al > 100; l = (l - l[m].mean()) / max(8, l[m].std()) * 52 + 122
    solid = np.where(m, l, 128); o = np.stack([np.clip(solid, 14, 255)] * 3 + [al], -1).astype('uint8'); return Image.fromarray(o)
for (hair, brow), _ in hairs.items():
    A = Image.new('RGBA', (1024, 1280), (128, 128, 128, 0)); f = lambda d: [x for x in glob.glob(SYS + '/' + d + '/*.png') if 'normal' not in x][0]
    A.paste(grey(f('hair/' + hair), (1024, 1024)), (0, 0)); A.paste(grey(f('eyebrows/eyebrow' + brow), (512, 256)), (0, 1024)); A.paste(grey(f('eyelashes/eyelashes01'), (512, 256)), (512, 1024)); webp(A, f'{hair}-{brow}', 80)
print('bin', len(blob), 'pictures', sum(os.path.getsize(x) for x in glob.glob(OUT + '/tex/people/*')))
