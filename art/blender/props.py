"""Builds the prop kit. Run: blender --background --python art/blender/props.py
One unit is about 5 cm of the real world, so a chimney pot is 16 units tall."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import numpy as np
from kit import *

clear()
rng = np.random.default_rng(12)
out = []
rot_y = lambda a: np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
rot_x = lambda a: np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
rot_z = lambda a: np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])

# ---- Biscuit: two ridged wafers with uneven cream squeezed between. Axle along z.
def wafer(outward, seed):
    seg = 288
    a = np.arange(seg) / seg * 2 * math.pi
    ridge = 0.5 + 0.5 * np.cos(a * 60)
    ridge = ridge ** 0.7
    # (radius, distance out from the cream, how much the rim ridges show)
    prof = [(0.02, .066, 0), (.12, .066, 0), (.22, .066, 0), (.32, .066, 0), (.40, .066, 0), (.425, .068, .1), (.437, .078, .3), (.452, .086, .6), (.468, .085, .9), (.480, .076, 1), (.488, .062, 1), (.4905, .045, 1), (.4885, .025, 1), (.480, .010, .9), (.462, .003, .4), (.42, .0, 0), (.30, .0, 0)]
    v, uv = [], []
    for r, h, k in prof:
        rr = r + k * (ridge - 1) * 0.013
        v.append(np.stack([np.cos(a) * rr, np.sin(a) * rr, np.full(seg, h)], 1))
    v = np.concatenate(v)
    rad = np.hypot(v[:, 0], v[:, 1])
    edge = np.clip((rad - 0.42) / 0.05, 0, 1)
    # Crumbled rim: a few real bites of missing grain, and an uneven bake.
    chip = np.clip(fbm3(v * np.array([13, 13, 9]), 3, seed) - 0.40, 0, 1) * edge
    grain = fbm3(v * 70, 2, seed + 5) * 0.0012 * edge
    v[:, :2] *= (1 - chip * 0.16 + grain)[:, None]
    v[:, 2] += fbm3(v * 6, 2, seed + 9) * 0.004 - chip * 0.03
    uv = v[:, :2] / (2 * 0.44) + 0.5
    v[:, 2] = outward * (v[:, 2] + 0.034)
    f = [(i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg) for i in range(len(prof) - 1) for j in range(seg)]
    f.append(tuple(range(seg)))
    # Colour red channel: 1 on the flat face, where the pattern goes. Green: crevice shade.
    shade = np.ones((len(v), 3))
    shade[:, 0] = np.clip((0.425 - rad) / 0.02, 0, 1)
    shade[:, 1] = np.clip(1 - 0.55 * np.repeat([p[2] for p in prof], seg) * (1 - np.tile(ridge, len(prof))) - chip * 1.2, 0.25, 1)
    ob = mesh_object('w', v, f, ('cocoa',), colors=shade, uvs=uv)
    fix_normals(ob)
    return ob
seg = 160
a = np.arange(seg) / seg * 2 * math.pi
b = Builder()
v = []
for z, k in ((-.040, .92), (-.036, .985), (-.02, 1.0), (0, 1.006), (.02, 1.0), (.036, .985), (.040, .92)):
    q = np.stack([np.cos(a), np.sin(a), np.full(seg, z * 9)], 1)
    rr = (0.440 + 0.034 * fbm3(q * 1.6, 2, 3) + 0.014 * fbm3(q * np.array([6, 6, 1]), 2, 4)) * k
    v.append(np.stack([np.cos(a) * rr, np.sin(a) * rr, np.full(seg, z) + 0.004 * fbm3(q * 3, 2, 8)], 1))
b.add(np.concatenate(v), [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(6) for j in range(seg)], 'cream')
cream = b.object('cream', 0.5)
parts = [wafer(1, 21), wafer(-1, 22), cream]
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
parts[0].name = 'biscuit'
out.append(parts[0])

# ---- Lantern: a jam jar with a birthday candle, hung from a skewer tied with twine.
b = Builder()
pole = [(0.0 + 0.012 * math.sin(i * .9), -0.55 + i * 0.32, 0) for i in range(11)]
b.tube(pole, [0.052] * 9 + [0.045, 0.012], 14, 'wood')
arm = [(0, 2.36, 0.10), (0, 2.42, -0.12), (0, 2.47, -0.36), (0, 2.50, -0.62)]
b.tube(arm, [0.034, 0.036, 0.034, 0.026], 12, 'wood')
for i in range(7):
    t = np.linspace(0, 2 * math.pi, 17)
    tilt = 0.5 if i % 2 else -0.5
    b.tube(np.stack([np.cos(t) * 0.066, 2.33 + i * 0.022 + tilt * 0.05 * np.sin(t), np.sin(t) * 0.066], 1), 0.0135, 6, 'twine')
b.tube([(0.05, 2.36, 0.03), (0.10, 2.27, 0.06), (0.12, 2.16, 0.05), (0.14, 2.10, 0.07)], 0.011, 6, 'twine')
jar = np.array([0, 0, -0.50])
hook = [(0, 2.50, -0.50), (0.03, 2.47, -0.50), (0, 2.42, -0.50), (0, 2.36, -0.50)]
b.tube(hook, 0.010, 7, 'metal')
t = np.linspace(0, math.pi, 13)
b.tube(np.stack([np.zeros(13), 2.20 + 0.165 * np.sin(t), -0.50 + 0.150 * np.cos(t)], 1), 0.009, 7, 'metal')
b.lathe([(0.0, 2.218), (0.10, 2.220), (0.137, 2.214), (0.143, 2.200), (0.143, 2.165), (0.138, 2.160)], 40, 'metal', at=jar)
b.lathe([(0.128, 2.168), (0.129, 2.140), (0.150, 2.110), (0.164, 2.070), (0.166, 1.84), (0.158, 1.800), (0.130, 1.785), (0.0, 1.790)], 40, 'glass', at=jar)
b.lathe([(0.0, 1.806), (0.125, 1.803), (0.146, 1.815), (0.150, 1.840), (0.10, 1.848), (0.0, 1.850)], 32, 'wax', (0.95, 0.90, 0.82), at=jar, wobble=0.03)
tw = np.arange(14)
b.lathe([(0.034, 1.845), (0.032, 1.90), (0.031, 1.96), (0.028, 1.985), (0.012, 1.978), (0.0, 1.976)], 18, 'wax', (0.90, 0.42, 0.34), at=jar, wobble=0.05)
b.tube([(0, 1.975, -0.50), (0.003, 1.995, -0.50), (0.008, 2.010, -0.498)], 0.0035, 5, 'wick')
b.lathe([(0.0, 1.992), (0.010, 2.000), (0.0155, 2.016), (0.013, 2.038), (0.006, 2.062), (0.0, 2.084)], 14, 'flame', at=jar)
lantern = b.object('lantern', 0.6)
sharp(lantern, 50)
out.append(lantern)

# ---- Chimney stack: every brick is its own shape. Long side across the roof.
b = Builder()
bricks, pots = [], []   # remembered, so the distant stack has every brick in the same place
L, W, T, H = 4.55, 2.15, 1.36, 0.20   # brick length, width, height, mortar gap
def course(y, hx, hz, shift, tone=1.0, grow=0):
    hx, hz = hx + grow, hz + grow
    for face in range(4):
        along = hz if face < 2 else hx
        fixed = (hx if face < 2 else hz) * (1 if face % 2 else -1)
        x = -along + (L / 2 if (shift + face // 2) % 2 else 0) - (L / 2 if (shift + face // 2) % 2 else 0)
        step = L + H
        start = -along - (step / 2 if (shift + face // 2) % 2 else 0)
        while start < along - 0.1:
            lo, hi = max(start, -along), min(start + L, along)
            start += step
            if hi - lo < 0.5: continue
            depth = 0.9
            push = rng.normal(0, 0.05)
            a, c = sorted([fixed + math.copysign(push, fixed), fixed - math.copysign(depth, fixed)])
            box_lo, box_hi = ([a, y, lo], [c, y + T, hi]) if face < 2 else ([lo, y, a], [hi, y + T, c])
            shade = tone * np.clip(rng.normal(0.62, 0.2), 0.2, 1.05)
            hue = rng.random()
            turn = rot_y(rng.normal(0, 0.010)) @ rot_z(rng.normal(0, 0.006))
            tone3 = (shade, hue, rng.random())
            b.box(box_lo, box_hi, 'brick', tone3, bevel=0.10, turn=turn, jitter=0.025, rng=rng)
            bricks.append((box_lo, box_hi, tone3, turn))
hx, hz = 5.2, 17.0
rows = 27
b.box((-hx + 0.28, -14, -hz + 0.28), (hx - 0.28, rows * (T + H) - 14, hz - 0.28), 'mortar')
for r in range(rows):
    grow = {rows - 5: 0.35, rows - 4: 0.75, rows - 3: 0.75, rows - 2: 0.3}.get(r, 0)
    course(-14 + r * (T + H), hx, hz, r, 1.0 - 0.25 * (r > rows - 6), grow)
top = -14 + rows * (T + H)
n = 26
g = np.array([[x, 0, z] for x in np.linspace(-1, 1, 11) for z in np.linspace(-1, 1, n)])
hgt = top + 0.1 + 1.5 * (1 - np.abs(g[:, 0]) ** 2.5) * (1 - np.abs(g[:, 2]) ** 9) + 0.28 * fbm3(g * np.array([3, 1, 12]), 3, 2)
b.add(np.stack([g[:, 0] * (hx - .1), hgt, g[:, 2] * (hz - .1)], 1), [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(10) for j in range(n - 1)], 'mortar')
def pot(b, at, h, r, crown, seed, seg=72, col=(1, 1, 1)):
    # The foot is a soft roll that eases into the wall, as thrown clay does.
    p = [(r * 1.10, 0), (r * 1.125, 0.35), (r * 1.115, 0.75), (r * 1.07, 1.1), (r * 1.02, 1.45), (r * 0.99, 2.0), (r * 0.965, 3.2), (r * 0.93, h * 0.45), (r * 0.84, h - 2.2), (r * 0.98, h - 1.9), (r * 1.02, h - 1.4), (r * 0.90, h - 1.0), (r * 0.92, h - 0.2), (r * 0.88, h), (r * 0.74, h - 0.05), (r * 0.70, h - 1.5), (r * 0.70, h - 7)]
    if crown: p = [(q[0] * (1.10 if q[1] > h - 2.3 else 1), q[1]) for q in p]
    b.lathe(p, seg, 'pot', col, at=at, wobble=0.012, seed=seed, wrap=2)
    b.lathe([(r * 0.71, h - 6), (0.0, h - 6)], 20, 'soot', at=at)
for i, z in enumerate((-13.2, -6.7, 0.2, 6.6, 13.1)):
    pots.append(((rng.normal(0, .25), top + 0.7, z), [15.5, 13.2, 17.5, 13.4, 15.2][i], [2.55, 2.6, 2.4, 2.65, 2.5][i], i == 2, i, (0.75 + 0.3 * rng.random(), rng.random(), 1)))
stack = b.object('stack', 7)
sharp(stack, 40)
out.append(stack)
# Pots are kept apart from the bricks, so no two neighbouring stacks need wear the same row. Places along z, height, radius, crown.
own = np.random.default_rng(77)
def row(places): return [((own.normal(0, .3), top + .7, z), h, r, crown, 10 + k, (.6 + .5 * own.random(), own.random(), 1)) for k, (z, h, r, crown) in enumerate(places)]
SETS = {
    'potsA': pots,
    'potsB': row([(-12.6, 10.6, 3.0, False), (-4.4, 19.6, 2.25, True), (3.4, 12.6, 2.75, False), (12.2, 16.4, 2.3, True)]),
    'potsC': row([(-13.7, 17.6, 2.25, False), (-8.1, 17.0, 2.3, False), (.2, 13.6, 2.95, True), (12.6, 11.2, 2.6, False)]),
}
for name, places in SETS.items():
    b = Builder()
    for at, h, r, crown, seed, col in places: pot(b, at, h, r, crown, seed, col=col)
    ob = b.object(name, 7); sharp(ob, 40); out.append(ob)
    b = Builder()
    for at, h, r, crown, seed, col in places:
        k = 1.1 if crown else 1
        b.lathe([(r * 1.115, 0), (r * 1.1, .9), (r * .99, 2), (r * .84, h - 2.2), (r * k, h - 1.8), (r * k, h - 1.3), (r * .91 * k, h - .9), (r * .88 * k, h), (r * .7, h), (r * .7, h - 3)], 18, 'pot', col, at=at, wrap=2)
        b.lathe([(r * .7, h - 2), (0, h - 2)], 9, 'soot', at=at)
    ob = b.object(name + 'Far', 7); sharp(ob, 40); out.append(ob)
# The same stack for the distance: plain bricks.
b = Builder()
b.box((-hx + 0.28, -14, -hz + 0.28), (hx - 0.28, top, hz - 0.28), 'mortar')
for lo, hi, tone3, turn in bricks: b.box(lo, hi, 'brick', tone3, turn=turn)
b.add([(-hx, top + .1, -hz), (-hx, top + .1, hz), (0, top + 1.5, hz - 1.5), (0, top + 1.5, -hz + 1.5), (hx, top + .1, -hz), (hx, top + .1, hz)], [(0, 1, 2, 3), (3, 2, 5, 4), (1, 5, 2), (0, 3, 4)], 'mortar')
far = b.object('stackFar', 7); sharp(far, 40); out.append(far)

# ---- Slates: eight different broken edges. Length runs along x, down the slope.
for k in range(8):
    nx, nz = 15, 9
    lx, lz, th = 10.0, 5.35, 0.44
    g = np.array([[i / (nx - 1), j / (nz - 1) * 2 - 1] for i in range(nx) for j in range(nz)])
    p = np.stack([g[:, 0] * lx, np.zeros(len(g)), g[:, 1] * lz / 2], 1)
    nibble = fbm3(p * np.array([0.0, 0, 0.9]) + k * 7.1, 4, k)
    end = np.clip((g[:, 0] - 0.86) / 0.14, 0, 1)
    p[:, 0] -= end * (0.20 + 0.42 * np.clip(nibble, -0.4, 1) + (1.0 if k == 3 else 0) * np.clip(g[:, 1] - 0.45, 0, 1) * 2.4)
    p[:, 2] += np.sign(g[:, 1]) * (np.abs(g[:, 1]) > 0.98) * (0.09 * fbm3(p * np.array([0.8, 0, 0]) + k * 3.3, 3, k + 20) - 0.05)
    surf = 0.060 * fbm3(p * np.array([0.35, 0, 0.8]) + k * 11, 3, k + 40)
    border = np.minimum((1 - g[:, 0]) * lx, (1 - np.abs(g[:, 1])) * lz / 2)
    topv, bot = p.copy(), p.copy()
    topv[:, 1] = th / 2 + surf - 0.11 * np.clip(1 - border / 0.25, 0, 1)
    bot[:, 1] = -th / 2
    m = len(p)
    f = [(i * nz + j, i * nz + j + 1, (i + 1) * nz + j + 1, (i + 1) * nz + j) for i in range(nx - 1) for j in range(nz - 1)]
    e = [j for j in range(nz)] + [i * nz + nz - 1 for i in range(1, nx)] + [(nx - 1) * nz + j for j in range(nz - 2, -1, -1)] + [i * nz for i in range(nx - 2, 0, -1)]
    f += [(e[i], e[(i + 1) % len(e)], e[(i + 1) % len(e)] + m, e[i] + m) for i in range(len(e))]
    col = np.ones((2 * m, 3)); col[:m, 1] = np.clip(border / 0.6, 0, 1); col[m:, 1] = 0.3
    ob = mesh_object(f'slate{k}', np.concatenate([topv, bot]), f, ('slate',), colors=col, uv_scale=9)
    fix_normals(ob); sharp(ob, 50)
    out.append(ob)

# A slate for the distance: top, lower lip and sides, nothing underneath.
lx, lz, th = 9.8, 5.35, 0.44
c8 = [(x, y, z) for y in (th / 2, -th / 2) for x in (0, lx) for z in (-lz / 2, lz / 2)]
ob = mesh_object('slateFar', c8, [(0, 1, 3, 2), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], ('slate',), uv_scale=9, smooth=False)
out.append(ob)

# ---- Clay ridge tile, one per 9 units of roof ridge.
nx, na = 13, 17
v = []
for s, off in ((1, 0), (0, 0.42)):
    for i in range(nx):
        for j in range(na):
            t = (j / (na - 1) * 2 - 1)
            x = (i / (nx - 1)) * 9.05
            w = 3.05 - off
            lip = 0.20 * (i < 2)
            a = t * 1.05
            v.append((x, (math.cos(a) - 1) * w * 1.25 + (w + lip) * 0.16 - off * 0.3 + lip * 0.7, math.sin(a) * (w + lip) * 1.12))
v = np.array(v)
v += 0.05 * np.stack([fbm3(v * 0.7 + s, 3, s) for s in range(3)], 1)
m = nx * na
f = [(i * na + j, i * na + j + 1, (i + 1) * na + j + 1, (i + 1) * na + j) for i in range(nx - 1) for j in range(na - 1)]
f += [tuple(q + m for q in t[::-1]) for t in f]
e = [j for j in range(na)] + [i * na + na - 1 for i in range(1, nx)] + [(nx - 1) * na + j for j in range(na - 2, -1, -1)] + [i * na for i in range(nx - 2, 0, -1)]
f += [(e[i], e[(i + 1) % len(e)], e[(i + 1) % len(e)] + m, e[i] + m) for i in range(len(e))]
ob = mesh_object('ridge', v, f, ('pot',), uv_scale=7); fix_normals(ob); sharp(ob, 45); out.append(ob)
v = np.array([(x, (math.cos(a) - 1) * 3.05 * 1.25 + 3.05 * 0.16, math.sin(a) * 3.05 * 1.12) for x in (0, 9.05) for a in np.linspace(-1.05, 1.05, 7)])
ob = mesh_object('ridgeFar', v, [(j, j + 1, j + 8, j + 7) for j in range(6)], ('pot',), uv_scale=7); out.append(ob)

# ---- Moss cushions and crumbs: lumpy blobs.
import bmesh
def blob(name, mat, sub, seed, amp, freq, squash=(1, 1, 1), uv=None, flat=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); bm.verts.index_update()
    v = np.array([q.co[:] for q in bm.verts]); f = [[q.index for q in t.verts] for t in bm.faces]; bm.free()
    n1 = fbm3(v * freq, 3, seed); n2 = noise3(v * freq * 4.2, seed + 3)
    v = v * (1 + amp * n1 + amp * 0.45 * n2)[:, None] * np.array(squash)
    if flat is not None: v[:, 1] = np.maximum(v[:, 1], flat)
    ob = mesh_object(name, v, f, (mat,), colors=np.stack([np.clip(0.5 + 0.5 * n1 + 0.3 * n2, 0, 1)] * 3, 1), uv_scale=uv)
    fix_normals(ob); out.append(ob)
# A moss cushion is a run of low domes grown together. It fills -1..1 across the roof (z) and down it (x), and is 1 high.
for k in range(4):
    r2 = np.random.default_rng(70 + k)
    nx, nz = 13, 34
    g = np.array([[i / (nx - 1) * 2 - 1, j / (nz - 1) * 2 - 1] for i in range(nx) for j in range(nz)])
    hgt = np.zeros(len(g))
    for q in range(9):
        cx, cz = r2.uniform(-0.55, 0.15), np.clip(-0.8 + q * 0.2 + r2.normal(0, 0.07), -0.8, 0.8)
        rx, rz = r2.uniform(0.55, 0.85), r2.uniform(0.24, 0.42)
        d = ((g[:, 0] - cx) / rx) ** 2 + ((g[:, 1] - cz) / rz) ** 2
        dome = r2.uniform(0.62, 0.9) * (1 - 0.6 * cz * cz) * np.sqrt(np.clip(1 - d, 0, 1))
        hgt = np.sqrt(hgt ** 2 + 0.35 * hgt * dome + dome ** 2) if q else dome
    hgt = np.clip(hgt, 0, 1.15)
    v = np.stack([g[:, 0], hgt, g[:, 1]], 1)
    # The skirt goes below the slate, so the outline is where dome meets stone and never the edge of the mesh.
    v[:, 1] += 0.04 * fbm3(np.stack([g[:, 0] * 2, hgt, g[:, 1] * 6], 1), 2, 70 + k) - 0.22
    f = [(i * nz + j, i * nz + j + 1, (i + 1) * nz + j + 1, (i + 1) * nz + j) for i in range(nx - 1) for j in range(nz - 1)]
    f = [q for q in f if max(hgt[list(q)]) > 0]
    ob = mesh_object(f'moss{k}', v, f, ('moss',), colors=np.stack([np.clip(hgt, 0, 1)] * 3, 1), uv_scale=1)
    fix_normals(ob); out.append(ob)
for k in range(4): blob(f'crumb{k}', 'crumbs', 2, 50 + k, 0.40, 1.5 + 0.3 * k, (1, 0.72, 0.85), 1.5)

# ---- Far terrace: one house, 100 wide (z) by 120 deep (x), ridge at y = 0.
b = Builder()
W, D, RH, WH = 100, 58, 44, 190
def roof(sign):
    b.add([(0, 0, -W / 2), (0, 0, W / 2), (sign * D, -RH, W / 2), (sign * D, -RH, -W / 2)], [(0, 1, 2, 3)], 'farslate')
roof(1); roof(-1)
b.box((-D + 2, -RH - WH, -W / 2), (D - 2, -RH + 1, W / 2), 'wall')
b.add([(0, 0, W / 2), (D, -RH, W / 2), (-D, -RH, W / 2)], [(0, 1, 2)], 'wall')
b.add([(0, 0, -W / 2), (D, -RH, -W / 2), (-D, -RH, -W / 2)], [(0, 2, 1)], 'wall')
for s in (1, -1):  # parapet, gutter and party walls
    b.box((s * D - 3, -RH - 6, -W / 2), (s * D + 3, -RH + 9, W / 2), 'wall')
    b.box((s * D - 3.6, -RH + 9, -W / 2), (s * D + 3.6, -RH + 11.5, W / 2), 'stone')
    q = [(0, 5, 0), (s * D, -RH + 11, 0), (s * D, -RH - 4, 0), (0, -6, 0)]
    vv = [(x, y, W / 2 - 3 + dz) for dz in (0, 6) for x, y, _ in q]
    b.add(vv, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2)], 'wall')
b.box((-20, -30, W / 2 - 7), (20, 30, W / 2 + 7), 'wall')
b.box((-21.5, 24, W / 2 - 8.5), (21.5, 28, W / 2 + 8.5), 'wall')
b.box((-20, 30, W / 2 - 7), (20, 32, W / 2 + 7), 'stone')
for i in range(6):
    b.lathe([(3.1, 0), (2.6, 9 + (i * 7 % 4)), (3.0, 10.5 + (i * 7 % 4)), (2.0, 10.6 + (i * 7 % 4)), (0, 9)], 8, 'pot', at=(-16.5 + i * 6.6, 32, W / 2), color=(0.8 + 0.25 * rng.random(), rng.random(), 1))
for s in (1, -1):
    for zc in (-24, 14):
        y0, x1 = -RH + 8, s * (D - 8)
        b.box(sorted([(s * 14, y0, zc - 11), (x1, y0, zc - 11)])[0], (max(s * 14, x1), y0 + 25, zc + 11), 'farslate')
        lo, hi = sorted([x1 + s * 0.2, x1 + s * 0.9])
        b.box((lo, y0 + 4, zc - 8), (hi, y0 + 21, zc + 8), 'pane')
        for zz in (-8.6, -0.7, 7.2): b.box((min(lo, hi + s), y0 + 3, zc + zz), (max(lo, hi + s), y0 + 22, zc + zz + 1.4), 'white')
        for yy in (3, 12, 21): b.box((min(lo, hi + s), y0 + yy, zc - 8.6), (max(lo, hi + s), y0 + yy + 1.4, zc + 8.6), 'white')
        rx = sorted([s * 6, x1 + s * 2.5])
        b.add([(rx[0], y0 + 25, zc - 13), (rx[1], y0 + 25, zc - 13), (rx[1], y0 + 25, zc + 13), (rx[0], y0 + 25, zc + 13), (rx[0], y0 + 30, zc), (rx[1], y0 + 30, zc)], [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5)], 'farslate')
    for zc in (-30, 0, 30):
        for yy in (-RH - 52, -RH - 110):
            lo, hi = sorted([s * (D - 2.2), s * (D - 1.2)])
            b.box((lo, yy, zc - 8), (hi, yy + 34, zc + 8), 'pane')
            for zz in (-9, -0.8, 7.4): b.box((min(lo, hi + s * .6), yy - 1, zc + zz), (max(lo, hi + s * .6), yy + 35, zc + zz + 1.6), 'white')
            for y2 in (-1, 16, 33): b.box((min(lo, hi + s * .6), yy + y2, zc - 9), (max(lo, hi + s * .6), yy + y2 + 1.6, zc + 9), 'white')
terrace = b.object('terrace', 38, smooth=False)
out.append(terrace)

# ---- The same house for the distance, where window bars and gutters are thinner than a pixel.
b = Builder()
roof(1); roof(-1)
b.box((-D + 2, -RH - 60, -W / 2), (D - 2, -RH + 1, W / 2), 'wall')
b.add([(0, 0, W / 2), (D, -RH, W / 2), (-D, -RH, W / 2)], [(0, 1, 2)], 'wall')
b.add([(0, 0, -W / 2), (D, -RH, -W / 2), (-D, -RH, -W / 2)], [(0, 2, 1)], 'wall')
for s in (1, -1):
    b.box((s * D - 3, -RH - 6, -W / 2), (s * D + 3, -RH + 11.5, W / 2), 'wall')
    b.add([(0, 5, W / 2 - 3), (s * D, -RH + 11, W / 2 - 3), (s * D, -RH + 11, W / 2 + 3), (0, 5, W / 2 + 3), (0, -6, W / 2 - 3), (s * D, -RH - 4, W / 2 - 3), (s * D, -RH - 4, W / 2 + 3), (0, -6, W / 2 + 3)], [(0, 1, 2, 3), (4, 5, 1, 0), (3, 2, 6, 7)], 'wall')
    for zc in (-24, 14):
        y0, x1 = -RH + 8, s * (D - 8)
        b.box((min(s * 14, x1), y0, zc - 11), (max(s * 14, x1), y0 + 25, zc + 11), 'farslate')
        xa, xb = s * 6, x1 + s * 2.5
        b.add([(xa, y0 + 25, zc - 13), (xb, y0 + 25, zc - 13), (xb, y0 + 25, zc + 13), (xa, y0 + 25, zc + 13), (xa, y0 + 30, zc), (xb, y0 + 30, zc)], [(0, 1, 5, 4), (3, 4, 5, 2), (1, 2, 5)], 'farslate')
b.box((-20, -30, W / 2 - 7), (20, 32, W / 2 + 7), 'wall')
b.box((-21.5, 24, W / 2 - 8.5), (21.5, 28, W / 2 + 8.5), 'wall')
for i in range(6):
    b.lathe([(3.0, 0), (2.6, 10.6 + (i * 7 % 4)), (0, 10.6 + (i * 7 % 4))], 5, 'pot', at=(-16.5 + i * 6.6, 32, W / 2), color=(0.8 + 0.04 * i, 0.15 * i, 1))
out.append(b.object('terraceFar', 38, smooth=False))

# ---- A plain parish spire for the skyline, not modelled on a real one.
b = Builder()
b.box((-16, -150, -16), (16, 8, 16), 'stone'); b.box((-18, 6, -18), (18, 11, 18), 'stone')
for x in (-1, 1):
    for z in (-1, 1): b.lathe([(3, 0), (3, 8), (0, 20)], 4, 'stone', at=(15 * x, 10, 15 * z))
b.lathe([(15, 10), (13, 26), (9, 48), (4.5, 80), (0.6, 112), (0, 113)], 8, 'farslate')
b.tube([(0, 110, 0), (0, 126, 0)], 0.5, 5, 'metal'); b.tube([(0, 120, -4), (0, 120, 4)], 0.5, 5, 'metal')
out.append(b.object('spire', 38, smooth=False))

# ---- Roof aerial.
b = Builder()
b.tube([(0, -6, 0), (0, 34, 0)], 0.32, 7, 'metal')
b.tube([(-9, 30, 0), (11, 31.2, 0)], 0.22, 6, 'metal')
for i in range(9):
    s = 5.4 - 0.36 * i
    b.tube([(-8 + i * 2.2, 30.1 + i * 0.13, -s), (-8 + i * 2.2, 30.1 + i * 0.13, s)], 0.13, 5, 'metal')
out.append(b.object('aerial'))

# ---- Feather: real barbs either side of a curved quill, with a couple of splits.
b = Builder()
quill = lambda t: np.array([t * 3.2, 0.34 * math.sin(t * 2.4), 0.25 * t * t])
b.tube([quill(t) for t in np.linspace(-0.22, 1, 18)], np.linspace(0.026, 0.004, 18), 6, 'quill')
for s in (-1, 1):
    for i in range(170):
        t = i / 170
        if (s > 0 and 78 < i < 82) or (s < 0 and 118 < i < 121): continue
        o = quill(t)
        l = (0.52 if s > 0 else 0.36) * math.sin(math.pi * min(1, 0.10 + t * 0.92)) ** 0.55 * (1 + 0.05 * rng.normal())
        tip = o + np.array([l * 0.95, 0.05 * l + 0.012 * rng.normal(), s * l])
        midp = (o + tip) / 2 + np.array([-0.05 * l, 0.07 * l, 0.04 * s * l])
        d = np.array([0.0105, 0, 0])
        g = 0.9 - 0.45 * t
        b.add([o - d, o + d, midp + d, tip, midp - d], [(0, 1, 2, 4), (4, 2, 3)], 'feather', (g, g, g * 1.02))
out.append(b.object('feather'))

# ---- Ticket stub: a curled card with one torn end.
nx, nz = 15, 9
v, uv = [], []
for i in range(nx):
    for j in range(nz):
        u, w = i / (nx - 1), j / (nz - 1)
        tear = 0.06 * fbm3(np.array([[w * 7, 0.3, 0.7]]), 3, 4)[0] if i == nx - 1 else 0
        v.append(((u + tear) * 1.05, 0.10 * (u - 0.45) ** 2 * 2.2 + 0.05 * (w - 0.5) ** 2, (w - 0.5) * 0.56)); uv.append((u, 1 - w))
m = len(v)
v = v + [(x, y - 0.010, z) for x, y, z in v]
f = [(i * nz + j, i * nz + j + 1, (i + 1) * nz + j + 1, (i + 1) * nz + j) for i in range(nx - 1) for j in range(nz - 1)]
f += [tuple(q + m for q in t[::-1]) for t in f]
ob = mesh_object('ticket', v, f, ('ticket',), uvs=uv + uv); fix_normals(ob); out.append(ob)

export(os.path.join(BUILD, 'props.glb'), out)
