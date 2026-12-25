"""Builds the things that move and break on levels 2 and 3. Run: blender --background --python art/blender/perils.py
One unit is about 5 cm of the real world, so the gull is 12 units long."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import numpy as np
from kit import *

clear()
rng = np.random.default_rng(7)
out = []
PI = math.pi
mixn = lambda a, b, t: a + (b - a) * t
def step(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def curve(keys, n):
    """Smooth stations through rows of numbers (Catmull-Rom)."""
    k = np.asarray(keys, float)
    k = np.concatenate([[2 * k[0] - k[1]], k, [2 * k[-1] - k[-2]]])
    rows = []
    for u in np.linspace(0, len(k) - 3 - 1e-9, n):
        i = int(u); t = u - i
        a, b, c, d = k[i:i + 4]
        rows.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(rows)
def loft(b, rows, seg, mat, tone, lower=1.0):
    """rows: x, y, half height, half width. tone(points, angle) gives colours. Ends are closed."""
    a = np.arange(seg) / seg * 2 * PI
    v = []
    for x, y, h, w in rows:
        up = np.sin(a)
        v.append(np.stack([np.full(seg, x), y + up * h * np.where(up < 0, lower, 1), np.cos(a) * w], 1))
    v = np.concatenate(v)
    n = len(rows)
    f = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    f += [tuple(range(seg - 1, -1, -1)), tuple((n - 1) * seg + j for j in range(seg))]
    b.add(v, f, mat, tone(v, np.tile(a, n)))

# ---- The gull. Colour red: grey back. Green: black. Blue: shade between feathers. Flies along +x.
b = Builder()
BODY = curve([(-3.9, .20, .16, .55), (-3.1, .16, .42, .82), (-2.0, .04, .82, 1.08), (-.8, -.08, 1.14, 1.32), (.5, -.12, 1.30, 1.42), (1.6, .02, 1.22, 1.28), (2.5, .30, 1.0, .98), (3.2, .56, .80, .78), (3.8, .76, .76, .73), (4.35, .84, .75, .68), (4.8, .80, .60, .54), (5.1, .72, .40, .37), (5.22, .68, .27, .25)], 46)
def coat(v, a):
    mantle = step(-.05, .35, np.sin(a)) * step(2.3, 1.2, v[:, 0]) * step(-3.3, -2.5, v[:, 0])
    # A few grey-brown streaks behind the eye, as in winter.
    streak = step(.25, .5, fbm3(v * np.array([1.2, 5, 5]), 2, 5)) * step(2.4, 3.2, v[:, 0]) * .16
    return np.stack([np.clip(mantle + streak, 0, 1), np.zeros(len(v)), 1 - .25 * step(-.2, -1, np.sin(a))], 1)
loft(b, BODY, 30, 'plumage', coat)

def feather(b, root, along, side, long, wide, tone, lift=0.0, tip=.75, nl=8, nw=5, camber=.10, droop=.0):
    """One feather: a thin curved blade. `along` and `side` are its directions. tone(t, w) gives a colour."""
    root, along, side = (np.asarray(q, float) for q in (root, along, side))
    along = along / np.linalg.norm(along); side = side - along * (side @ along); side = side / np.linalg.norm(side)
    up = np.cross(side, along); up = up if up[1] > 0 else -up
    v, c = [], []
    for i in range(nl):
        t = i / (nl - 1)
        half = wide / 2 * (min(1, .45 + t * 2.4) if t < tip else math.sqrt(max(0, 1 - ((t - tip) / (1 - tip)) ** 2)))
        for j in range(nw):
            w = j / (nw - 1) * 2 - 1
            v.append(root + along * t * long + side * w * half + up * (lift + camber * wide * (1 - w * w) - droop * t * t * long))
            c.append(tone(t, w))
    f = [(i * nw + j, i * nw + j + 1, (i + 1) * nw + j + 1, (i + 1) * nw + j) for i in range(nl - 1) for j in range(nw - 1)]
    # Keep every top face pointing up, so the shader can tell the grey side from the white side.
    a0, a1, a2 = (np.array(v[k]) for k in f[len(f) // 2][:3])
    if np.cross(a1 - a0, a2 - a0) @ up < 0: f = [q[::-1] for q in f]
    b.add(v, f, 'wingfeather', np.array(c))
    return b

tail = Builder()
for i in range(11):
    k = (i - 5) / 5
    ang = k * .36
    feather(tail, (-3.1, .24 - abs(k) * .1 + (i % 2) * .02, k * .55), (-math.cos(ang), -.03, math.sin(ang)), (0, 0, 1), 2.9 - abs(k) * .25, .78, lambda t, w: (0, 0, 1 - .3 * abs(w) ** 6), tip=.86)
# Folded coverts over the root of the tail.
for i in range(7):
    k = (i - 3) / 3
    feather(tail, (-2.2, .62 - abs(k) * .25, k * .6), (-1, -.16, k * .12), (0, -.2 * k, 1), 2.0, .62, lambda t, w: (.0, 0, 1 - .3 * t), tip=.6, nl=6)

# Eyes: pale yellow with an orange ring. Bill: yellow, hooked, a red spot on the lower half.
for s in (-1, 1):
    n = np.array([.32, .16, s]); n /= np.linalg.norm(n)
    c0 = np.array([4.42, 1.03, s * .615])
    t1 = np.cross(n, [0, 1, 0]); t1 /= np.linalg.norm(t1); t2 = np.cross(t1, n)
    for rad, high, mat in ((.150, .03, 'eyering'), (.122, .055, 'gulleye'), (.056, .078, 'soot')):
        seg = 18
        rings = [(rad, 0), (rad * .92, high * .7), (rad * .55, high), (0.001, high * 1.05)]
        v = [c0 + n * (h - .015) + (t1 * math.cos(q) + t2 * math.sin(q)) * r for r, h in rings for q in np.arange(seg) / seg * 2 * PI]
        b.add(v, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(3) for j in range(seg)], mat)
def bill(b, rows, lower, spot):
    seg = 28
    a = np.arange(seg) / seg * 2 * PI
    v = np.concatenate([np.stack([np.full(seg, x), y + np.where(np.sin(a) > 0, np.sin(a) * hu, np.sin(a) * hd), np.cos(a) * w * (1 - .25 * np.abs(np.sin(a)))], 1) for x, y, hu, hd, w in rows])
    n = len(rows)
    f = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)] + [tuple(range(seg - 1, -1, -1)), tuple((n - 1) * seg + j for j in range(seg))]
    # Red inside, with a yellow rim all round.
    turn = np.sin(np.tile(a, n)) * (1 if lower else -1)
    inside = (turn > .8) & (v[:, 0] < rows[-1][0] - .22)
    red = np.exp(-((v[:, 0] - spot) / .17) ** 2) * (np.abs(np.cos(np.tile(a, n))) > .5) if spot else np.zeros(len(v))
    b.add(v, f, 'bill', np.stack([red, inside.astype(float), step(rows[0][0], rows[-1][0], v[:, 0])], 1))
bill(b, curve([(4.9, .74, .30, .10, .34), (5.25, .73, .25, .06, .24), (5.6, .72, .22, .05, .175), (5.95, .70, .20, .06, .14), (6.18, .64, .19, .10, .11), (6.31, .54, .14, .12, .065), (6.33, .45, .05, .06, .02)], 22), False, 0)
body = b.object('gullbody', 4)
tail_ob = tail.object('tail0')
out.append(body)
# fix_normals would flip the blades, so their winding is put back by hand below.
def upright(ob):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    seen = set()
    for f0 in bm.faces:
        if f0 in seen: continue
        island, queue = [], [f0]; seen.add(f0)
        while queue:
            f = queue.pop(); island.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen: seen.add(g); queue.append(g)
        if sum(f.normal.z * f.calc_area() for f in island) < 0: bmesh.ops.reverse_faces(bm, faces=island)
    bm.to_mesh(ob.data); bm.free()
def add_uv(ob, uvs):
    layer = ob.data.uv_layers.new(name='UVMap')
    loops = np.empty(len(ob.data.loops), dtype=np.int32); ob.data.loops.foreach_get('vertex_index', loops)
    layer.data.foreach_set('uv', np.asarray(uvs, np.float32)[loops].ravel())
def blade_uv(count, nl_nw):
    uv = []
    for nl, nw in nl_nw: uv += [(j / (nw - 1), i / (nl - 1)) for i in range(nl) for j in range(nw)]
    assert len(uv) == count, (len(uv), count)
    return uv
upright(tail_ob); add_uv(tail_ob, blade_uv(len(tail_ob.data.vertices), [(8, 5)] * 11 + [(6, 5)] * 7))
bpy.ops.object.select_all(action='DESELECT')
for o in (tail_ob, body): o.select_set(True)
bpy.context.view_layer.objects.active = body; bpy.ops.object.join(); body.name = 'gullbody'

b = Builder()  # lower jaw, hinged at the origin (5.0, .62 on the bird)
bill(b, curve([(-.12, -.02, .05, .20, .29), (.25, .0, .04, .18, .205), (.6, .0, .03, .16, .155), (.85, .0, .03, .165, .12), (1.08, .02, .03, .08, .065), (1.17, .03, .01, .02, .02)], 18), True, .8)
t = np.linspace(0, 1, 9); b.tube(np.stack([t * .8, .05 + .045 * np.sin(t * 3), 0 * t], 1), .06 * (1 - .7 * t ** 3), 8, 'bill', (0, 1, 0))
out.append(b.object('gulljaw'))

# The right wing, spread flat: shoulder at the origin, the tip along +z. The shader bends it at the wrist (z = 5).
b = Builder(); shapes = []
arm = lambda t: np.array([mixn(.2, 1.5, math.sin(t * PI / 2)), 0, t * 5.0])       # shoulder to wrist
hand = lambda t: np.array([1.5 - 1.1 * t ** 1.5, 0, 5.0 + 2.9 * t])                # wrist to finger tip
def put(*a, nl=8, nw=5, **k):
    feather(b, *a, nl=nl, nw=nw, **k); shapes.append((nl, nw))
def primary(i):
    black = [0, 0, 0, .10, .22, .34, .44, .52, .60, .66][i]
    spot = i >= 8
    def tone(t, w):
        d = 1 - black
        ink = float(step(d - .10, d + .06, t - .10 * (1 - abs(w)))) if black else 0
        white = float(step(.955, .975, t)) if not spot else max(float(step(.965, .98, t)), float(step(.80, .83, t) * step(.91, .88, t)))
        return (1 - white, ink * (1 - white), 1 - .35 * abs(w) ** 5)
    return tone
for i in range(10):
    t = i / 9
    ang = mixn(-.02, 1.22, t ** 1.15)
    long = [4.3, 4.5, 4.75, 5.0, 5.3, 5.6, 5.85, 6.0, 6.0, 5.75][i]
    put(hand(t) + np.array([-.1, -.012 * i, 0]), (-math.cos(ang), -.01, math.sin(ang)), (math.sin(ang), 0, math.cos(ang)), long, .92 - t * .12, primary(i), nl=16, tip=.80, camber=.07, droop=-.02)
for i in range(15):
    t = (i + .3) / 15
    put(arm(t) + np.array([-.1, .012 + .008 * i % .02, 0]), (-1, -.03, mixn(-.16, 0, t)), (0, 0, 1), mixn(3.7, 4.3, t), .80,
        lambda t, w: (float(1 - step(.86, .90, t)), 0, 1 - .35 * abs(w) ** 5), tip=.88, camber=.09, droop=.02)
def covert(top):
    return lambda t, w: (1.0 if top else 0.0, 0, 1 - .38 * abs(w) ** 4 - .16 * t)
for top in (True, False):
    s = 1 if top else -1
    for r, (long, back, count, lift) in enumerate([(2.5, .25, 19, .055), (1.75, .05, 22, .095), (1.15, -.12, 25, .13), (.85, -.32, 27, .165), (.62, -.50, 29, .17)] if top else [(2.5, .25, 17, .055), (1.6, .0, 20, .10), (.95, -.3, 23, .14)]):
        for i in range(count):
            u = (i + (r % 2) * .5) / count
            if u < .62: p, ang = arm(u / .62), mixn(-.14, 0, u / .62)
            else: q = (u - .62) / .38; p, ang = hand(q * .97), mixn(-.02, 1.0, q ** 1.2)
            put(p + np.array([-back, s * lift, 0]), (-math.cos(ang), -.02 * s, math.sin(ang)), (math.sin(ang), 0, math.cos(ang)), long * (1 - .25 * max(0, u - .62) / .38) * rng.uniform(.95, 1.05), .66 - r * .075,
                covert(top), nl=6, tip=.55, camber=.12 * s)
wing = b.object('w0'); upright(wing); add_uv(wing, blade_uv(len(wing.data.vertices), shapes))
b = Builder()  # the leading edge: arm and hand under small feathers
pts = [arm(t) for t in np.linspace(0, 1, 10)] + [hand(t) for t in np.linspace(.1, 1.0, 8)]
rad = np.concatenate([np.linspace(.50, .27, 10), np.linspace(.24, .06, 8)])
v = []; seg = 14; c = []
for i, (p, r) in enumerate(zip(pts, rad)):
    for j in range(seg):
        a = j / seg * 2 * PI
        v.append(p + np.array([math.cos(a) * r * 1.15 - r * .55, math.sin(a) * r * .42, 0])); c.append((float(step(-.1, .3, math.sin(a))), 0, .95))
n = len(pts)
b.add(v, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)] + [tuple(range(seg)), tuple((n - 1) * seg + j for j in range(seg))], 'wingfeather', np.array(c))
lead = b.object('w1'); add_uv(lead, [(.5, .3)] * len(v))
bpy.ops.object.select_all(action='DESELECT')
for o in (lead, wing): o.select_set(True)
bpy.context.view_layer.objects.active = wing; bpy.ops.object.join(); wing.name = 'gullwing'
out.append(wing)

# ---- A teaspoon hung by its handle: the top at the origin, the bowl 2.8 below, its hollow facing -x.
b = Builder()
rows = curve([(0, .15, .03, 0), (-.16, .20, .035, 0), (-.5, .15, .04, 0), (-1.1, .085, .05, 0), (-1.62, .075, .06, 0), (-1.80, .11, .055, .02), (-1.98, .22, .04, .09), (-2.2, .295, .035, .15), (-2.42, .30, .035, .165), (-2.62, .235, .035, .13), (-2.76, .12, .035, .05), (-2.80, .03, .03, .0)], 64)
seg = 20; v = []
for y, w, th, dish in rows:
    for j in range(seg):
        a = j / seg * 2 * PI; k = math.cos(a)
        v.append((dish * (1 - k * k) + math.sin(a) * th + (.02 * math.cos(y * 2)), y, k * w))
n = len(rows)
b.add(v, [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)] + [tuple(range(seg)), tuple((n - 1) * seg + j for j in range(seg))], 'silver')
for i in range(6):
    t = np.linspace(0, 2 * PI, 15); r = .19 - abs(i - 2) * .004
    b.tube(np.stack([np.cos(t) * .065 + .02, -.20 - i * .035 + (.03 if i % 2 else -.03) * np.sin(t), np.sin(t) * r], 1), .019, 5, 'twine')
b.tube([(.02, -.2, .06), (.03, .02, .03), (.0, .22, 0)], .02, 5, 'twine')
out.append(b.object('spoon', 1))

# ---- A pink wafer 3 long and 4 wide, in two halves that meet along a jagged break. Top at y = 0.
# Colour red: 1 for cream. uv.x: distance from the break. uv.y: across.
LAYERS = [(0, .075, 0), (.075, .125, 1), (.125, .19, 0), (.19, .24, 1), (.24, .32, 0)]
NZ = 22
zs = np.linspace(-2, 2, NZ + 1)
def break_at(z, seed): return .16 * noise3(np.stack([z * 1.1, z * 0 + .5, z * 0], 1), 3) + .10 * noise3(np.stack([z * 3.1, z * 0, z * 0], 1), 4) + .05 * noise3(np.stack([z * 7, z * 0 + seed * 1.7, z * 0], 1), 5)
for name, s in (('waferA', -1), ('waferB', 1)):
    b = Builder(); uv = []
    for k, (top, low, cream) in enumerate(LAYERS):
        inset = .035 if cream else 0
        rough = lambda q: .018 * noise3(np.stack([q * 5, q * 0 + k * 3, q * 0], 1), 9)
        snap = break_at(zs, k if k else 0) if not k else break_at(zs, k)
        outer = s * (1.485 - inset) + rough(zs)
        z = np.where(np.abs(zs) == 2, np.sign(zs) * (2 - inset), zs)
        NX = 4 if k == 0 else 1
        lay = []
        for y in (-top, -low):
            for i in range(NX + 1):
                x = snap + (outer - snap) * i / NX
                e = np.array([0.0] * len(z)); e[0] = rough(np.array([x[0]]))[0]; e[-1] = rough(np.array([x[-1] + 9]))[0]
                bump = .006 * noise3(np.stack([x * 1.5, z * 1.5, 0 * z], 1), 12) if (k == 0 and y == -top) else 0
                lay.append(np.stack([x, np.full(len(z), y) + bump, z + e], 1))
                uv += [(abs(q), zz) for q, zz in zip(x - snap, z)]
        v = np.concatenate(lay); m = NZ + 1; w = NX + 1
        f = []
        for i in range(NX):
            for j in range(NZ):
                a = i * m + j; f.append((a, a + 1, a + m + 1, a + m)); a += w * m; f.append((a, a + m, a + m + 1, a + 1))
        for j in range(NZ):
            for i in (0, NX): a = i * m + j; f.append((a, a + w * m, a + w * m + 1, a + 1))
        for i in range(NX):
            for j in (0, NZ): a = i * m + j; f.append((a, a + m, a + m + w * m, a + w * m))
        b.add(v, f, 'wafer', (cream, 1 - k * .06, 1))
    ob = b.object(name, smooth=False); add_uv(ob, uv); out.append(ob)

# ---- Washing. Hangs from y = 0. Colour is the dye; a shared shader adds folds of light and sways it.
def cloth(name, shape, dye, nu=22, nv=26):
    """shape(v) gives the left and right edges at each height. dye(x, y) gives a colour."""
    b = Builder(); vs, cs = [], []
    for i in range(nv):
        t = i / (nv - 1); lo, hi, y = shape(t)
        for j in range(nu):
            x = mixn(lo, hi, j / (nu - 1))
            fold = .55 * math.sin(x * .95 + .7 * math.sin(y * .25)) * (.25 + t) + .35 * math.sin(y * .3 + x * .15) * t
            vs.append((x, y, fold)); cs.append(dye(x, y))
    f = [(i * nu + j, i * nu + j + 1, (i + 1) * nu + j + 1, (i + 1) * nu + j) for i in range(nv - 1) for j in range(nu - 1)]
    b.add(vs, f, 'laundry', np.array(cs)); ob = b.object(name, 6); out.append(ob)
cream_, blue, red = np.array([.62, .57, .47]), np.array([.10, .19, .36]), np.array([.42, .07, .05])
stripe = lambda q, p, w: (q % p) < w
cloth('sheet', lambda t: (-13, 13, -24 * t), lambda x, y: cream_ * (.93 if stripe(x, 6.5, .35) or stripe(-y, 6, .35) else 1.06), 34, 26)
cloth('shirt', lambda t: ((-8.6, 8.6, -15.6 * t) if t < .29 else (-4.9 - .5 * t, 4.9 + .5 * t, -15.6 * t)), lambda x, y: mixn(cream_ * 1.05, blue, .9 if stripe(-y + 1.2, 1.56, .5) else .0), 26, 61)
b = Builder()  # a pair of socks
for s in (-1, 1):
    path = curve([(0, 0, 0), (0, -2.4, .1), (.05, -4.6, 0), (.35, -5.7, 0), (1.3, -6.3, .05), (2.5, -6.45, .1)], 26)
    d = np.gradient(path, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
    v, c = [], []
    for i, (p, q) in enumerate(zip(path, d)):
        r = [1.0, .96, .9, .92, .98, .9, .42][min(6, int(i / 25 * 6.01))]; side = np.array([-q[1], q[0], 0])
        for j in range(14):
            a = j / 14 * 2 * PI; v.append(p + side * math.cos(a) * r * .95 + np.array([0, 0, math.sin(a) * r * .26]) + np.array([s * 1.7, 0, 0]))
            c.append(red * 1.25 if i < 4 or i > 21 or 13 < i < 17 else cream_)
    b.add(v, [(i * 14 + j, i * 14 + (j + 1) % 14, (i + 1) * 14 + (j + 1) % 14, (i + 1) * 14 + j) for i in range(25) for j in range(14)] + [tuple(range(14)), tuple(25 * 14 + j for j in range(14))], 'laundry', np.array(c))
out.append(b.object('socks', 6))

# A blown leaf: the plane-tree leaf again, light enough for a gust to carry two dozen.
b = Builder(); nu, nv = 4, 25; v = []
for i in range(nu):
    for j in range(nv):
        a = (j / (nv - 1) * 2 - 1) * 2.75; r = i / (nu - 1) * (.55 + .45 * max(0, math.cos(2.5 * a)) ** .7) * 1.25 * (1 - .25 * abs(a) / 2.75)
        v.append((r * math.cos(a), .20 * r * r * (1 + .5 * math.sin(3 * a)), r * math.sin(a)))
tone = np.array([(.5 + .5 * abs(math.cos(2.5 * (j / (nv - 1) * 2 - 1) * 2.75)) ** 14, i / (nu - 1), 1) for i in range(nu) for j in range(nv)])
b.add(v, [(i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, (i + 1) * nv + j) for i in range(nu - 1) for j in range(nv - 1)], 'blownleaf', tone)
b.tube([(0, .01, 0), (-.5, .07, .04), (-1.0, .22, .12)], [.03, .022, .034], 5, 'blownleaf', (1, 0, 1))
out.append(b.object('leafLow', 1.5))

export(os.path.join(BUILD, 'perils.glb'), out)
for o in out: print('  ', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
