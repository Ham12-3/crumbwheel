"""Builds the level 1 props. Run: blender --background --python art/blender/sill.py
One unit is about 5 cm of the real world."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import numpy as np
from kit import *

clear()
rng = np.random.default_rng(44)
out = []
PI = math.pi
def turned(v, ax=0, ay=0, az=0):
    v = np.asarray(v, float)
    c, s = math.cos(ax), math.sin(ax); v = v @ np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
    c, s = math.cos(ay), math.sin(ay); v = v @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    c, s = math.cos(az), math.sin(az); v = v @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
    return v
def grid(nu, nv, fn):
    v = np.array([fn(i / (nu - 1), j / (nv - 1)) for i in range(nu) for j in range(nv)], float)
    return v, [(i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, (i + 1) * nv + j) for i in range(nu - 1) for j in range(nv - 1)]
def sheet(b, nu, nv, fn, mat, thick=0.01, color=(1, 1, 1)):
    """A thin card, solid, so it shows and shades on both sides."""
    v, f = grid(nu, nv, fn)
    m = len(v)
    n = np.zeros_like(v)
    for q in f:
        c = np.cross(v[q[2]] - v[q[0]], v[q[3]] - v[q[1]]); n[list(q)] += c
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    e = [j for j in range(nv)] + [i * nv + nv - 1 for i in range(1, nu)] + [(nu - 1) * nv + j for j in range(nv - 2, -1, -1)] + [i * nv for i in range(nu - 2, 0, -1)]
    faces = f + [tuple(q + m for q in t[::-1]) for t in f] + [(e[i], e[(i + 1) % len(e)], e[(i + 1) % len(e)] + m, e[i] + m) for i in range(len(e))]
    col = np.asarray(color, float)
    if col.ndim == 2: col = np.concatenate([col, col])
    b.add(np.concatenate([v, v - n * thick]), faces, mat, col)

# ---- One loose brick, front face at z = 0 looking towards -z, and its plain far version.
L, T = 4.55, 1.36
for k in range(3):
    b = Builder()
    b.box((0, 0, 0), (L, T, 1.1), 'brickOne', bevel=0.085 + 0.02 * k, jitter=0.03, rng=rng)
    ob = b.object(f'brick{k}', 7); sharp(ob, 40); out.append(ob)
c8 = [(x, y, z) for z in (0, 1.0) for x in (0, L) for y in (0, T)]
out.append(mesh_object('brickFar', c8, [(0, 1, 3, 2), (1, 5, 7, 3), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4)], ('brickOne',), uv_scale=7, smooth=False)); fix_normals(out[-1])

# ---- Clay roof tile: a slight belly, soft edges. x runs down the slope, like the slates.
for k in range(3):
    lx, lz, th = 6.4, 4.0, 0.3
    nx, nz = 8, 7
    g = np.array([[i / (nx - 1), j / (nz - 1) * 2 - 1] for i in range(nx) for j in range(nz)])
    p = np.stack([g[:, 0] * lx, 0.16 * (1 - g[:, 1] ** 2) + 0.05 * fbm3(np.stack([g[:, 0] * 3, g[:, 1] * 2, g[:, 0] * 0 + k * 5], 1), 3, k), g[:, 1] * lz / 2], 1)
    p[:, 0] -= (g[:, 0] > .99) * 0.10 * (fbm3(np.stack([g[:, 1] * 4, g[:, 1] * 0, g[:, 1] * 0 + k], 1), 3, k + 9) + (1.1 if k == 2 else 0) * np.clip(g[:, 1] - .55, 0, 1) * 3)
    border = np.minimum((1 - g[:, 0]) * lx, (1 - np.abs(g[:, 1])) * lz / 2)
    topv, bot = p.copy(), p.copy()
    topv[:, 1] += th / 2 - 0.09 * np.clip(1 - border / 0.2, 0, 1); bot[:, 1] -= th / 2
    m = len(p)
    f = [(i * nz + j, i * nz + j + 1, (i + 1) * nz + j + 1, (i + 1) * nz + j) for i in range(nx - 1) for j in range(nz - 1)]
    e = [j for j in range(nz)] + [i * nz + nz - 1 for i in range(1, nx)] + [(nx - 1) * nz + j for j in range(nz - 2, -1, -1)] + [i * nz for i in range(nx - 2, 0, -1)]
    f += [(e[i], e[(i + 1) % len(e)], e[(i + 1) % len(e)] + m, e[i] + m) for i in range(len(e))]
    col = np.ones((2 * m, 3)); col[:m, 1] = np.clip(border / 0.5, 0, 1); col[m:, 1] = 0.3
    ob = mesh_object(f'tile{k}', np.concatenate([topv, bot]), f, ('tile',), colors=col, uv_scale=8)
    fix_normals(ob); sharp(ob, 50); out.append(ob)
c8 = [(x, y, z) for y in (.2, -.15) for x in (0, 6.35) for z in (-2, 2)]
out.append(mesh_object('tileFar', c8, [(0, 1, 3, 2), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], ('tile',), uv_scale=8, smooth=False))

# ---- Coping stone for the party walls, long side along z.
b = Builder()
sec = [(-3.3, 0), (-3.3, .75), (-3.15, .95), (0, 1.35), (3.15, .95), (3.3, .75), (3.3, 0)]
n = 15
v = np.array([(x, y, -4.45 + 8.9 * i / (n - 1)) for i in range(n) for x, y in sec])
endfall = np.clip((np.abs(v[:, 2]) - 4.25) / .2, 0, 1)
v[:, 0] *= 1 - .03 * endfall; v[:, 1] -= .06 * endfall * (v[:, 1] > .5)
v += .05 * np.stack([fbm3(v * .8 + s * 9, 3, s) for s in range(3)], 1)
k = len(sec)
f = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n - 1) for j in range(k)] + [tuple(range(k)), tuple((n - 1) * k + j for j in range(k))]
b.add(v, f, 'stone')
ob = b.object('coping', 9); sharp(ob, 40); out.append(ob)

# ---- The bakery window. Wall face at z = 3.4, track along x at z = 0, y = 0. Bread behind the glass, lit from inside.
b = Builder()
X0, X1, Y0, Y1, Z = 0.0, 25.0, 0.2, 30.0, 3.4
# Stone sill, deep enough to cool a rack of waffles on.
sec = [(3.9, -2.3), (-2.9, -2.3), (-3.05, -2.15), (-3.05, -1.05), (-2.85, -.86), (3.9, -.78)]
xs = np.linspace(-9, 28.5, 40)
v = np.array([(x, y, z) for x in xs for z, y in sec]); v += .05 * np.stack([fbm3(v * .5 + s * 7, 4, s) for s in range(3)], 1)
k = len(sec)
b.add(v, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(xs) - 1) for j in range(k)] + [tuple(range(k)), tuple((len(xs) - 1) * k + j for j in range(k))], 'sillstone')
for x in (-4, 10, 24):  # brackets under it
    b.add([(x - 1, -2.3, 3.6), (x + 1, -2.3, 3.6), (x - 1, -2.3, -2.2), (x + 1, -2.3, -2.2), (x - 1, -7.5, 3.6), (x + 1, -7.5, 3.6), (x - 1, -3.4, -2.2), (x + 1, -3.4, -2.2)], [(0, 1, 3, 2), (2, 3, 7, 6), (6, 7, 5, 4), (0, 2, 6, 4), (1, 5, 7, 3)], 'sillstone')
# Frame set back in the wall, with glazing bars.
zf = Z + 1.5
b.box((X0, Y0, zf - .25), (X0 + 1.0, Y1, zf + .6), 'paint', bevel=.07)
b.box((X1 - 1.0, Y0, zf - .25), (X1, Y1, zf + .6), 'paint', bevel=.07)
b.box((X0, Y0 - .6, zf - .7), (X1, Y0 + .75, zf + .6), 'paint', bevel=.1)
b.box((X0, Y1 - 1, zf - .25), (X1, Y1, zf + .6), 'paint', bevel=.07)
for x in (6.1, 12.3, 18.5): b.box((x - .26, Y0, zf - .05), (x + .26, Y1, zf + .5), 'paint', bevel=.09)
for y in (10.3, 20): b.box((X0, y - .26, zf - .04), (X1, y + .26, zf + .5), 'paint', bevel=.09)
b.add([(X0, Y0, zf + .2), (X1, Y0, zf + .2), (X1, Y1, zf + .2), (X0, Y1, zf + .2)], [(0, 3, 2, 1)], 'shopglass')
# Brick reveals are plaster, as the wall is thick here.
for x, s in ((X0, 1), (X1, -1)):
    lo, hi = sorted([x + s * .22, x - s * .3])
    b.box((lo, Y0 - 1.2, Z + .1), (hi, Y1 + .3, zf + .4), 'sillstone', bevel=.08)
b.box((X0 - .5, Y1, Z - .15), (X1 + .5, Y1 + 3.6, Z + 1.6), 'sillstone', bevel=.15)
# The room.
R = [(-10, -1.5, zf + .7), (36, 44, zf + 26)]
(x0, y0, z0), (x1, y1, z1) = R
q = lambda *p: b.add(p, [(0, 1, 2, 3)], 'plaster')
q((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)); q((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)); q((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)); q((x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0))
b.box((x0, -.9, zf + .75), (x1, .15, zf + 9.5), 'bakewood', bevel=.12)   # display board behind the glass
b.box((x0, -1.4, zf + 9.5), (x1, -1.2, z1), 'bakewood')
for y in (9.6, 19.0, 28.4):  # shelves at the back
    b.box((x0, y - .5, z1 - 8), (x1, y, z1 - .2), 'bakewood', bevel=.08)
def loaf(at, l, h, w, seed, spin=0, cuts=3, fat=2.6):
    """A crusty loaf: rounded box, domed, with pale slashes across the top."""
    nu, nv = 26, 20
    v, c = [], []
    for i in range(nu):
        for j in range(nv):
            u, a = i / (nu - 1) * 2 - 1, j / nv * 2 * PI
            end = max(0, 1 - abs(u) ** fat) ** (1 / fat)
            y, z = math.sin(a), math.cos(a)
            y = max(y, -.55)
            top = max(0, y)
            slash = max(0, math.cos((u * cuts + z * .35) * PI)) ** 7 * top * end if cuts else 0
            lump = 1 + .05 * fbm3(np.array([[u * 2.2, y * 1.3 + seed, z * 1.3]]), 3, seed)[0]
            v.append((u * l / 2, (y * .5 + .275) * h * (.55 + .45 * end) * lump - slash * h * .05, z * w / 2 * end * lump))
            c.append((np.clip(.35 + .5 * top + .25 * (1 - end) - 1.1 * slash, 0, 1), min(1, slash * 1.5), seed % 7 / 7))
    f = [(i * nv + j, i * nv + (j + 1) % nv, (i + 1) * nv + (j + 1) % nv, (i + 1) * nv + j) for i in range(nu - 1) for j in range(nv)]
    b.add(turned(v, 0, spin, 0) + np.array(at), f, 'loaf', np.array(c))
def croissant(at, r, seed, spin=0):
    nu, nv = 40, 14
    v, c = [], []
    for i in range(nu):
        t = i / (nu - 1) * 2 - 1
        a = t * 1.9
        fat = (math.cos(t * PI / 2) ** .75) * .55 * r + .05 * r
        step = ((t * 4.5) % 1)
        ring = fat * (.84 + .16 * step)
        for j in range(nv):
            p = j / nv * 2 * PI
            rr = r + ring * math.cos(p)
            v.append((math.sin(a) * rr, max(ring * math.sin(p), -ring * .7) + fat * .7, math.cos(a) * rr - r * .5)); c.append((np.clip(.35 + .55 * step + .15 * math.sin(p), 0, 1), (1 - step) ** 4 * .6, seed % 5 / 5))
    f = [(i * nv + j, i * nv + (j + 1) % nv, (i + 1) * nv + (j + 1) % nv, (i + 1) * nv + j) for i in range(nu - 1) for j in range(nv)]
    b.add(turned(v, 0, spin, 0) + np.array(at), f, 'loaf', np.array(c))
zd = zf + 3.4
loaf((3.6, .15, zd + .2), 5.6, 4.4, 3.0, 1, .1); loaf((3.9, .15, zd + 3.7), 5.6, 4.6, 3.0, 2, -.06)
for i, (x, y, z) in enumerate([(8.7, .15, 0), (11.1, .15, .3), (13.4, .15, -.1), (9.9, .15, 2.3), (12.4, .15, 2.4), (10.0, 1.75, 1.0), (12.2, 1.75, 1.2)]): loaf((x, y, zd - .6 + z), 2.5, 2.3, 2.4, 10 + i, i * 1.3, 0, 2.2)
for i, (x, z, a) in enumerate([(16.6, 0, .3), (20.0, .5, -.5), (23.2, -.1, .8), (18.2, 2.9, 2.6), (21.8, 3.2, .1)]): croissant((x, .15, zd - .4 + z), 1.25, 20 + i, a)
for x in range(-6, 34, 5):
    for k, y in enumerate((9.6, 19.0)): loaf((x + rng.normal(0, .3), y, z1 - 4), 4.4, 4.2 + rng.normal(0, .3), 3.4, 40 + x + k, rng.normal(0, .1) + PI / 2 * (k == 1), 3 if k else 1)
b.lathe([(0, 27.0), (.9, 26.7), (1.35, 25.7), (1.0, 24.5), (0, 24.1)], 16, 'bulb', at=(14, 0, zf + 10))
b.tube([(14, 27, zf + 10), (14, 44, zf + 10)], .1, 6, 'soot')
bakery = b.object('bakery', 9); sharp(bakery, 45); out.append(bakery)

# ---- Wire cooling rack under the first waffles.
b = Builder()
for z in np.linspace(-2.05, 2.05, 9): b.tube([(-6.5, -.50, z), (-6.3, -.47, z), (26.2, -.47, z), (26.4, -.50, z)], .032, 6, 'metal')
for x in np.arange(-6.4, 26.6, 2.05): b.tube([(x, -.535, -2.15), (x, -.535, 2.15)], .04, 6, 'metal')
for x in (-5.5, 5, 15.5, 25.5):
    for z in (-2.0, 2.0): b.tube([(x, -.5, z), (x, -.84, z)], .055, 7, 'metal')
out.append(b.object('rack'))

# ---- Roof window: lead flashing, iron frame, warm room under the glass. Lies on the slope like a slate.
b = Builder()
b.box((-1.6, -.2, -7.6), (17.6, .35, 7.6), 'lead', bevel=.12)
for lo, hi in (((0, .2, -6), (16, 1.6, -5.1)), ((0, .2, 5.1), (16, 1.6, 6)), ((0, .2, -6), (.9, 1.6, 6)), ((15.1, .2, -6), (16, 1.6, 6))): b.box(lo, hi, 'paint', bevel=.1)
for z in (-1.75, 1.75): b.box((.5, 1.05, z - .16), (15.5, 1.55, z + .16), 'paint', bevel=.05)
b.box((7.8, 1.05, -5.5), (8.2, 1.5, 5.5), 'paint', bevel=.05)
b.add([(.8, 1.25, -5.2), (.8, 1.25, 5.2), (15.2, 1.25, 5.2), (15.2, 1.25, -5.2)], [(0, 1, 2, 3)], 'glowpane')
out.append(b.object('skylight', 8)); sharp(out[-1], 40)

# ---- Dormer window: x out of the roof, y up. Its back runs into the slope.
b = Builder()
W, H, D = 9.5, 17, 34
b.box((-D, -12, -W), (0, H, W), 'lead')
b.box((-.2, -9, -W - .5), (.5, H, -W + 1.6), 'paint', bevel=.12); b.box((-.2, -9, W - 1.6), (.5, H, W + .5), 'paint', bevel=.12)
b.box((-.2, H - 2.4, -W - .5), (.7, H, W + .5), 'paint', bevel=.12); b.box((-.2, -9, -W - .5), (1.4, -5.6, W + .5), 'stone', bevel=.15)
b.box((.1, 3.4, -W), (.65, 4.6, W), 'paint', bevel=.08); b.box((.1, -5.6, -.35), (.5, H - 2, .35), 'paint', bevel=.05)
b.add([(.2, -5.6, -W + 1.5), (.2, -5.6, W - 1.5), (.2, H - 2.3, W - 1.5), (.2, H - 2.3, -W + 1.5)], [(0, 3, 2, 1)], 'glowpane')
for s in (-1, 1):  # boards the slates are nailed to
    v = [(-D, H + 8.4, 0), (2.2, H + 8.4, 0), (2.2, H - .6, s * (W + 2.2)), (-D, H - .6, s * (W + 2.2))]
    b.add(v + [(x, y - .7, z) for x, y, z in v], [(0, 1, 2, 3), (4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6)], 'soot')
b.add([(.3, H - .4, -W), (.3, H - .4, W), (.3, H + 7.8, 0)], [(0, 1, 2)], 'white')
b.tube([(-D, H + 8.5, 0), (2.4, H + 8.5, 0)], .55, 8, 'lead')
out.append(b.object('dormer', 14, smooth=False))

# ---- Paper flag on a cocktail stick. It says: hop here.
b = Builder()
b.tube([(0, -.25, 0), (0, 1.9, 0), (0, 2.0, 0)], [.028, .028, .006], 8, 'wood')
# An orange pennant with one cream band by the stick.
col = np.array([(.84, .80, .70) if i in (3, 4) else (.88, .20, .025) for i in range(19) for j in range(7)], float)
sheet(b, 19, 7, lambda u, w: (-.03 - u * 1.12, 1.87 - .33 + (.5 - w) * .66 * (1 - u * .97) - .05 * u, .05 * math.sin(u * 5.5) * u + .02 * math.sin(w * 4 + u * 3)), 'paper', .006, col)
b.tube([(0, 1.28, 0), (0, 1.88, 0)], .036, 8, 'paper', (.88, .20, .025))
out.append(b.object('flag'))

# ---- Finish: two skewers with a string of paper bunting between them. The road passes through along x.
b = Builder()
HW = 2.32
for s in (-1, 1): b.tube([(0, -.6, s * HW), (.02, 1.6, s * (HW + .02)), (0, 3.7, s * (HW - .03)), (0, 3.95, s * (HW - .03))], [.055, .055, .05, .01], 10, 'wood')
line = lambda t: np.array([0, 3.52 - .62 * (1 - (2 * t - 1) ** 2), (2 * t - 1) * HW])
b.tube([line(t) for t in np.linspace(0, 1, 25)], .016, 6, 'twine')
hues = [(.74, .07, .05), (.86, .80, .68), (.05, .19, .36), (.80, .48, .06), (.09, .28, .16)]
for i in range(9):
    t0, t1 = (i + .12) / 9, (i + .88) / 9
    sway = rng.normal(0, .06)
    sheet(b, 7, 9, lambda u, w: line(t0 + (t1 - t0) * (.5 + (u - .5) * (1 - w * .985))) + np.array([w * (.05 + sway) + .03 * math.sin(u * 3 + i), -w * .56 + .01, 0]), 'paper', .006, hues[i % 5])
for s in (-1, 1):
    for k in range(4):
        t = np.linspace(0, 2 * PI, 15)
        b.tube(np.stack([np.cos(t) * .07, 3.47 + k * .03 + .02 * np.sin(t), s * (HW - .03) + np.sin(t) * .07], 1), .014, 6, 'twine')
out.append(b.object('bunting'))

# ---- Sugar crystal: a few blocks grown into each other, like coffee sugar.
b = Builder()
for i, (s, at, r) in enumerate([((.105, .125, .10), (0, .115, 0), (.12, .4, .08)), ((.075, .085, .08), (.105, .075, .03), (.3, 1.1, -.2)), ((.07, .07, .075), (-.09, .065, .055), (-.25, .2, .3)), ((.055, .06, .055), (.01, .055, -.115), (.1, .8, .35)), ((.045, .055, .05), (.03, .245, .02), (.5, .3, .4))]):
    v, f = bevel_box(np.array(s), .014)
    b.add(turned(v, *r) + np.array(at), f, 'crystal', (.5 + .5 * rng.random(), rng.random(), 1))
out.append(b.object('crystal', .4)); sharp(out[-1], 25)

# ---- Lost things that show how small this is.
b = Builder()  # shirt button, 1.1 across
b.lathe([(0, .05), (.36, .05), (.40, .075), (.44, .105), (.50, .11), (.545, .085), (.55, .05), (.52, .01), (.44, 0), (0, 0)], 48, 'pearl', (.80, .77, .70))
for a in range(4): b.lathe([(.062, .0535), (0, .0535)], 14, 'soot', at=(math.cos(a * PI / 2 + .78) * .15, 0, math.sin(a * PI / 2 + .78) * .15))
out.append(b.object('button')); sharp(out[-1], 50)
b = Builder()  # match, 4.6 cm
b.box((0, 0, -.022), (.92, .044, .022), 'wood', bevel=.004)
v = []; 
b.lathe([(0, -.075), (.022, -.066), (.036, -.03), (.038, .01), (.03, .05), (.016, .075), (0, .08)], 14, 'paper', (.50, .035, .03), at=(0, 0, 0))
m = 14 * 7; b.v[-1] = turned(b.v[-1], 0, 0, PI / 2) + np.array([.93, .022, 0])
out.append(b.object('match', 1))
b = Builder()  # clothes peg, 7.5 cm
for s in (-1, 1):
    prof = [(0, .035), (.5, .10), (.62, .06), (.72, .10), (1.5, .115), (1.5, .015), (.7, .012), (.3, .012), (0, .012)]
    v = [(x - .75, s * y + (.11 if s > 0 else -.0), z) for z in (-.1, .1) for x, y in prof]; k = len(prof)
    b.add(np.array(v) + np.array([0, .13, 0]), [tuple(range(k)), tuple(range(k, 2 * k))] + [(j, (j + 1) % k, (j + 1) % k + k, j + k) for j in range(k)], 'wood')
t = np.linspace(0, 7 * 2 * PI, 90); b.tube(np.stack([-.08 + .085 * np.cos(t), .185 + .085 * np.sin(t), np.linspace(-.12, .12, 90)], 1), .011, 5, 'metal')
out.append(b.object('peg', 1)); sharp(out[-1], 40)
b = Builder()  # thimble
th = [(.20, .46), (.19, .50), (.13, .53), (0, .54)]
b.lathe([(.235, 0), (.262, .012), (.262, .05), (.243, .062), (.236, .10), (.215, .40)] + th + [(0, .515), (.18, .47), (.222, .02), (.235, 0)], 48, 'brass')
for r in range(7):
    for a in range(26):
        ang = (a + r % 2 * .5) / 26 * 2 * PI; y = .13 + r * .043; rr = .236 - (y - .1) * .07
        b.lathe([(.0085, 0), (0, 0)], 6, 'soot', at=(0, 0, 0)); b.v[-1] = turned(b.v[-1], 0, 0, -PI / 2) ; b.v[-1] = turned(b.v[-1] + np.array([rr + .0025, 0, 0]), 0, -ang, 0) + np.array([0, y, 0])
out.append(b.object('thimble')); sharp(out[-1], 45)
b = Builder()  # plane-tree leaf, dry and curled, 2.4 across
def lobes(a): return .55 + .45 * max(0, math.cos(2.5 * a)) ** .7 + .06 * math.cos(17 * a)
def leaf(u, w):
    a = (w * 2 - 1) * 2.75
    r = u * lobes(a) * 1.25 * (1 - .25 * abs(a) / 2.75)
    return (r * math.cos(a), .20 * r * r * (1 + .5 * math.sin(3 * a)) + .05 * math.sin(5 * a + 4 * r) * r, r * math.sin(a))
nu, nv = 12, 61
tone = np.array([(.5 + .5 * abs(math.cos(2.5 * (j / (nv - 1) * 2 - 1) * 2.75)) ** 14, i / (nu - 1), 1) for i in range(nu) for j in range(nv)])
sheet(b, nu, nv, leaf, 'leaf', .008, tone)
b.tube([(0, .01, 0), (-.5, .07, .04), (-1.0, .22, .12)], [.03, .022, .034], 7, 'leaf', (1, 0, 1))
out.append(b.object('leaf', 1.5))
b = Builder()  # saucer with a gold line, 15 cm
b.lathe([(0, .10), (.55, .10), (.62, .13), (.80, .13), (.86, .12), (1.15, .17), (1.42, .30), (1.50, .345), (1.515, .335), (1.44, .265), (1.17, .13), (.88, .06), (.86, 0), (.78, 0), (.76, .05), (0, .05)], 96, 'china', (1, 1, 0))
c = b.c[-1] = np.array(b.c[-1]).copy(); c[96 * 6:96 * 8, 2] = 1; c[96 * 3:96 * 4, 2] = 1
out.append(b.object('saucer', 2)); sharp(out[-1], 60)
b = Builder()  # tea towel hanging from y = 0, 40 wide
sheet(b, 25, 25, lambda u, w: ((u - .5) * 14, -w * 18, .55 * math.sin(u * 13 + .8 * math.sin(w * 3)) * (.25 + w) + .4 * math.sin(w * 5 + u * 2) * w), 'cloth', .06, (1, 1, 1))
out.append(b.object('towel', 6))
# ---- A gull or pigeon far off: two bent wings and a body, flapped in the shader.
b = Builder()
b.add([(1, 0, 0), (0, .12, -.16), (-1, 0, 0), (0, .12, .16), (0, -.14, 0)], [(0, 1, 2, 3), (0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0)], 'bird')
for s in (-1, 1): b.add([(.35, .05, s * .1), (.45, .05, s * 1.2), (-.1, .05, s * 2.4), (-.3, .05, s * 1.1), (-.35, .05, s * .1)], [(0, 1, 3, 4), (1, 2, 3)], 'bird')
out.append(b.object('bird', smooth=False))

export(os.path.join(BUILD, 'sill.glb'), out)
for o in out: print('  ', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
