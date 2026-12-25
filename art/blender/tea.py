"""Builds the tea table for level 4. Run: blender --background --python art/blender/tea.py
One unit is about 5 cm, so the pot is about 20 cm across. Everything on the table shares one material:
the vertex colour is the paint, uv.x how rough it is and uv.y how metallic. Where uv.y is between .1 and .9 the china is
hand-painted instead: uv.x goes half way round, and uv.y runs up the flowers in spray_m.png."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import numpy as np
from kit import *

clear()
rng = np.random.default_rng(13)
out = []
PI = math.pi
KIND = {'china': (.10, 0), 'gold': (.22, 1), 'cake': (.85, 0), 'icing': (.45, 0), 'jam': (.12, 0), 'linen': (.95, 0), 'wax': (.5, 0), 'leaf': (.4, 0), 'iron': (.5, .05)}
WHITE, GOLD, BLUE = np.array([.86, .81, .74]), np.array([.80, .53, .20]), np.array([.17, .25, .36])
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))

class Ware(Builder):
    def add(self, verts, faces, mat='china', color=WHITE, face_uvs=None):
        super().add(verts, faces, 'teaware', color, face_uvs or [[KIND[mat]] * len(f) for f in faces])
    def object(self, name, uv_scale=1, **more):
        # Without a scale the builder makes no texture layer at all.
        return super().object(name, uv_scale, **more)
    def ball(self, at, r, mat, color, seg=12, rows=7):
        r = np.broadcast_to(np.asarray(r, float), (3,))
        a = np.linspace(-PI / 2, PI / 2, rows)
        v = np.array([[math.cos(t) * math.cos(j / seg * 2 * PI) * r[0], math.sin(t) * r[1], math.cos(t) * math.sin(j / seg * 2 * PI) * r[2]] for t in a for j in range(seg)])
        self.add(v + np.array(at), [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(rows - 1) for j in range(seg)], mat, color)

def flowers(angle, high, at, size):
    """How much paint is here: a bunch of one big flower, two small ones and leaves, laid flat on the china."""
    ink = np.zeros_like(angle)
    for a0, h0, k in at:
        x, y = ((angle - a0 + PI) % (2 * PI) - PI) / size, (high - h0) / size
        for cx, cy, r, petals in ((0, 0, .62, 5), (.85, .38, .34, 5), (-.8, -.25, .36, 5)):
            u, w = x * k - cx, y - cy
            d, t = np.hypot(u, w), np.arctan2(w, u)
            edge = r * (.74 + .26 * np.abs(np.cos(t * petals / 2)))
            petal = smooth(edge + .05, edge - .03, d) * (.45 + .55 * np.abs(np.sin(t * petals / 2)) ** .5) * (.55 + .45 * d / r)
            ink = np.maximum(ink, np.maximum(petal, smooth(r * .24, r * .12, d)))
        for cx, cy, turn in ((1.45, .1, .2), (1.75, .55, .6), (-1.35, .15, 2.7), (-1.55, -.4, 3.5), (.45, -.75, -1.1), (-.35, .85, 1.9), (1.2, -.45, -.5)):
            u, w = x * k - cx, y - cy
            p, q = u * math.cos(turn) + w * math.sin(turn), -u * math.sin(turn) + w * math.cos(turn)
            leaf = smooth(1.05, .85, np.hypot(p / .38, q / .15)) * (.5 + .5 * smooth(.0, .03, np.abs(q)))
            ink = np.maximum(ink, leaf * .85)
    return ink

SPRAY = 2.4  # how much wider than high the painted bunch is
def turned(b, profile, seg, paint=None, gold=(), wide=None, spray=None):
    """A lathe whose rows can be painted. `gold` names rows; `paint(angle, height)` gives ink; `wide(angle, height)` pushes the wall out."""
    p = np.asarray(profile, float)
    a = np.arange(seg) / seg * 2 * PI
    n = len(p)
    A, R, Y = np.tile(a, n), np.repeat(p[:, 0], seg), np.repeat(p[:, 1], seg)
    if wide is not None: R = R * wide(A, Y)
    v = np.stack([R * np.cos(A), Y, R * np.sin(A)], 1)
    ink = paint(A, Y)[:, None] if paint else 0
    c = np.broadcast_to(WHITE * (1 - ink) + BLUE * ink, (len(v), 3)).copy()
    rows = [[(i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg) for j in range(seg)] for i in range(n - 1)]
    marks = None
    if spray:
        # `spray` is the height of the middle of the flowers and the wall's radius there.
        up = lambda y: .15 + .7 * min(1, max(0, .5 + (y - spray[0]) / (PI * spray[1] / SPRAY)))
        half = lambda j: j * 2 / seg
        marks = [[(half(j) - (j >= seg // 2), up(p[i, 1])), (half(j) - (j >= seg // 2), up(p[i + 1, 1])), (half(j + 1) - (j >= seg // 2), up(p[i + 1, 1])), (half(j + 1) - (j >= seg // 2), up(p[i, 1]))] for i in range(n - 1) if i not in gold for j in range(seg)]
    b.add(v, [f for i, r in enumerate(rows) if i not in gold for f in r], 'china', c, marks)
    for i in gold: b.add(v[i * seg:(i + 2) * seg], [(j, seg + j, seg + (j + 1) % seg, (j + 1) % seg) for j in range(seg)], 'gold', GOLD)

def curve(keys, n):
    k = np.asarray(keys, float); k = np.concatenate([[2 * k[0] - k[1]], k, [2 * k[-1] - k[-2]]])
    rows = []
    for u in np.linspace(0, len(k) - 3 - 1e-9, n):
        i = int(u); t = u - i; a, b, c, d = k[i:i + 4]
        rows.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(rows)

def handle(b, keys, r, n=20, seg=9):
    path = curve(keys, n)
    b.tube(path, [r * (1.25 if i in (0, n - 1) else 1) for i in range(n)], seg, 'china', WHITE)

# ---- The flowers themselves: white paper, black ink. Two sprays go round each piece.
W, H = 512, 256
gx, gy = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H)
ink = flowers((gx - .5) * 4.4, (gy - .5) * 4.4 / SPRAY, [(0, 0, 1)], 1.0) * smooth(0, .04, gx) * smooth(1, .96, gx) * smooth(0, .05, gy) * smooth(1, .95, gy)
pic = bpy.data.images.new('spray', W, H, alpha=False, float_buffer=False); pic.colorspace_settings.name = 'Non-Color'
pic.pixels.foreach_set(np.dstack([ink, ink, ink, np.ones_like(ink)]).astype(np.float32).ravel())
pic.filepath_raw = os.path.join(BUILD, 'spray_m.png'); pic.file_format = 'PNG'; pic.save()

# ---- The teapot: footed and squat, spout along +x, standing on y = 0.
b = Ware()
body = curve([(.98, .30), (.92, .42), (1.35, .70), (1.86, 1.25), (2.0, 1.75), (1.78, 2.22), (1.42, 2.46), (1.40, 2.56)], 32)
turned(b, [(0, .06), (1.0, .06), (1.16, 0), (1.22, .05), (1.20, .12), (1.02, .24)], 72, gold=(3,))
turned(b, body, 72, spray=(1.5, 1.95))
turned(b, [(1.40, 2.56), (1.50, 2.62), (1.53, 2.67), (1.48, 2.71), (1.38, 2.70)], 72, gold=(1, 2))
turned(b, [(1.38, 2.70), (1.22, 2.80), (.92, 2.93), (.78, 2.96), (.79, 3.00), (.74, 3.02), (.60, 3.12), (.30, 3.22), (.13, 3.25), (.12, 3.32), (.22, 3.42), (.27, 3.55), (.22, 3.68), (.10, 3.75), (0, 3.76)], 48, gold=(3, 4))
spout = curve([(1.55, 1.05, 0), (2.15, 1.18, 0), (2.58, 1.62, 0), (2.82, 2.18, 0), (3.12, 2.52, 0), (3.34, 2.60, 0)], 26)
b.tube(spout, np.interp(np.linspace(0, 1, 26), [0, .25, .6, .9, 1], [.62, .47, .30, .215, .24]), 18, 'china', WHITE)
d = spout[-1] - spout[-2]; d /= np.linalg.norm(d)
ring = [spout[-1] + d * .0 + .235 * (math.cos(t) * np.array([-d[1], d[0], 0]) + math.sin(t) * np.array([0, 0, 1])) for t in np.linspace(0, 2 * PI, 19)]
b.tube(ring, .026, 6, 'gold', GOLD)
b.ball(spout[-1] + d * .012, (.17, .17, .17) * np.array([.25, 1, 1]), 'china', (.05, .03, .02), 12, 5)
handle(b, [(-1.62, 2.18, 0), (-2.25, 2.68, 0), (-2.85, 2.55, 0), (-2.92, 1.95, 0), (-2.62, 1.35, 0), (-2.15, .95, 0), (-1.72, 1.05, 0)], .155, 28, 10)
b.ball((-2.62, 2.76, 0), (.13, .17, .11), 'china', WHITE, 8, 5)
out.append(b.object('teapot')); sharp(out[-1], 50)

# ---- A footed cup, 1.5 high. Stood on its head, it is what the saucers turn on.
def cup(b, seg=48):
    wall = curve([(.40, .24), (.62, .34), (.98, .62), (1.16, .98), (1.28, 1.36), (1.38, 1.5)], 18)
    turned(b, [(0, .10), (.46, .10), (.62, 0), (.68, .03), (.66, .08), (.44, .17), (.40, .24)], seg // 2, gold=(3,))
    turned(b, wall, seg, spray=(.93, 1.15))
    turned(b, [(1.38, 1.5), (1.40, 1.525), (1.36, 1.53)], seg, gold=(0, 1))
    turned(b, [(1.36, 1.53), (1.24, 1.34), (1.10, .94), (.90, .60), (.55, .38), (0, .32)], seg // 2)
    handle(b, [(-1.18, 1.22, 0), (-1.62, 1.42, 0), (-1.95, 1.22, 0), (-1.86, .86, 0), (-1.50, .60, 0), (-1.02, .66, 0)], .075, 18, 7)
b = Ware(); cup(b); out.append(b.object('cup')); sharp(out[-1], 50)
b = Ware(); cup(b)
turned(b, [(1.17, 1.16), (1.12, 1.175), (.6, 1.18), (0, 1.18)], 40)
n = b.n; b.c[-1] = np.broadcast_to(np.array([.23, .075, .018]), b.c[-1].shape)
out.append(b.object('cupfull')); sharp(out[-1], 50)

# ---- The saucers you ride: flat, so a biscuit can roll on, with a swirl that shows which way it turns.
b = Ware()
seg, radii = 126, np.concatenate([[.0], np.linspace(.12, 2.40, 32), [2.44, 2.52, 2.56]])
A, R = np.tile(np.arange(seg) / seg * 2 * PI, len(radii)), np.repeat(radii, seg)
arm = (A * 6 / (2 * PI) + 1.05 * (R / 2.4) ** .8) % 1
swirl = smooth(.0, .07, arm) * smooth(.46, .36, arm) * smooth(.62, .80, R) * smooth(1.98, 1.84, R) * (.55 + .45 * smooth(.0, .4, arm))
band = np.maximum(smooth(2.06, 2.10, R) * smooth(2.36, 2.32, R) * (.45 + .4 * (np.sin(A * 42) * np.sin((R - 2.06) / .3 * PI * 2) > 0)), smooth(.40, .43, R) * smooth(.54, .51, R))
ink = np.clip(np.maximum(swirl, band) + flowers(A, R, [(0, .0, 0)], .3) * 0, 0, 1)[:, None]
Y = np.interp(R, [0, 2.3, 2.44, 2.52, 2.56], [-.012, -.012, -.004, .0, -.02])
v = np.stack([R * np.cos(A), Y, R * np.sin(A)], 1)
face = lambda i: [(i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg) for j in range(seg)]
last = len(radii) - 1
b.add(v, sum((face(i) for i in range(last - 2)), []), 'china', WHITE * (1 - ink) + BLUE * ink)
b.add(v, sum((face(i) for i in range(last - 2, last)), []), 'gold', GOLD)
turned(b, [(2.56, -.02), (2.52, -.07), (1.7, -.22), (1.05, -.30), (1.02, -.38), (.90, -.38), (.88, -.28), (0, -.28)], 84)
out.append(b.object('turnplate')); sharp(out[-1], 50)

# ---- Cream jug and sugar bowl.
b = Ware()
lip = lambda a, y: 1 + .34 * smooth(1.25, 1.95, y) * np.exp(-((a + PI) % (2 * PI) - PI) ** 2 / .16)
turned(b, [(0, .08), (.62, .08), (.74, 0), (.78, .06), (.60, .16)], 40, gold=(2,))
turned(b, curve([(.60, .16), (.95, .55), (1.06, .95), (.86, 1.40), (.80, 1.70), (.92, 1.98)], 22), 56, spray=(.95, 1.0), wide=lip)
turned(b, [(.92, 1.98), (.90, 2.0), (.74, 1.70), (.80, 1.2), (.6, .5), (0, .4)], 56, gold=(0,), wide=lip)
turned(b, [(.77, 1.52), (0, 1.52)], 40)
b.c[-1] = np.broadcast_to(np.array([.86, .78, .62]), b.c[-1].shape)
handle(b, [(-.80, 1.72, 0), (-1.40, 1.92, 0), (-1.62, 1.45, 0), (-1.35, .88, 0), (-.96, .72, 0)], .085, 18, 7)
out.append(b.object('jug')); sharp(out[-1], 50)
b = Ware()
turned(b, [(0, .08), (.70, .08), (.86, 0), (.90, .06), (.62, .20)], 40, gold=(2,))
turned(b, curve([(.62, .20), (1.05, .55), (1.24, 1.0), (1.22, 1.35), (1.32, 1.5)], 18), 56, spray=(.95, 1.2))
turned(b, [(1.32, 1.5), (1.34, 1.53), (1.28, 1.54), (1.1, 1.1), (.6, .8), (0, .8)], 48, gold=(0, 1))
for side in (-1, 1): handle(b, [(side * 1.18, 1.30, 0), (side * 1.62, 1.52, 0), (side * 1.80, 1.15, 0), (side * 1.45, .75, 0), (side * 1.10, .72, 0)], .075, 14, 7)
for i in range(22):
    t, r = rng.uniform(0, 2 * PI), rng.uniform(0, .85) ** .7; q = rng.uniform(0, PI)
    turn = np.array([[math.cos(q), 0, math.sin(q)], [0, 1, 0], [-math.sin(q), 0, math.cos(q)]]) @ np.array([[1, 0, 0], [0, math.cos(q * .4), -math.sin(q * .4)], [0, math.sin(q * .4), math.cos(q * .4)]])
    c = np.array([r * math.cos(t), 1.28 + .42 * (1 - r) + rng.uniform(0, .12), r * math.sin(t)])
    b.box(c - .17, c + .17, 'cake', (.92, .90, .88), .03, turn)
out.append(b.object('sugarbowl')); sharp(out[-1], 50)

# ---- A cake stand: three plates on a gold rod, with mince pies, iced fancies and jam tarts.
def plate(b, r, y, seg=80):
    turned(b, [(0, y), (r * .72, y), (r * .80, y + .04), (r * .97, y + .22), (r, y + .25), (r * .99, y + .20), (r * .8, y - .04), (r * .4, y - .10), (0, y - .10)], seg, gold=(3, 4),
           paint=lambda a, q: smooth(y + .05, y + .1, q) * smooth(y + .21, y + .17, q) * (.3 + .3 * (np.sin(a * 40) > 0)))
def pie(b, at, s=1.0):
    x, y, z = at
    a = np.arange(20) / 20 * 2 * PI
    wave = 1 + .035 * np.cos(a * 10)
    rows = [(.44, 0, .5), (.60, .30, .75), (.64, .34, .85), (.60, .39, 1.0), (.50, .36, .95), (.28, .43, 1.05), (0.01, .46, 1.1)]
    v = np.array([[x + s * r * w * math.cos(t), y + s * h, z + s * r * w * math.sin(t)] for r, h, _ in rows for t, w in zip(a, wave)])
    b.add(v, [(i * 20 + j, i * 20 + (j + 1) % 20, (i + 1) * 20 + (j + 1) % 20, (i + 1) * 20 + j) for i in range(6) for j in range(20)], 'cake', np.concatenate([np.tile(np.array([.62, .34, .12]) * k, (20, 1)) for *_, k in rows]))
    star = [(x + s * (.34 if j % 2 == 0 else .15) * math.cos(j / 10 * 2 * PI), y + s * .5, z + s * (.34 if j % 2 == 0 else .15) * math.sin(j / 10 * 2 * PI)) for j in range(10)]
    b.add([(x, y + s * .53, z)] + star + [(p[0], p[1] - .09 * s, p[2]) for p in star], [(0, 1 + (j + 1) % 10, 1 + j) for j in range(10)] + [(1 + j, 1 + (j + 1) % 10, 11 + (j + 1) % 10, 11 + j) for j in range(10)], 'cake', (.74, .44, .17))
def tart(b, at, jam):
    x, y, z = at
    b.lathe([(.38, 0), (.52, .24), (.55, .27), (.50, .29), (.44, .22)], 18, 'cake', (.70, .42, .16), at)
    b.lathe([(.46, .22), (.3, .27), (0.01, .29)], 18, 'jam', jam, at)
def fancy(b, at, tone, turn):
    x, y, z = at; m = np.array([[math.cos(turn), 0, math.sin(turn)], [0, 1, 0], [-math.sin(turn), 0, math.cos(turn)]])
    b.box((x - .40, y, z - .40), (x + .40, y + .62, z + .40), 'icing', tone, .10, m)
    b.ball((x, y + .68, z), (.13, .12, .13), 'jam', (.5, .02, .025), 9, 5)
def stand(b):
    turned(b, [(0, .02), (1.3, .02), (1.35, .08), (.5, .22), (.12, .34)], 48, gold=(1,))
    for r, y in ((3.0, .95), (2.25, 3.55), (1.5, 5.85)): plate(b, r, y)
    b.lathe([(.085, .2), (.085, 7.3), (0, 7.3)], 10, 'gold', GOLD)
    b.tube([(.42 * math.cos(t), 7.72 + .42 * math.sin(t), 0) for t in np.linspace(0, 2 * PI, 25)], .06, 7, 'gold', GOLD)
    for i in range(9): t = i / 9 * 2 * PI; pie(b, (2.12 * math.cos(t), .97, 2.12 * math.sin(t)), 1.02)
    for i in range(7): t = i / 7 * 2 * PI + .3; fancy(b, (1.45 * math.cos(t), 3.56, 1.45 * math.sin(t)), [(.80, .36, .38), (.86, .80, .66), (.42, .60, .44)][i % 3], t * 1.7)
    for i in range(5): t = i / 5 * 2 * PI; tart(b, (.92 * math.cos(t), 5.87, .92 * math.sin(t)), [(.42, .015, .02), (.72, .30, .02)][i % 2])
b = Ware(); stand(b); out.append(b.object('cakestand')); sharp(out[-1], 45)
b = Ware()  # the same from far away
for r, y in ((3.0, .95), (2.25, 3.55), (1.5, 5.85)): b.lathe([(0, y - .1), (r * .8, y - .02), (r, y + .22), (r * .75, y), (0, y)], 18, 'china', WHITE)
b.lathe([(1.3, .0), (.2, .3), (.1, .4), (.1, 8.0), (0, 8.0)], 7, 'gold', GOLD)
for r, y, tone, h in ((2.12, .97, (.66, .38, .14), .42), (1.45, 3.56, (.75, .55, .5), .66), (.92, 5.87, (.5, .12, .06), .3)): b.lathe([(r - .45, y), (r - .45, y + h), (r + .45, y + h), (r + .5, y)], 14, 'cake', tone)
out.append(b.object('cakestandFar'))
b = Ware()  # a plate of mince pies
plate(b, 2.3, .12)
for i in range(6): t = i / 6 * 2 * PI; pie(b, (1.25 * math.cos(t), .13, 1.25 * math.sin(t)), 1.0)
pie(b, (.05, .52, .1), 1.0); out.append(b.object('pies')); sharp(out[-1], 45)

# ---- Christmas pudding, cracker, candlestick.
b = Ware(); plate(b, 2.4, .12)
seg, rows = 40, 20
P = np.array([(math.cos(t) * math.cos(j / seg * 2 * PI), math.sin(t), math.cos(t) * math.sin(j / seg * 2 * PI)) for t in np.linspace(-1.15, PI / 2, rows) for j in range(seg)])
quads = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(rows - 1) for j in range(seg)]
lump = 1 + .035 * noise3(P * 5, 3)
fruit = smooth(.35, .6, noise3(P * 9, 8))[:, None]
b.add(P * lump[:, None] * np.array([1.5, 1.35, 1.5]) + np.array([0, 1.42, 0]), quads, 'cake', np.array([.085, .034, .016]) * (1 - fruit) + np.array([.26, .09, .03]) * fruit)
a = np.arange(seg) / seg * 2 * PI
drip = .62 + .16 * np.sin(a * 5) + .10 * np.sin(a * 3 + 1) + .07 * np.sin(a * 11 + 2)
v = []
for i in range(9):
    for j in range(seg):
        t = PI / 2 - (i / 8) * drip[j] * 1.25; r = 1.045 + .035 * math.sin(i / 8 * PI) - (.06 if i == 8 else 0)
        v.append((math.cos(t) * math.cos(a[j]) * 1.5 * r, 1.42 + math.sin(t) * 1.35 * r, math.cos(t) * math.sin(a[j]) * 1.5 * r))
b.add(v, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(8) for j in range(seg)], 'icing', (.88, .84, .74))
for t in (.4, 2.5, 4.6): b.ball((.17 * math.cos(t), 2.98, .17 * math.sin(t)), .15, 'jam', (.52, .015, .02), 10, 6)
for t in (1.45, 3.6):
    c, s = math.cos(t), math.sin(t); blade = []
    for i in range(9):
        u = i / 8; w = .24 * math.sin(PI * u) * (1.35 if i % 2 else .7); y = 2.92 + .35 * math.sin(u * 2.2) - .1 * u
        blade += [(c * u * 1.1 - s * w, y + .08, s * u * 1.1 + c * w), (c * u * 1.1, y, s * u * 1.1), (c * u * 1.1 + s * w, y + .08, s * u * 1.1 - c * w)]
    b.add(blade, [(i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3) for i in range(8) for k in range(2)] + [(i * 3 + k + 3, i * 3 + k + 4, i * 3 + k + 1, i * 3 + k) for i in range(8) for k in range(2)], 'leaf', (.025, .13, .035))
out.append(b.object('pudding')); sharp(out[-1], 45)
b = Ware()  # a cracker along x
rows = [(-2.3, .50), (-1.95, .44), (-1.55, .17), (-1.42, .15), (-1.2, .40), (-1.12, .44), (-.55, .45), (-.5, .46), (.5, .46), (.55, .45), (1.12, .44), (1.2, .40), (1.42, .15), (1.55, .17), (1.95, .44), (2.3, .50)]
v = np.array([(x + (.07 * (j % 2) if abs(x) > 2.2 else 0), .46 + r * (1 + .09 * (j % 2) * (abs(x) > 1.2)) * math.sin(j / 24 * 2 * PI), r * (1 + .09 * (j % 2) * (abs(x) > 1.2)) * math.cos(j / 24 * 2 * PI)) for x, r in rows for j in range(24)])
band = lambda i: [(i * 24 + j, i * 24 + (j + 1) % 24, (i + 1) * 24 + (j + 1) % 24, (i + 1) * 24 + j) for j in range(24)]
b.add(v, sum((band(i) for i in range(15) if i not in (6, 7, 8, 2, 12)), []), 'icing', (.42, .018, .022))
b.add(v, sum((band(i) for i in (6, 7, 8, 2, 12)), []), 'gold', GOLD)
out.append(b.object('cracker')); sharp(out[-1], 50)
b = Ware()
b.lathe([(0, 0), (1.05, 0), (1.10, .08), (.85, .18), (.30, .34), (.16, .7), (.26, .95), (.14, 1.2), (.13, 2.3), (.32, 2.5), (.36, 2.62), (.52, 2.68), (.52, 2.74), (.2, 2.74)], 28, 'gold', GOLD)
b.lathe([(.27, 2.70), (.265, 6.2), (.2, 6.32), (.1, 6.26), (0, 6.24)], 16, 'wax', (.62, .035, .035))
b.lathe([(0.01, 6.3), (.10, 6.5), (.11, 6.66), (.05, 6.95), (0.005, 7.15)], 10, 'wax', (3.2, 1.7, .5))
out.append(b.object('candle')); sharp(out[-1], 50)

# ---- The table: a linen cloth 60 long and 26 wide, hanging in folds, with a red woven border. Its top is y = 0.
b = Ware()
long, half, drop = 30, 13, 7.5
def stations(flat, step):
    """Places to put a row of points, with a pair at every edge of a stripe so it stays crisp."""
    end = flat + drop
    keys = [k for m in (.5, 1.35, 1.75, 2.0) for k in (end - m - .02, end - m + .02)] + [k for m in (1.1, 1.9) for k in (flat - m - .02, flat - m + .02)]
    keys += list(np.linspace(0, flat, int(flat / step) + 1)) + list(flat + np.linspace(.08, 1, 4) * .5) + list(np.linspace(flat + .5, end, 8))
    keys = np.unique(np.round(keys, 3)); return np.concatenate([-keys[:0:-1], keys])
xs, zs = stations(long, 1.5), stations(half, 1.3)
nu, nw = len(xs) - 1, len(zs) - 1
v, c = [], []
def between(p, lo, hi): return float(lo < p < hi)
for x0 in xs:
    for z0 in zs:
        ox, oz = max(0, abs(x0) - long), max(0, abs(z0) - half)
        down = max(ox, oz); r = .35
        fall = down / drop
        wave = .55 * fall * (math.sin((x0 if oz >= ox else z0) * 1.05) + .5 * math.sin((x0 if oz >= ox else z0) * 2.3 + 1))
        x, z = np.sign(x0) * min(abs(x0), long + r * (1 - math.exp(-ox * 3))), np.sign(z0) * min(abs(z0), half + r * (1 - math.exp(-oz * 3)))
        if oz > 0: z += np.sign(z0) * (.5 * fall + wave)
        if ox > 0: x += np.sign(x0) * (.5 * fall + (wave if ox > oz else 0))
        y = -(down - r * (1 - math.exp(-down / r))) if down > 0 else .025 * math.sin(x0 * .7 + z0 * .4) * math.sin(z0 * .55)
        v.append((x, y, z))
        m = min(long + drop - abs(x0), half + drop - abs(z0)); inner = min(long - abs(x0), half - abs(z0))
        pale = max(between(m, .5, 1.35), between(m, 1.75, 2.0), between(inner, 1.1, 1.9))
        c.append((.62, .53, .38) if pale else (.24, .017, .02))
b.add(v, [(i * (nw + 1) + j, i * (nw + 1) + j + 1, (i + 1) * (nw + 1) + j + 1, (i + 1) * (nw + 1) + j) for i in range(nu) for j in range(nw)], 'linen', np.array(c))
for x in (-26, 26):
    for z in (-10.5, 10.5): b.lathe([(.55, -14.6), (.7, -12), (.95, -6), (1.0, -1)], 10, 'cake', (.16, .08, .04), (x, 0, z))
out.append(b.object('table'))

# ---- A café chair seen over the table's edge: bent iron, facing +x. Its seat is 9 up and its back 18.
b = Ware(); green = (.035, .085, .065)
b.lathe([(0, 8.75), (3.5, 8.75), (3.75, 8.95), (3.6, 9.15), (0, 9.05)], 32, 'iron', green)
for z in (-1, 1):
    b.tube(curve([(-3.6, 0, z * 3.5), (-3.2, 5, z * 3.2), (-3.1, 9, z * 3.0), (-3.9, 14, z * 2.9), (-4.3, 17, z * 2.1), (-4.4, 18.1, z * .7), (-4.4, 18.2, 0)], 22), .22, 7, 'iron', green)
    b.tube(curve([(3.4, 0, z * 3.3), (2.9, 5, z * 2.8), (2.4, 8.8, z * 2.3)], 8), .22, 7, 'iron', green)
    b.tube(curve([(-3.75, 11, z * .3), (-3.95, 12.6, z * 1.7), (-4.1, 14.2, z * 1.0), (-4.2, 15.0, z * .2), (-4.2, 14.4, z * -.25), (-4.1, 13.6, z * .45)], 22), .13, 6, 'iron', green)
b.tube([(-3.4, 10.9, -2.95), (-3.62, 11, 0), (-3.4, 10.9, 2.95)], .15, 6, 'iron', green)
out.append(b.object('chair')); sharp(out[-1], 50)

# ---- Stone balustrade, 20 long, 17 high, along x. It wears the stone of the party walls.
b = Builder()
b.box((0, 0, -1.3), (20, 1.6, 1.3), 'stone', bevel=.12); b.box((0, 14.6, -1.5), (20, 16.6, 1.5), 'stone', bevel=.2)
b.box((0, 0, -1.6), (3, 17.4, 1.6), 'stone', bevel=.15)
for i in range(5): b.lathe([(.75, 1.6), (.75, 2.2), (.5, 2.6), (1.0, 5.0), (1.05, 6.2), (.5, 10.4), (.42, 12.2), (.7, 13.0), (.7, 14.6)], 14, 'stone', at=(5.2 + i * 3.1, 0, 0))
out.append(b.object('balustrade', 9)); sharp(out[-1], 40)

# ---- The same things from further off.
b = Ware(); b.lathe([(0, .1), (1.4, .16), (1.85, .42), (1.35, .14), (.6, .2), (.55, .4), (1.2, 1.1), (1.38, 1.62), (1.25, 1.35), (0, 1.35)], 14, 'china', WHITE); out.append(b.object('cupFar'))
b = Ware(); b.lathe([(1.1, 0), (.95, .3), (1.6, .8), (2.0, 1.7), (1.5, 2.5), (1.3, 2.8), (.3, 3.2), (.25, 3.7), (0, 3.75)], 14, 'china', WHITE); b.tube(spout[::5], .26, 6, 'china', WHITE)
b.tube([(-1.6, 2.2, 0), (-2.8, 2.5, 0), (-2.8, 1.7, 0), (-1.8, 1, 0)], .15, 5, 'china', WHITE); out.append(b.object('teapotFar'))
b = Ware(); b.lathe([(0, 0), (1.7, .1), (2.35, .35), (1.95, .16)], 16, 'china', WHITE); b.lathe([(1.95, .16), (1.8, .5), (0, .6)], 12, 'cake', (.55, .3, .12)); out.append(b.object('piesFar'))
b = Ware(); b.lathe([(0, 0), (1.7, .1), (2.4, .35), (1.2, .2)], 16, 'china', WHITE); b.lathe([(1.0, .2), (1.5, 1.4), (1.3, 2.1)], 12, 'cake', (.09, .036, .018)); b.lathe([(1.3, 2.1), (.8, 2.65), (0, 2.85)], 12, 'icing', (.88, .84, .74)); out.append(b.object('puddingFar'))

export(os.path.join(BUILD, 'tea.glb'), out)
for o in out: print('  ', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
