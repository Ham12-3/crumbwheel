"""Builds the clock tower for level 5, to our own design. Run: blender --background --python art/blender/tower.py
One unit is about 5 cm. The tower is a square with its corners cut off, 47 across. Walls look along +z and stand on z = 0;
x runs along the wall. Brass, enamel and copper share the tea things' material: colour is the paint, uv.x how rough, uv.y how metallic."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import numpy as np
from kit import *

clear()
rng = np.random.default_rng(55)
out = []
PI = math.pi
HALF, CUT = 23.5, 8.0
FACE, CORNER, STOREY = 2 * (HALF - CUT), CUT * math.sqrt(2), 10.0
KIND = {'brass': (.30, 1), 'deck': (.46, 1), 'gold': (.20, 1), 'enamel': (.22, 0), 'iron': (.5, .05), 'copper': (.62, .05), 'lead': (.7, .05)}
DECK = (.62, .31, .075)
BRASS, GOLD, INK, CREAM = (.72, .46, .17), (.86, .58, .22), (.016, .024, .05), (.84, .79, .68)
STONE, BRICK = 7.0, 7.0

class Metal(Builder):
    def add(self, verts, faces, mat='brass', color=BRASS, face_uvs=None):
        super().add(verts, faces, 'teaware', color, [[KIND[mat]] * len(f) for f in faces])
    def object(self, name, uv_scale=1, **more):
        return super().object(name, uv_scale, **more)

def done(b, name, scale=None, angle=40):
    ob = b.object(name, scale) if scale else b.object(name)
    sharp(ob, angle); out.append(ob)

def turn_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def turn_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

def block(b, x0, x1, y0, y1, depth, mat, color, bev=.09, back=-.3):
    """A stone or brick seen only from the front: a face, and four slopes going back into the wall."""
    d = depth + rng.normal(0, .025)
    v = [(x0, y0, back), (x1, y0, back), (x1, y1, back), (x0, y1, back), (x0, y0, d - bev), (x1, y0, d - bev), (x1, y1, d - bev), (x0, y1, d - bev),
         (x0 + bev, y0 + bev, d), (x1 - bev, y0 + bev, d), (x1 - bev, y1 - bev, d), (x0 + bev, y1 - bev, d)]
    f = [(8, 9, 10, 11)] + [q for i in range(4) for q in ((4 + i, 4 + (i + 1) % 4, 8 + (i + 1) % 4, 8 + i), (i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i))]
    b.add(v, f, mat, color)

def tone():
    """What the brick material reads: how light, how red, how sooty."""
    return (rng.uniform(.35, 1), rng.uniform(0, 1), rng.uniform(.3, .75))

def course(b, y, x0, x1, depth=.95):
    """A moulded band of stone right along a wall."""
    prof = [(0, -.3), (0, depth * .55), (.28, depth * .7), (.4, depth), (.95, depth), (1.15, depth * .75), (1.2, -.3)]
    n = max(1, round((x1 - x0) / 7.8))
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n + .03, x0 + (x1 - x0) * (i + 1) / n - .03
        v = [(x, y + h, z) for x in (a, c) for h, z in prof]
        m = len(prof)
        b.add(v, [(j, (j + 1) % m, m + (j + 1) % m, m + j) for j in range(m)] + [tuple(range(m - 1, -1, -1)), tuple(range(m, 2 * m))], 'stone')

# ---- One storey of one wall: brick between stone quoins, with a band of stone under it.
def face(b, fine=True):
    x = FACE / 2
    course(b, 0, -x, x)
    long, tall = 4.75, 1.466
    if fine:
        for row in range(6):
            y0 = 1.2 + row * tall
            quoin = 3.4 if row // 2 % 2 else 2.2
            if row % 2 == 0:
                for s in (-1, 1): block(b, min(s * x, s * (x - quoin)) + .04, max(s * x, s * (x - quoin)) - .04, y0 + .05, y0 + 2 * tall - .05, .42, 'stone', (1, 1, 1), .13)
            a = -x + quoin - (row % 2) * long / 2
            while a < x - quoin:
                lo, hi = max(a, -x + quoin), min(a + long, x - quoin)
                if hi - lo > .5: block(b, lo + .07, hi - .07, y0 + .06, y0 + tall - .06, .16, 'brick', tone())
                a += long
    else:
        b.box((-x, 1.2, -.3), (x, STOREY, .14), 'brick', (.6, .5, .5))
b = Builder(); face(b); done(b, 'towerFace', BRICK)
b = Builder(); face(b, False); done(b, 'towerFaceFar', BRICK)

# ---- The cut corner: big smooth stones.
def corner(b, fine=True):
    x = CORNER / 2
    course(b, 0, -x - .35, x + .35)
    if fine:
        for row in range(3):
            y0, tall = 1.2 + row * 2.933, 2.933
            cuts = [-x, -x * .32, x * .45, x] if row % 2 else [-x, x * .1, x]
            for p, q in zip(cuts, cuts[1:]): block(b, p + .05, q - .05, y0 + .06, y0 + tall - .06, .36, 'stone', (1, 1, 1), .14)
    else: b.box((-x, 1.2, -.3), (x, STOREY, .3), 'stone')
b = Builder(); corner(b); done(b, 'towerCorner', STONE)
b = Builder(); corner(b, False); done(b, 'towerCornerFar', STONE)

# ---- A lancet window with a stone surround and leaded panes. Its sill is y = 0.
def arch(w, h, n=9):
    """Up one side, over a pointed top, down the other."""
    r = w * 1.25
    side = [(w / 2 - r + r * math.cos(t), h + r * math.sin(t)) for t in np.linspace(0, math.acos((r - w / 2) / r), n)]
    return [(w / 2, 0)] + side + [(-x, y) for x, y in side[-2::-1]] + [(-w / 2, 0)]
b = Builder()
inner, outer = arch(3.0, 4.0), arch(4.4, 4.0)
m = len(inner)
for z0, z1, p, q in ((.75, .75, inner, outer), (.75, -.2, outer, outer), (-.05, .75, inner, inner)):
    v = [(x, y, z0) for x, y in p] + [(x, y, z1) for x, y in q]
    b.add(v, [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)], 'stone')
b.box((-2.7, -.7, -.2), (2.7, 0, 1.15), 'stone', bevel=.1)
b.add([(x, y, .2) for x, y in inner], [tuple(range(m))], 'pane')
for x in (-.5, .5): b.box((x - .05, 0, .16), (x + .05, 5.6, .32), 'metal')
for y in (1.3, 2.6, 3.9): b.box((-1.5, y - .05, .16), (1.5, y + .05, .32), 'metal')
done(b, 'towerWindow', STONE)

# ---- Dials. Cream enamel, dark strokes for the hours, a brass rim. No numbers and no maker: it is nobody's clock but ours.
def ring(b, r0, r1, z0, z1, mat, color, seg=64, at=(0, 0)):
    a = np.arange(seg) / seg * 2 * PI
    v = [(at[0] + r * math.cos(t), at[1] + r * math.sin(t), z) for r, z in ((r0, z0), (r0, z1), (r1, z1), (r1, z0)) for t in a]
    b.add(v, [(k * seg + j, k * seg + (j + 1) % seg, (k + 1) * seg + (j + 1) % seg, (k + 1) * seg + j) for k in range(3) for j in range(seg)], mat, color)
def disc(b, r, z, mat, color, seg=64, at=(0, 0)):
    b.add([(at[0] + r * math.cos(j / seg * 2 * PI), at[1] + r * math.sin(j / seg * 2 * PI), z) for j in range(seg)], [tuple(range(seg))], mat, color)
def bar(b, angle, r0, r1, w0, w1, z0, z1, mat, color):
    """A stroke pointing outwards. Angle 0 is twelve o'clock, and it goes round clockwise."""
    c, s = math.cos(angle), math.sin(angle)
    v = [(u * c + r * s, r * c - u * s, z) for z in (z0, z1) for u, r in ((-w0, r0), (w0, r0), (w1, r1), (-w1, r1))]
    b.add(v, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, color)
def dial(b, r, z, seg=72):
    disc(b, r * .93, z, 'enamel', CREAM, seg)
    ring(b, r * .9, r, z - .3, z + .28, 'brass', BRASS, seg)
    ring(b, r * .60, r * .615, z, z + .02, 'enamel', INK, seg); ring(b, r * .845, r * .86, z, z + .02, 'enamel', INK, seg)
    for h in range(12):
        big = h % 3 == 0
        bar(b, h * PI / 6, r * .64, r * .82, r * (.045 if big else .02), r * (.06 if big else .032), z, z + .05, 'enamel', INK)
        if big: bar(b, h * PI / 6, r * .5, r * .56, r * .03, r * .001, z, z + .05, 'gold', GOLD)
    for k in range(60):
        if k % 5: bar(b, k * PI / 30, r * .86, r * .885, r * .006, r * .006, z, z + .03, 'enamel', INK)
    # A sunburst in the middle.
    for k in range(16): bar(b, k * PI / 8 + .1, r * .12, r * (.42 if k % 2 else .3), r * .035, r * .002, z, z + .03, 'gold', GOLD)

# The small dials the road runs past. Each has an axle that comes out to meet the hand.
b = Metal(); dial(b, 4.75, 1.35)
ring(b, 4.7, 5.35, -.3, 1.45, 'iron', (.2, .19, .175), 72)
for z0, z1, r in ((1.3, 3.55, .3), (1.3, 1.75, .75), (3.2, 3.5, .55)):
    a = np.arange(18) / 18 * 2 * PI
    v = [(r * math.cos(t), r * math.sin(t), z) for z in (z0, z1) for t in a]
    b.add(v, [(j, (j + 1) % 18, 18 + (j + 1) % 18, 18 + j) for j in range(18)] + [tuple(range(18, 36))], 'brass', BRASS)
done(b, 'dial')

# ---- The hand you ride: 8 long, flat on both sides, held in the middle, so either side can be the road. Its middle is .35 down.
b = Metal()
R = 4.0
def wide(x):
    t = min(1, max(0, (abs(x) - 3.45) / .55)); return 1.34 - .5 * t * t
xs = np.concatenate([np.linspace(-R, -3.45, 6), np.linspace(-3.0, 3.0, 13), np.linspace(3.45, R, 6)])
for up in (1, -1):
    top, under = up * .35, up * .22
    for x0, x1 in zip(xs, xs[1:]):
        w0, w1 = wide(x0), wide(x1)
        for lo, hi, mat, col in ((-1, -.8, 'enamel', INK), (-.8, -.72, 'gold', GOLD), (-.72, .72, 'deck', DECK), (.72, .8, 'gold', GOLD), (.8, 1, 'enamel', INK)):
            y = top + up * (0 if mat == 'deck' else .012)
            b.add([(x0, y, lo * w0), (x1, y, lo * w1), (x1, y, hi * w1), (x0, y, hi * w0)], [(0, 1, 2, 3)], mat, col)
        b.add([(x0, under, -w0), (x1, under, -w1), (x1, under, w1), (x0, under, w0)], [(0, 1, 2, 3)], 'iron', INK)
        for s in (-1, 1): b.add([(x0, top, s * w0), (x1, top, s * w1), (x1, under, s * w1), (x0, under, s * w0)], [(0, 1, 2, 3)], 'gold', GOLD)
    # Arrowheads let into the brass show which way it carries you, and give the wheel something to grip.
    for x in (-2.7, -1.5, 1.5, 2.7):
        for s in (-1, 1):
            d = 1 if x > 0 else -1
            b.add([(x - .32 * d, top + up * .004, s * .62), (x - .1 * d, top + up * .004, s * .62), (x + .34 * d, top + up * .004, 0), (x + .12 * d, top + up * .004, 0)], [(0, 1, 2, 3)], 'enamel', INK)
for s in (-R, R):
    b.add([(s, -.35, -.84), (s, .35, -.84), (s, .35, .84), (s, -.35, .84)], [(0, 1, 2, 3)], 'gold', GOLD)
# Open scrollwork between the two decks.
for z in (-1.16, 1.16):
    for x in np.arange(-3.3, 3.31, .6):
        if abs(x) < .8: continue
        t = np.linspace(0, 2 * PI, 13)
        b.tube([(x + .2 * math.cos(a), .2 * math.sin(a), z) for a in t], .035, 5, 'gold', GOLD)
    a = np.arange(28) / 28 * 2 * PI
    v = [(r * math.cos(t), r * math.sin(t), z + s) for r, s in ((.0, .12), (.5, .12), (.5, -.12), (.0, -.12)) for t in a]
    b.add(v, [(k * 28 + j, k * 28 + (j + 1) % 28, (k + 1) * 28 + (j + 1) % 28, (k + 1) * 28 + j) for k in range(3) for j in range(28)], 'brass', BRASS)
# A toothed wheel behind it turns with it, between the hand and the wall.
teeth, zc = 28, -2.35
prof = [(1.62, 0), (1.62, .3), (1.92, .38), (1.92, .62), (1.62, .7)]
rim = [(r * math.cos((k + u) / teeth * 2 * PI), r * math.sin((k + u) / teeth * 2 * PI)) for k in range(teeth) for r, u in prof[1:]]
m = len(rim)
inner = [(1.3 * math.cos(math.atan2(y, x)), 1.3 * math.sin(math.atan2(y, x))) for x, y in rim]
v = [(x, y, zc + z) for p, z in ((inner, -.13), (rim, -.13), (rim, .13), (inner, .13)) for x, y in p]
b.add(v, [(k * m + j, k * m + (j + 1) % m, ((k + 1) % 4) * m + (j + 1) % m, ((k + 1) % 4) * m + j) for k in range(4) for j in range(m)], 'brass', BRASS)
for k in range(5):
    bar(b, k * 2 * PI / 5, .2, 1.36, .15, .1, zc - .08, zc + .08, 'brass', BRASS)
    bar(b, k * 2 * PI / 5, 1.36, .2, .1, .15, zc + .08, zc - .08, 'brass', BRASS)
done(b, 'clockhand', angle=30)

# ---- A pendulum. It hangs from y = 0; the middle of the bob is 4.15 down.
b = Metal()
b.tube([(0, 0, 0), (0, -3.6, 0)], .05, 8, 'brass', BRASS)
for z in (-.17, .17): b.tube([(0, -.5, z), (0, -3.3, z)], .035, 6, 'iron', (.3, .3, .32))
for y in (-.5, -1.9, -3.3): b.box((-.07, y - .05, -.24), (.07, y + .05, .24), 'brass', BRASS)
seg, rows = 40, []
for r, x in ((0, -.24), (.35, -.22), (.62, -.14), (.74, -.05), (.76, 0), (.74, .05), (.62, .14), (.35, .22), (0, .24)): rows.append([(x, -4.15 + r * math.sin(j / seg * 2 * PI), r * math.cos(j / seg * 2 * PI)) for j in range(seg)])
v = [p for q in rows for p in q]
b.add(v, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(rows) - 1) for j in range(seg)], 'gold', GOLD)
b.lathe([(0, -5.12), (.07, -5.05), (.1, -4.95), (.05, -4.88)], 10, 'brass', BRASS)
b.box((-.22, -.12, -.3), (.22, .16, .3), 'iron', INK, bevel=.04)
done(b, 'pendulum', angle=40)

# ---- The iron arm a pendulum hangs from: from the wall at x = 0 out along +x, 9 long, with a scroll under it.
b = Metal()
IRON = (.03, .034, .045)
b.box((-.2, -.2, -.2), (9, .2, .2), 'iron', IRON, bevel=.05)
b.box((-.1, -4.4, -.6), (.25, .7, .6), 'iron', IRON, bevel=.06)
b.tube([(.1, -4, 0), (1.6, -3.4, 0), (3.2, -2.1, 0), (4.3, -.8, 0), (4.7, -.1, 0)], .16, 8, 'iron', IRON)
b.tube([(1.5 + .75 * (1 - k / 26) * math.cos(k * .42), -1.3 + .75 * (1 - k / 26) * math.sin(k * .42), 0) for k in range(24)], .09, 6, 'iron', IRON)
b.lathe([(0, .7), (.12, .62), (.2, .45), (.1, .3), (.1, .2)], 10, 'gold', GOLD, (8.8, 0, 0))
done(b, 'arm', angle=45)

# ---- Everything above the road: a gallery, the four great dials, an open belfry with its bell, and a copper cap. Its foot is y = 0.
def octagon(half, cut):
    h, k = half, half - cut
    return [(h, -k), (h, k), (k, h), (-k, h), (-h, k), (-h, -k), (-k, -h), (k, -h)]
def stack(b, rows, mat, color=(1, 1, 1)):
    """An eight-sided shape from rows of (half width, height). Every row keeps the tower's plan."""
    v = [(x, y, z) for w, y in rows for x, z in octagon(w, w * CUT / HALF)]
    b.add(v, [(i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j) for i in range(len(rows) - 1) for j in range(8)], mat, color)
b = Builder()
stack(b, [(23.4, -.4), (23.9, .2), (24.2, 1.2), (25.2, 2.2), (26.4, 3.0), (26.6, 3.2), (26.6, 4.3), (26.2, 4.5), (22.4, 4.5)], 'stone')
stack(b, [(26.2, 7.2), (26.4, 7.4), (26.4, 7.9), (26.1, 8.1), (25.1, 8.1), (24.9, 7.9), (24.9, 7.2), (26.2, 7.2)], 'stone')
corners = octagon(25.7, 8.75)
for (x0, z0), (x1, z1) in zip(corners, corners[1:] + corners[:1]):
    n = max(2, round(math.hypot(x1 - x0, z1 - z0) / 2.1))
    for i in range(n):
        t = i / n
        post = i == 0
        b.lathe([(.85, 4.4), (.85, 8.8), (.95, 9), (.5, 9.6), (.0, 10.3)] if post else [(.42, 4.4), (.3, 4.9), (.55, 5.9), (.24, 6.8), (.4, 7.25)], 8 if not post else 10, 'stone', at=(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t))
# The clock stage, a little narrower.
stack(b, [(21.4, 4.4), (21.4, 6.2), (20.8, 6.6), (20.8, 29.2), (21.4, 29.7), (22.6, 30.6), (22.8, 31.6), (22.6, 32), (17, 32.6)], 'stone')
def around(b, make):
    """Puts the same thing on all four sides."""
    p = Builder(); make(p)
    v, c = np.concatenate(p.v), np.concatenate(p.c)
    for q in range(4):
        for k, mat in enumerate(p.mats):
            some = [i for i, m in enumerate(p.m) if m == k]
            Builder.add(b, v @ turn_y(q * PI / 2).T, [p.f[i] for i in some], mat, c, [p.u[i] for i in some])
def quoins(p):
    for s in (-1, 1):
        for k in range(9): block(p, s * 12.6 - 1.25, s * 12.6 + 1.25, 6.4 + k * 2.53 + .05, 6.4 + (k + 1) * 2.53 - .05, 20.8 + (.75 if k % 2 else .55), 'stone', (1, 1, 1), .16, back=20.5)
around(b, quoins)
# The belfry: eight piers with pointed arches between them.
stack(b, [(16.8, 32.4), (17.2, 32.8), (17.2, 34.6), (16.2, 34.8), (12, 34.8)], 'stone')
for x, z in octagon(15.2, 5.2): b.lathe([(2.0, 34.6), (2.0, 35.6), (1.65, 36), (1.65, 47), (2.0, 47.6), (2.0, 48.6)], 8, 'stone', at=(x, 0, z))
stack(b, [(16.4, 48.4), (17.0, 48.9), (17.0, 50.2), (18.4, 51.2), (18.8, 52.2), (18.6, 52.8), (15, 53)], 'stone')
done(b, 'towerTop', 9, 35)

# Copper, brass and enamel up there.
b = Metal()
GREEN = (.10, .27, .21)
cap = [(17.6, 52.7), (17.2, 53.6), (15.4, 55.4), (12.9, 58.2), (11.0, 61.6), (9.8, 65.4), (8.4, 68.8), (6.2, 71.8), (3.9, 74.0), (2.4, 76.0), (1.6, 78.6), (1.1, 82)]
v = [(x, y, z) for w, y in cap for x, z in octagon(w, w * CUT / HALF)]
shade = np.array([np.array(GREEN) * (.75 + .5 * rng.random()) + np.array([.02, .03, .03]) * (y - 52) / 30 for x, y, z in v])
b.add(v, [(i * 8 + j, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j) for i in range(len(cap) - 1) for j in range(8)], 'copper', shade)
for j in range(8):
    b.tube([(octagon(w, w * CUT / HALF)[j][0], y + .1, octagon(w, w * CUT / HALF)[j][1]) for w, y in cap], .26, 6, 'copper', (.07, .19, .15))
b.lathe([(1.0, 81.6), (1.9, 82.4), (2.2, 83.6), (1.8, 84.9), (.7, 85.7), (.4, 86.4), (.4, 94)], 18, 'gold', GOLD)
for s in ((1, 0), (-1, 0), (0, 1), (0, -1)): b.tube([(0, 88.2, 0), (s[0] * 3, 88.2, s[1] * 3)], .16, 6, 'gold', GOLD); b.lathe([(0, -.5), (.45, 0), (0, .5)], 8, 'gold', GOLD, (s[0] * 3.2, 88.2, s[1] * 3.2))
# The weathervane is a mouse on a biscuit.
b.tube([(-4.4, 92.2, 0), (4.6, 92.2, 0)], .17, 6, 'gold', GOLD)
b.add([(4.4, 93.1, 0), (6.2, 92.2, 0), (4.4, 91.3, 0)], [(0, 1, 2)], 'gold', GOLD); b.add([(-4.2, 93.2, 0), (-6, 93.4, 0), (-5.3, 92.2, 0), (-6, 91, 0), (-4.2, 91.2, 0)], [(0, 1, 2, 3, 4)], 'gold', GOLD)
ring(b, 0, 1.5, -.18, .18, 'gold', GOLD, 28, (0, 94.0))
def egg(cx, cy, rx, ry, tilt=0, n=18):
    t = np.arange(n) / n * 2 * PI; c, s = math.cos(tilt), math.sin(tilt)
    p = [(cx + rx * math.cos(a) * c - ry * math.sin(a) * s, cy + rx * math.cos(a) * s + ry * math.sin(a) * c) for a in t]
    v = [(x, y, z) for z in (-.16, .16) for x, y in p]
    b.add(v, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)], 'gold', GOLD)
egg(-.05, 96.6, .85, 1.35, .12); egg(.55, 98.2, .85, .55, -.15); egg(.05, 98.95, .5, .55); egg(-.15, 95.6, .5, .3)
b.tube([(-.7, 95.8, 0), (-1.6, 95.3, 0), (-2.5, 95.9, 0), (-3.2, 97, 0)], .1, 5, 'gold', GOLD)
# The bell, green with age, on a beam.
b.lathe([(4.6, 37.2), (4.7, 37.8), (3.7, 39.3), (3.0, 41.8), (2.7, 44), (1.8, 45.3), (0, 45.6)], 30, 'copper', (.16, .2, .12)); b.lathe([(4.3, 37.2), (3.0, 40), (0, 44)], 30, 'copper', (.05, .06, .05))
b.box((-13, 45.6, -.7), (13, 47, .7), 'iron', (.08, .05, .03)); b.lathe([(0, 35.9), (.8, 36.6), (.5, 37.4), (.2, 41)], 12, 'iron', INK)
def great(p):
    r, y = 9.6, 18.0
    q = Metal(); dial(q, r, 21.15, 96)
    # Twenty to nine or so: the great clock itself keeps still.
    for angle, long, w, z in ((262 / 180 * PI, .56, .055, 21.6), (242 / 180 * PI, .82, .038, 21.9)):
        bar(q, angle, -.18 * r, long * r, w * r * .6, w * r, z, z + .16, 'enamel', INK); bar(q, angle, long * r, (long + .13) * r, w * r * 1.7, .01, z, z + .16, 'enamel', INK)
    disc(q, r * .06, 22.2, 'gold', GOLD, 24)
    for v, c in zip(q.v, q.c): v[:, 1] += y
    p.__dict__.update({k: getattr(q, k) for k in ('v', 'f', 'm', 'c', 'mats', 'u', 'n')})
around(b, great)
done(b, 'towerBrass', angle=32)

export(os.path.join(BUILD, 'tower.glb'), out)
for o in out: print('  ', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
