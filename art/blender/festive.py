"""Builds the Christmas decorations. Run: blender --background --python art/blender/festive.py
One unit is about 5 cm. Everything shares one material: uv.x says what a thing is made of, uv.y carries one more number
(a bulb's place in the twinkle, a candy cane's stripes, or how far a part swings)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import numpy as np
from kit import *

clear()
rng = np.random.default_rng(2512)
PI = math.pi
out = []
KINDS = ['paint', 'felt', 'fluff', 'glass', 'gold', 'bulb', 'leaf', 'satin', 'candy', 'skin', 'anyglass', 'anywrap', 'anyfelt']
RED, DEEP, GREEN, CREAM, GOLD = (.50, .018, .016), (.30, .010, .012), (.018, .115, .045), (.86, .82, .74), (.80, .50, .16)
BULBS = [(1, .10, .05), (1, .55, .12), (.10, .75, .22), (.12, .32, 1), (1, .74, .40)]

class Fest(Builder):
    def __init__(self):
        super().__init__(); self.st = []; self.second = 0
    def add(self, verts, faces, mat='paint', color=(1, 1, 1), face_uvs=None):
        verts = np.asarray(verts, float)
        second = self.second(verts) if callable(self.second) else self.second
        self.st.append(np.stack([np.full(len(verts), (KINDS.index(mat) + .5) / 16), np.broadcast_to(np.asarray(second, float), len(verts))], 1))
        super().add(verts, faces, 'festive', color)
    def object(self, name):
        ob = mesh_object(name, np.concatenate(self.v), self.f, ('festive',), colors=np.concatenate(self.c), uvs=np.concatenate(self.st))
        fix_normals(ob); sharp(ob, 50); out.append(ob)
        return ob
    def ball(self, at, r, mat, color, seg=12, rows=8, lump=0, freq=3, seed=0, turn=None):
        r = np.broadcast_to(np.asarray(r, float), 3)
        v = [(0, 1, 0)] + [(math.sin(a) * math.cos(t), math.cos(a), math.sin(a) * math.sin(t)) for a in np.arange(1, rows) / rows * PI for t in np.arange(seg) / seg * 2 * PI] + [(0, -1, 0)]
        v = np.array(v); m = len(v) - 1
        if lump: v = v * (1 + lump * fbm3(v * freq + seed * 3.1, 2, seed))[:, None]
        f = [(0, 1 + (j + 1) % seg, 1 + j) for j in range(seg)] + [(m, m - seg + j, m - seg + (j + 1) % seg) for j in range(seg)]
        f += [(1 + i * seg + j, 1 + i * seg + (j + 1) % seg, 1 + (i + 1) * seg + (j + 1) % seg, 1 + (i + 1) * seg + j) for i in range(rows - 2) for j in range(seg)]
        v = v * r
        if turn is not None: v = v @ np.asarray(turn).T
        self.add(v + np.asarray(at, float), f, mat, color)
    def fur(self, points, radius, closed=True, seg=9, seed=0, lump=.22, color=CREAM):
        """A roll of white fur along a line."""
        p = np.asarray(points, float); n = len(p)
        d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None]
        v = []
        for q, t in zip(p, d):
            x = np.cross(t, (0, 1, 0) if abs(t[1]) < .9 else (1, 0, 0)); x /= np.linalg.norm(x); y = np.cross(x, t)
            v += [q + radius * (math.cos(a) * x + math.sin(a) * y) for a in np.arange(seg) / seg * 2 * PI]
        v = np.array(v); mid = np.repeat(p, seg, 0)
        v = mid + (v - mid) * (1 + lump * fbm3(v / radius * 1.3, 2, seed) * 1.6)[:, None]
        rows = n if closed else n - 1
        self.add(v, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) % n * seg + (j + 1) % seg, (i + 1) % n * seg + j) for i in range(rows) for j in range(seg)], 'fluff', color)
    def needles(self, at, to, long, wide, color, vary=.35):
        """Flat blades, each bent a little at the middle."""
        at, to = np.asarray(at, float), np.asarray(to, float)
        to = to / (np.linalg.norm(to, axis=1)[:, None] + 1e-9)
        side = np.cross(to, rng.normal(size=to.shape)); side /= np.linalg.norm(side, axis=1)[:, None] + 1e-9
        n = len(at); L = long * rng.uniform(.7, 1.2, n)[:, None]
        mid = at + to * L * .5 + np.array([0, -.06, 0]) * L
        v = np.stack([at, mid + side * wide / 2, at + to * L, mid - side * wide / 2], 1).reshape(-1, 3)
        tone = np.asarray(color) * (1 + rng.uniform(-vary, vary * 1.5, n))[:, None]
        self.add(v, [(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3) for i in range(n)], 'leaf', np.repeat(tone, 4, 0))
    def bulb(self, at, size, hue, seg=6):
        keep, self.second = self.second, rng.random()
        self.ball(np.asarray(at) - np.array([0, size * 1.15, 0]), (size * .62, size, size * .62), 'bulb', hue, seg, 4)
        self.second = keep
        self.ball(np.asarray(at) - np.array([0, size * .12, 0]), (size * .4, size * .3, size * .4), 'paint', (.012, .05, .025), 5, 3)
    def bauble(self, at, r, color, seg=12, rows=8, mat='glass'):
        """Hangs from `at`."""
        at = np.asarray(at, float)
        self.ball(at - np.array([0, r * 1.25, 0]), r, mat, color, seg, rows)
        self.lathe([(r * .24, -r * .30), (r * .24, -r * .10), (0, -r * .08)], 8, 'gold', GOLD, at=at)
    def ribbon(self, points, across, wide, color, mat='satin'):
        """A strip of ribbon, solid so both sides show."""
        p = np.asarray(points, float); a = np.asarray(across, float); a = a / np.linalg.norm(a)
        d = np.gradient(p, axis=0); n = np.cross(d, a); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
        w = np.broadcast_to(np.asarray(wide, float), len(p))[:, None]; t = np.max(w) * .05
        v = np.concatenate([p - a * w / 2 + n * t, p + a * w / 2 + n * t, p + a * w / 2 - n * t, p - a * w / 2 - n * t]); m = len(p)
        f = [(k * m + i, k * m + i + 1, (k + 1) % 4 * m + i + 1, (k + 1) % 4 * m + i) for k in range(4) for i in range(m - 1)] + [(0, m, 2 * m, 3 * m), (m - 1, 4 * m - 1, 3 * m - 1, 2 * m - 1)]
        self.add(v, f, mat, color)
    def bow(self, at, size, color=RED, tails=True, tilt=0):
        """Faces +x, lies in the yz plane."""
        at = np.asarray(at, float)
        for s in (-1, 1):
            t = np.linspace(0, 1, 11) * 2 * PI
            loop = np.stack([.16 * np.sin(t / 2) * size + .05 * size, (np.sin(t) * .27 + .16 * (1 - np.cos(t)) / 2) * size, s * (1 - np.cos(t)) * .36 * size], 1)
            self.ribbon(at + loop, (1, 0, s * .15), .34 * size, color)
            if tails:
                t = np.linspace(0, 1, 6)
                self.ribbon(at + np.stack([.04 * size + .08 * size * np.sin(t * 5), -t * 1.0 * size, s * (.08 + .34 * t ** 1.4) * size], 1), (0, .25 * s, 1), np.linspace(.2, .34, 6) * size, color)
        self.ball(at + np.array([.13 * size, .02 * size, 0]), (.12 * size, .13 * size, .13 * size), 'satin', color, 8, 6)

def bend(points, n):
    """A smooth line through a few points."""
    p = np.asarray(points, float); t = np.linspace(0, len(p) - 1, n); i = np.clip(t.astype(int), 0, len(p) - 2); u = (t - i)[:, None]
    g = lambda k: p[np.clip(k, 0, len(p) - 1)]
    a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)
def ring(r, y, n, tilt=0, x=0, z=0):
    a = np.arange(n) / n * 2 * PI
    return np.stack([x + r * np.cos(a), y + tilt * np.cos(a) * r, z + r * np.sin(a)], 1)
def sag(a, b, drop, n):
    t = np.linspace(0, 1, n)[:, None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t - np.array([0, 1, 0]) * drop * 4 * t * (1 - t)
def cane(b, at=(0, 0, 0), h=1.0, r=.048, seg=8, rows=22):
    """A candy cane, its crook turned to +z."""
    k = h * .17; line = [(0, y, 0) for y in np.linspace(-.12, h - k, rows * 2 // 3)] + [(0, h - k + k * math.sin(a), k - k * math.cos(a)) for a in np.linspace(0, PI * 1.08, rows // 3 + 1)[1:]]
    line = np.array(line); d = np.gradient(line, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    v, st = [], []
    for p, t, s in zip(line, d, along):
        x = np.array([1., 0, 0]); y = np.cross(t, x)
        for j in range(seg + 1):
            a = j / seg * 2 * PI; v.append(p + r * (math.cos(a) * x + math.sin(a) * y)); st.append(s / (r * 5.2) + j / seg)
    keep, b.second = b.second, np.array(st)
    m = seg + 1; n = len(line)
    b.add(np.array(v) + np.asarray(at), [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(seg)], 'candy')
    b.second = 0; b.ball(np.asarray(at) + line[-1], r * .98, 'paint', CREAM, seg, 4); b.second = keep
    return np.asarray(at) + line[-1]

# ---- One length of the lights beside the road: a candy cane, then five units of wire to the next one. Outside is +z.
SPAN = 5.0
for far in (False, True):
    b = Fest()
    if far:
        cane(b, seg=4, rows=6)
    else:
        tip = cane(b)
        b.bauble(tip, .125, (.55, .02, .02), 10, 7)
    wire = sag((0, .72, .02), (SPAN, .72, .02), .36, 9 if not far else 5)
    b.tube(wire, .013, 3, 'paint', (.012, .05, .025))
    for i in range(7):
        at = sag((0, .72, .02), (SPAN, .72, .02), .36, 15)[i * 2 + 1]
        if far:
            b.second = rng.random(); b.ball(at - np.array([0, .1, 0]), .075, 'bulb', BULBS[i % 5], 4, 2); b.second = 0
        else: b.bulb(at, .085, BULBS[i % 5])
    b.object('swag' + 'Far' * far)
def dots(b, places, size):
    """Bulbs for far away: eight triangles each."""
    for i, q in enumerate(places): b.second = rng.random(); b.ball(q, size, 'bulb', BULBS[i % 5], 4, 2)
    b.second = 0
b = Fest(); cane(b); b.object('cane')

# ---- Bigger lights slung from pot to pot: 6 units, hanging along z.
b = Fest()
line = sag((0, 0, 0), (0, 0, 6), 1.1, 15)
b.tube(line[::2], .035, 4, 'paint', (.012, .05, .025))
for i in range(7): b.bulb(line[i * 2 + 1], .24, BULBS[(i * 2) % 5])
b.object('strand')
b = Fest(); b.tube(line[::3], .035, 3, 'paint', (.012, .05, .025)); dots(b, [line[i * 2 + 1] - np.array([0, .26, 0]) for i in range(7)], .24); b.object('strandFar')

# ---- Fir garland with lights and berries, 6.2 long along x, front towards -z.
def fir(b, line, r, n, long, wide=.09, tone=GREEN):
    b.tube(line, r * .45, 5, 'leaf', np.array(tone) * .35)
    t = rng.uniform(0, len(line) - 1.001, n); i = t.astype(int); u = (t - i)[:, None]
    at = line[i] * (1 - u) + line[i + 1] * u; d = line[i + 1] - line[i]; d /= np.linalg.norm(d, axis=1)[:, None]
    o = rng.normal(size=(n, 3)); o -= d * np.sum(o * d, 1)[:, None]; o /= np.linalg.norm(o, axis=1)[:, None]
    b.needles(at + o * r * .3, o + d * rng.uniform(.3, .9, n)[:, None], long, wide, tone)
b = Fest()
line = sag((0, 0, 0), (6.2, 0, 0), 1.0, 15)
fir(b, line, .3, 330, .55)
for i in range(1, 14, 2): b.bulb(line[i] + np.array([0, .05, -.36]), .13, BULBS[(i // 2) % 5])
for i in (4, 10): b.bauble(line[i] + np.array([0, -.1, -.3]), .26, (.55, .02, .02) if i == 4 else GOLD, 12, 8)
for i in range(16): b.ball(line[rng.integers(1, 14)] + np.array([rng.normal(0, .15), rng.normal(0, .15), -.3 - .1 * rng.random()]), .06, 'paint', (.5, .01, .01), 5, 4)
b.object('garland')
b = Fest(); b.tube(line[::2], np.array([.34, .5, .36, .48, .38, .5, .36, .34]), 5, 'leaf', np.array(GREEN) * .8)
dots(b, [line[i] + np.array([0, -.08, -.46]) for i in range(1, 14, 2)], .14)
for i in (4, 10): b.ball(line[i] + np.array([0, -.42, -.3]), .26, 'glass', (.55, .02, .02) if i == 4 else GOLD, 6, 4)
b.object('garlandFar')

# ---- Wreath with a red bow. Hangs flat against a wall, front towards +x, 3 units to the middle of the ring.
b = Fest()
a = np.linspace(0, 2 * PI, 33); line = np.stack([a * 0, 3 * np.cos(a), 3 * np.sin(a)], 1)
fir(b, line, .62, 620, 1.15, .17)
for i in range(12):
    t = (i + .3) / 12 * 2 * PI; b.bulb((.72, 3 * math.cos(t) + .2, 3 * math.sin(t)), .22, BULBS[i % 5])
for i in range(9):
    t = (i + .75) / 9 * 2 * PI; q = np.array([.62, 3 * math.cos(t), 3 * math.sin(t)])
    if i % 3 == 0: b.bauble(q + np.array([.1, .5, 0]), .42, GOLD if i % 2 else (.55, .02, .02), 12, 8)
    else:
        for k in range(3): b.ball(q + rng.normal(0, .2, 3) * np.array([.3, 1, 1]), .14, 'paint', (.5, .01, .01), 6, 4)
b.bow((.75, -2.9, 0), 2.7)
b.object('wreath')
b = Fest(); b.tube(line[::2], np.tile([.8, 1.05], 9)[:17], 5, 'leaf', np.array(GREEN) * .8)
dots(b, [(.95, 3 * math.cos((i + .3) / 12 * 2 * PI), 3 * math.sin((i + .3) / 12 * 2 * PI)) for i in range(12)], .24)
for s in (-1, 1):
    b.ball((.95, -2.75, s * .95), (.3, .55, .95), 'satin', RED, 6, 4); b.ball((.95, -4.1, s * .7), (.12, 1.2, .38), 'satin', RED, 5, 4)
b.object('wreathFar')

# ---- Christmas tree, 14 tall, growing from y = 0.
STAR = lambda b, at, r: b.add(np.array([(s * r * .28, 0, 0) for s in (-1, 1)] + [(0, (r if k % 2 == 0 else r * .42) * math.cos(k * PI / 5), (r if k % 2 == 0 else r * .42) * math.sin(k * PI / 5)) for k in range(10)]) + np.asarray(at),
    [(0, 2 + k, 2 + (k + 1) % 10) for k in range(10)] + [(1, 2 + (k + 1) % 10, 2 + k) for k in range(10)], 'gold', GOLD)
b = Fest()
b.tube([(0, -1.5, 0), (0, 7, 0), (0, 13, 0)], [.42, .28, .05], 7, 'paint', (.08, .04, .02))
b.lathe([(3.2, 1.6), (2.0, 5), (1.0, 9), (.1, 12.4)], 12, 'leaf', np.array(GREEN) * .22)
hang = []
for tier in range(12):
    y = 1.4 + tier * .98; reach = 4.6 * (1 - tier / 12.6) ** .85; n = int(15 - tier * .8)
    for k in range(n):
        t = (k + rng.random() * .5 + tier * .37) / n * 2 * PI; L = reach * rng.uniform(.86, 1.08)
        dirn = np.array([math.cos(t), 0, math.sin(t)]); u = np.linspace(.12, 1, 6)[:, None]
        line = np.array([0, y, 0]) + dirn * L * u + np.array([0, 1, 0]) * (-.30 * L * u ** 1.0 + .16 * L * u ** 2.2)
        m = int(7 + L * 3.4); s = np.sort(rng.uniform(.1, 1, m)); at = np.stack([np.interp(s, u[:, 0], line[:, c]) for c in range(3)], 1)
        side = np.cross(dirn, (0, 1, 0)) * rng.choice([-1, 1], m)[:, None]
        b.needles(at, dirn * .75 + side * rng.uniform(.4, 1, m)[:, None] + np.array([0, 1, 0]) * rng.uniform(-.35, .3, m)[:, None], .42 + .24 * L ** .5, .19, GREEN)
        hang.append(line[-1])
hang = np.array(hang); pick = rng.permutation(len(hang))
for i, q in enumerate(hang[pick[:44]]): b.bulb(q + np.array([0, .12, 0]), .17, BULBS[i % 5], 5)
for i, q in enumerate(hang[pick[44:64]]): b.bauble(q, .34, [(.55, .02, .02), GOLD, (.06, .16, .42), (.62, .62, .66)][i % 4], 10, 7)
STAR(b, (0, 13.6, 0), 1.15)
b.object('tree')
b = Fest()
for tier in range(6):
    y = 1.0 + tier * 2; r = 4.6 * (1 - tier / 6.4) ** .85
    b.lathe([(r, y), (r * .55, y + 1.6), (.05, y + 3.0)], 11, 'leaf', np.array(GREEN) * (.8 + .5 * rng.random()), wobble=.25, seed=tier)
for i, q in enumerate(hang[pick[:44]]):
    b.second = rng.random(); b.ball(q * np.array([1.0, 1, 1.0]), .24, 'bulb', BULBS[i % 5], 4, 2)
b.second = 0; STAR(b, (0, 13.6, 0), 1.15)
b.object('treeFar')

# ---- Present: one unit wide. Its paper is picked in the shader.
b = Fest()
b.box((-.5, 0, -.5), (.5, .78, .5), 'anywrap', bevel=.018)
b.box((-.09, -.004, -.512), (.09, .79, .512), 'satin', CREAM); b.box((-.512, -.004, -.09), (.512, .79, .09), 'satin', CREAM)
f = Fest(); f.bow((0, 0, 0), .52, CREAM, tails=False)
for v, fc in zip(f.v, [0] * len(f.v)): v[:] = np.stack([v[:, 1], v[:, 0] + .79, v[:, 2]], 1)
b.v += f.v; b.c += f.c; b.st += f.st; b.f += [[i + b.n for i in q] for q in f.f]; b.m += f.m; b.u += f.u; b.n += f.n
b.object('gift')
b = Fest(); b.box((-.5, 0, -.5), (.5, .78, .5), 'anywrap')
b.box((-.09, -.004, -.512), (.09, .79, .512), 'satin', CREAM); b.box((-.512, -.004, -.09), (.512, .79, .09), 'satin', CREAM)
for s in (-1, 1): b.ball((s * .2, .87, 0), (.2, .1, .1), 'satin', CREAM, 5, 3)
b.object('giftFar')

# ---- Loose bauble, one unit in radius, resting on y = 0.
b = Fest(); b.ball((0, 1, 0), 1, 'anyglass', (1, 1, 1), 24, 16)
b.lathe([(.23, 1.93), (.24, 2.13), (.20, 2.17), (0, 2.18)], 14, 'gold', GOLD)
t = np.linspace(0, 2 * PI, 13); b.tube(np.stack([t * 0, 2.30 + .15 * np.sin(t), .15 * np.cos(t)], 1), .022, 5, 'gold', GOLD)
b.object('bauble')
b = Fest(); b.ball((0, 1, 0), 1, 'anyglass', (1, 1, 1), 10, 7); b.ball((0, 2.03, 0), (.24, .14, .24), 'gold', GOLD, 5, 3); b.object('baubleFar')

# ---- Stocking, 9 long, hanging from y = 0. Toe towards +x.
b = Fest()
line = bend([(0, -.4, 0), (0, -3, 0), (.05, -5.6, 0), (.7, -7.4, 0), (2.3, -8.1, 0), (3.6, -8.2, 0)], 22)
rad = np.interp(np.linspace(0, 1, 22), [0, .5, .72, .9, .97, 1], [1.45, 1.35, 1.5, 1.25, .85, .2])
b.tube(line, rad, 16, 'anyfelt'); b.v[-1][:, 2] *= .42; b.v[-1] += (.05 * fbm3(b.v[-1] * .6, 3, 5))[:, None] * np.array([1, 1, 2])
b.fur(np.stack([1.5 * np.cos(np.arange(18) / 18 * 2 * PI), np.full(18, -.55), .66 * np.sin(np.arange(18) / 18 * 2 * PI)], 1), .55, seg=8, seed=3)
b.tube(bend([(-1.2, -.3, 0), (-1.35, .35, 0), (-1.05, .5, 0), (-.95, -.2, 0)], 9), .06, 5, 'satin', CREAM)
b.object('stocking')

# ---- Red ribbon bow with a sprig of fir, for the lantern posts. Faces -x, so you see it as you ride up.
b = Fest()
p = rng.normal(0, .02, (70, 3)); d = rng.normal(size=(70, 3)) * np.array([.35, .8, 1]) + np.array([-.1, -.35, 0]); b.needles(p, d, .3, .045, GREEN)
b.bow((0, 0, 0), .5)
for q in b.v[1:]: q[:, 0] *= -1
for k in range(3): b.ball((-.09, .1 + .035 * k, -.05 + .05 * k), .032, 'paint', (.5, .01, .01), 6, 4)
b.object('bow')

# ---- Father Christmas, ten tall, facing +x. A felt and wool ornament, not a doll with a printed face.
def hat(b, at, r, h, lean, fine=1, seg=18):
    """A floppy hat: fur band, red felt, a pompom on the end that falls over."""
    at = np.asarray(at, float); lean = np.asarray(lean, float)
    line = bend([at, at + np.array([0, .42 * h, 0]) + lean * .10, at + np.array([0, .78 * h, 0]) + lean * .42, at + np.array([0, .74 * h, 0]) + lean * .85, at + np.array([0, .42 * h, 0]) + lean * 1.12], 17)
    rad = r * np.interp(np.linspace(0, 1, 17), [0, .3, .6, .85, 1], [1, .76, .46, .24, .15])
    b.tube(line, rad, seg, 'felt', RED); v = b.v[-1]
    v += (r * .07 * fbm3(v / r * 1.7, 3, 8))[:, None]
    b.fur(ring(r * 1.02, at[1] + r * .10, 20 * fine, 0, at[0], at[2]), r * .27, seg=9, seed=4)
    b.ball(line[-1], r * .34, 'fluff', CREAM, 14, 10, .16, 3, 6)
    return line[-1]
def figure(b, fine=True, legs=True, wave=None):
    s = 1 if fine else .5; seg = lambda n: max(6, int(n * s))
    boot = (.022, .018, .017)
    if legs:
        for z in (-.85, .85):
            b.lathe([(.62, .35), (.66, 1.5), (.74, 1.7), (.74, 1.8), (.5, 1.85)], seg(14), 'paint', boot, at=(0, 0, z))
            b.ball((.38, .42, z), (1.02, .5, .62), 'paint', boot, seg(14), seg(10))
            if fine: b.fur(ring(.72, 1.85, 14, 0, 0, z), .2, seg=7, seed=2)
            b.lathe([(.7, 1.8), (.88, 2.6), (.9, 3.4)], seg(14), 'felt', DEEP, at=(0, 0, z))
    body = [(2.05, 2.35), (2.12, 2.9), (2.24, 3.7), (2.22, 4.4), (2.02, 5.2), (1.72, 6.0), (1.35, 6.6), (.7, 7.0), (.3, 7.1)]
    b.lathe(body, seg(28), 'felt', RED, wobble=.03, seed=5); b.v[-1][:, 0] *= np.interp(b.v[-1][:, 1], [2.3, 4, 6], [.95, 1.0, .85])
    b.fur(ring(2.08, 2.4, 26 if fine else 12), .36, seg=9 if fine else 5, seed=7)
    b.lathe([(2.22, 3.95), (2.31, 3.98), (2.31, 4.42), (2.20, 4.46)], seg(28), 'paint', boot)
    b.box((2.2, 3.86, -.5), (2.44, 4.54, .5), 'gold', GOLD, bevel=.05); b.box((2.3, 4.02, -.3), (2.47, 4.38, .3), 'paint', boot)
    if fine: b.fur(bend([(2.12, 2.6, 0), (2.36, 3.6, 0), (2.36, 4.7, 0), (1.8, 5.8, 0)], 12), .24, closed=False, seg=7, seed=9)
    # Far arm rests on the belly. The near one waves, so it carries a weight the shader swings it by.
    b.tube(bend([(.1, 6.2, -1.3), (.5, 5.1, -2.35), (1.6, 4.75, -1.9), (2.2, 4.85, -1.2)], seg(12)), np.linspace(.72, .5, seg(12)), seg(12), 'felt', RED)
    b.ball((2.35, 4.95, -.85), (.42, .5, .52), 'felt', (.02, .10, .04), seg(12), seg(8))
    if fine: b.fur(ring(.5, 0, 12) @ np.array([[.3, .2, .9], [0, 1, 0], [-.9, .1, .3]]) + np.array([2.12, 4.85, -1.28]), .2, seg=7, seed=11)
    b.second = 1 if wave else 0
    arm = bend([(0, 6.1, 1.25), (.2, 6.4, 2.3), (.45, 7.3, 3.05), (.55, 8.4, 3.2)], seg(14))
    if wave: b.second = lambda v: np.clip((v[:, 2] - 1.2) / 1.0, 0, 1)
    b.tube(arm, np.linspace(.74, .5, seg(14)), seg(12), 'felt', RED)
    if fine: b.fur(ring(.52, 8.42, 12, 0, .55, 3.2), .2, seg=7, seed=12)
    b.ball((.6, 9.15, 3.25), (.34, .72, .5), 'felt', (.02, .10, .04), seg(12), seg(9)); b.ball((.65, 8.95, 2.72), (.2, .4, .2), 'felt', (.02, .10, .04), seg(8), seg(6))
    b.second = 0
    # Head: a round nose, rosy cheeks, and a great deal of wool.
    b.ball((.15, 7.75, 0), (1.08, 1.15, 1.05), 'skin', (.62, .33, .22), seg(20), seg(14))
    for z in (-.55, .55):
        b.ball((.88, 7.72, z), (.3, .26, .3), 'skin', (.62, .17, .12), seg(12), seg(8))
        b.ball((1.13, 8.08, z * .68), (.075, .12, .1), 'paint', (.012, .010, .010), 8, 6)
        if fine: b.fur(bend([(1.1, 8.38, z * .3), (1.12, 8.48, z * .75), (.98, 8.40, z * 1.25)], 5), .11, closed=False, seg=6, seed=13)
        b.ball((1.22, 7.44, z * .72), (.24, .19, .48), 'fluff', CREAM, seg(14), seg(9), .22, 3, 14, rot_x(-.35 * np.sign(z)))
    b.ball((1.3, 7.72, 0), (.24, .23, .25), 'skin', (.66, .2, .14), seg(12), seg(9))
    b.ball((.82, 6.75, 0), (.78, 1.35, 1.12), 'fluff', CREAM, seg(24), seg(18), .2, 2.6, 15)
    for z in (-1, 1): b.ball((.35, 7.35, z * .92), (.55, .8, .3), 'fluff', CREAM, seg(14), seg(10), .2, 3, 16)
    b.ball((-.35, 7.45, 0), (.85, .8, 1.0), 'fluff', CREAM, seg(16), seg(10), .16, 3, 17)
    hat(b, (.05, 8.5, 0), 1.12, 2.9, (-.9, 0, -1.9), 1, seg(20))
def rot_x(a):
    c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
b = Fest(); figure(b, wave=True); b.object('santa')
b = Fest(); figure(b, fine=False, wave=True); b.object('santaFar')

# ---- The other end of him: two boots kicking out of a chimney pot. y = 0 is the rim.
b = Fest()
for z, sign in ((-.8, -1), (.8, 1)):
    b.second = lambda v, sign=sign: sign * np.clip(v[:, 1] / 7, 0, 1)
    knee = np.array([.9, 3.2, z * 1.5]); foot = np.array([.1, 5.6, z * 1.9])
    b.tube(bend([(0, -1.5, z), knee, foot], 12), np.linspace(.95, .72, 12), 14, 'felt', DEEP)
    b.fur(ring(.76, 5.6, 14, 0, foot[0], foot[2]), .24, seg=7, seed=21)
    b.lathe([(.72, 5.6), (.66, 6.6), (.62, 7.3), (.5, 7.7), (0, 7.85)], 14, 'paint', (.022, .018, .017), at=(foot[0], 0, foot[2]))
    b.ball((foot[0] + .62, 7.42, foot[2]), (1.05, .5, .62), 'paint', (.022, .018, .017), 14, 9)
b.second = 0
b.lathe([(1.4, .9), (2.0, .75), (2.7, .1), (3.0, -.9)], 24, 'felt', RED, wobble=.12, seed=22); b.fur(ring(3.16, -.95, 26), .42, seg=8, seed=23)
b.object('legs')

# ---- His sack, 5 tall, tied loosely with presents showing.
b = Fest()
b.lathe([(0, 0), (1.5, .02), (2.1, .5), (2.35, 1.6), (2.1, 2.9), (1.5, 3.7), (1.35, 4.0), (1.75, 4.6), (1.65, 4.65), (1.2, 4.1), (0, 3.7)], 26, 'felt', (.20, .105, .045), wobble=.12, seed=31)
b.tube(np.concatenate([ring(1.42, 3.92, 20), ring(1.42, 3.92, 1)]), .1, 6, 'satin', RED)
for at, r, c in (((.3, 4.5, .5), .55, (.55, .02, .02)), ((-.5, 4.6, .3), .5, GOLD)): b.ball(at, r, 'glass', c, 14, 10)
b.box((-.4, 4.0, -1.0), (.5, 5.1, -.15), 'satin', (.03, .16, .30), bevel=.04, turn=rot_x(.3)); cane(b, (.75, 3.9, -.3), 2.0, .1)
b.object('sack')

# ---- Sleigh and eight reindeer, full size, seen far off against the sky. Flies towards +x; the sleigh is at 0.
b = Fest()
WOODY = (.10, .05, .025)
def deer(b, at, phase):
    at = np.array(at, float); hide = np.array([.16, .085, .045]) * rng.uniform(.8, 1.2)
    b.ball(at + (0, 0, 0), (9.5, 4.2, 3.4), 'felt', hide, 10, 7); b.ball(at + (7, .8, 0), (4.4, 4.4, 3.3), 'felt', hide * 1.25, 8, 6)
    b.tube(at + bend([(8, 2, 0), (11.5, 6, 0), (13, 9.5, 0)], 5), [3, 2.2, 1.9, 1.7, 1.5], 7, 'felt', hide * 1.5)
    b.ball(at + (15.2, 10, 0), (3.4, 1.7, 1.5), 'felt', hide, 8, 6); b.ball(at + (18.3, 9.4, 0), .75, 'paint', (.02, .012, .01), 6, 4)
    b.ball(at + (-9.6, 2.2, 0), (1.6, 1.2, 1), 'fluff', CREAM, 6, 4)
    for s in (-1, 1):
        b.tube(at + bend([(13.4, 11.2, s * .8), (11, 15, s * 3), (11.6, 19, s * 5.2), (14, 22, s * 5)], 7), np.linspace(.5, .2, 7), 4, 'paint', (.30, .22, .14))
        for q, w in (((11.1, 15.5, 3.2), (14.5, 17.6, 3)), ((11.5, 18.4, 4.9), (9.2, 21.5, 6))): b.tube(at + np.array([(q[0], q[1], s * q[2]), (w[0], w[1], s * w[2])]), [.35, .15], 4, 'paint', (.30, .22, .14))
        for x, k in ((7, 1), (-7, -1)):
            r = .5 + .5 * math.sin(phase + s * .5 + k)
            hoof = (x + 7 * k * r, -11 + 5 * r, s * 2); mid = (x + (3.5 if k > 0 else -1.5) * (.4 + r), -5.5, s * 2.1)
            b.tube(at + bend([(x, -1, s * 2), mid, hoof], 5), [1.5, 1.0, .75, .6, .7], 5, 'felt', hide * .8)
    for x in (-1.5, 5): b.tube(at + np.stack([np.full(13, x), 4.5 * np.cos(np.linspace(0, 2 * PI, 13)), 3.7 * np.sin(np.linspace(0, 2 * PI, 13))], 1), .35, 4, 'satin', RED)
for row in range(4):
    for s in (-1, 1): deer(b, (38 + row * 31, 3 + row * 2.2 + rng.normal(0, .6), s * 7.5), row * 1.7 + s)
for s in (-1, 1): b.tube(sag((13, 6, s * 3), (140, 13, s * 5.5), 3, 14), .22, 4, 'gold', GOLD)
prof = [(-15, 13), (-17, 8), (-15, 0), (-9, -4), (6, -4), (13, 0), (16, 8), (19, 9)]
for s in (-1, 1):
    p = np.array(prof, float); n = len(p); low = np.stack([p[:, 0], p[:, 1], np.full(n, s * 9.)], 1); b.add(np.concatenate([low, low * np.array([1, 1, .93])]), [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))], 'satin', RED)
    b.tube(low + np.array([0, .3, 0]), .55, 5, 'gold', GOLD)
    b.tube(bend([(-19, -8, s * 8), (0, -9, s * 8), (16, -8.5, s * 8), (23, -3, s * 8), (20, 1, s * 8)], 14), .6, 5, 'gold', GOLD)
    for x in (-8, 6): b.tube(np.array([(x, -4, s * 8.5), (x, -9, s * 8)]), .5, 4, 'gold', GOLD)
p = np.array(prof, float); n = len(p); b.add(np.concatenate([np.stack([p[:, 0], p[:, 1], np.full(n, z)], 1) for z in (-9., 9.)]), [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)], 'satin', DEEP)
g = Fest(); figure(g, fine=False, legs=False, wave=True)
for v in g.v: v[:] = v * 2.7 + np.array([2, -5, 0])
b.v += g.v; b.c += g.c; b.st += [np.stack([s[:, 0], np.zeros(len(s))], 1) for s in g.st]; b.f += [[i + b.n for i in q] for q in g.f]; b.m += g.m; b.u += g.u; b.n += g.n
b.ball((-9, 8, 0), (6.5, 9, 7.5), 'felt', (.20, .105, .045), 12, 8, .12, 2, 3)
for i in range(6): b.box(np.array([-11 + rng.random() * 5, 14.5, -5 + i * 1.7]), np.array([-8 + rng.random() * 5, 19 + rng.random(), -2.5 + i * 1.7]), 'satin', [RED, GOLD, (.03, .16, .3), (.02, .2, .07)][i % 4])
b.object('sleigh')

# ---- The mouse's own hat, in head space: x forward, y up. Sits between the ears and flops to the back.
b = Fest()
hat(b, (.045, .165, 0), .092, .30, (-.16, 0, .075), 1, 22)
b.object('mousehat')

# ---- Father Christmas's washing: his coat and trousers, pegged by the shoulders and the waist. They hang from y = 0, along x.
def flat(b, thin, seed):
    v = b.v[-1]; v[:, 2] *= thin; v += (.16 * fbm3(v * .28, 3, seed))[:, None] * np.array([.6, .2, 1.6])
def oval(rx, rz, y, n): return ring(1, 0, n) * np.array([rx, 0, rz]) + np.array([0, y, 0])
b = Fest()
drop = np.linspace(0, 1, 14); b.tube(np.stack([drop * 0, -.35 - 11.6 * drop, drop * 0], 1), np.interp(drop, [0, .05, .2, .55, 1], [3.6, 4.6, 4.5, 4.7, 5.9]), 22, 'felt', RED); flat(b, .2, 41)
b.fur(oval(5.95, 1.35, -11.9, 34), .62, seg=8, seed=42); b.fur(oval(2.5, .75, -.25, 18), .5, seg=8, seed=43)
for z in (-1.02, 1.02): b.fur(bend([(0, -.7, z * .8), (.1, -4, z), (0, -8, z * 1.05), (.05, -11.6, z * 1.15)], 14), .42, closed=False, seg=7, seed=44)
b.tube(np.concatenate([oval(4.85, 1.12, -6.6, 24), oval(4.85, 1.12, -6.6, 1)]), .42, 6, 'paint', (.022, .018, .017)); b.v[-1][:, 1] = -6.6 + (b.v[-1][:, 1] + 6.6) * 1.35
for z in (-1.3, 1.3): b.box((-.8, -7.35, z - .28), (.8, -5.85, z + .28), 'gold', GOLD, bevel=.06); b.box((-.45, -7.0, z - .33), (.45, -6.2, z + .33), 'paint', (.022, .018, .017))
for s in (-1, 1):
    b.tube(bend([(s * 3.6, -1.1, 0), (s * 5.6, -3.0, .1), (s * 6.7, -6.0, -.05), (s * 7.0, -9.0, .1)], 12), np.linspace(1.6, 1.25, 12), 14, 'felt', RED); flat(b, .55, 45 + s)
    b.fur(oval(1.4, .85, -9.1, 14) + np.array([s * 7.0, 0, 0]), .46, seg=7, seed=47)
b.object('coat')
b = Fest()
b.tube(np.array([(0, -.2, 0), (0, -1.4, 0), (0, -3.6, 0)]), [3.0, 3.1, 3.5], 20, 'felt', DEEP); flat(b, .3, 51)
b.tube(np.concatenate([oval(3.05, .95, -.45, 20), oval(3.05, .95, -.45, 1)]), .28, 5, 'paint', (.022, .018, .017))
for s in (-1, 1):
    b.tube(bend([(s * 1.6, -2.6, 0), (s * 1.9, -6, .1), (s * 2.1, -10.8, 0)], 11), np.linspace(1.75, 1.35, 11), 14, 'felt', DEEP); flat(b, .5, 53 + s)
    b.fur(oval(1.45, .8, -10.9, 14) + np.array([s * 2.1, 0, 0]), .42, seg=7, seed=55)
b.object('trousers')

export(os.path.join(BUILD, 'festive.glb'), out)
for o in out: print('  ', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
