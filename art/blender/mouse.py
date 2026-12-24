"""Sculpts the mouse from smooth blended shapes. Run: blender --background --python art/blender/mouse.py"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, json, math
import numpy as np
import openvdb
from kit import *

clear()
rest = json.load(open(os.path.join(ROOT, 'art', 'mouse_rest.json')))
J = {k: np.array(v, float) for k, v in rest.items() if k != 'note'}
side = lambda p, s: p * np.array([1, 1, s])

def ellipsoid(c, r):
    c, r = np.array(c, float), np.array(r, float)
    def d(p):
        q = (p - c) / r
        k0 = np.linalg.norm(q, axis=1)
        k1 = np.linalg.norm(q / r, axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return d

def capsule(a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    def d(p):
        ab = b - a
        t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
        return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)
    return d

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)

def surface(fn, lo, hi, voxel):
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / voxel).astype(int)
    g = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3)
    d = fn(lo + g * voxel).reshape(n)
    grid = openvdb.FloatGrid(float(voxel * 4))
    grid.copyFromArray(np.clip(d, -voxel * 4, voxel * 4).astype(np.float32))
    pts, tris, quads = grid.convertToPolygons(0.0, 0.0)
    return np.asarray(pts) * voxel + lo, [tuple(q) for q in quads] + [tuple(t) for t in tris]

H = J['head']
parts = {
    'pelvis': [ellipsoid((-0.045, 0.085, 0), (0.232, 0.24, 0.268)), ellipsoid((0.005, 0.22, 0), (0.205, 0.24, 0.236))],
    'chest': [ellipsoid((0.03, 0.41, 0), (0.165, 0.2, 0.182)), ellipsoid((0.02, 0.53, 0), (0.115, 0.125, 0.122))],
    'head': [
        ellipsoid(H + (0.055, 0.085, 0), (0.15, 0.122, 0.128)),
        ellipsoid(H + (0.12, 0.045, 0.04), (0.1, 0.082, 0.082)), ellipsoid(H + (0.12, 0.045, -0.04), (0.1, 0.082, 0.082)),
        capsule(H + (0.15, 0.072, 0), H + (0.292, 0.036, 0), 0.077, 0.032),
        ellipsoid(H + (0.262, 0.018, 0.022), (0.045, 0.03, 0.028)), ellipsoid(H + (0.262, 0.018, -0.022), (0.045, 0.03, 0.028)),
        capsule(H + (0.14, 0.0, 0), H + (0.245, 0.002, 0), 0.05, 0.02),
    ],
}
for name, s in (('L', -1), ('R', 1)):
    parts['upperArm' + name] = [capsule(side(J['shoulder'], s), side(J['elbow'], s), 0.066, 0.043)]
    parts['foreArm' + name] = [capsule(side(J['elbow'], s), side(J['wrist'], s), 0.042, 0.021)]
    parts['thigh' + name] = [ellipsoid(side(np.array([0.045, 0.005, 0.135]), s), (0.15, 0.125, 0.085)), capsule(side(J['hip'], s), side(J['knee'], s), 0.085, 0.052)]
    parts['shin' + name] = [capsule(side(J['knee'], s), side(J['ankle'], s), 0.05, 0.024)]
names = list(parts)

def dist(p):
    out = []
    for n in names:
        d = parts[n][0](p)
        for f in parts[n][1:]:
            d = smin(d, f(p), 0.05)
        out.append(d)
    return np.stack(out, 1)

def body(p):
    d = dist(p)
    ix = names.index
    out = smin(d[:, ix('pelvis')], d[:, ix('chest')], 0.1)
    out = smin(out, d[:, ix('head')], 0.06)
    for s in 'LR':
        arm = smin(d[:, ix('upperArm' + s)], d[:, ix('foreArm' + s)], 0.02)
        leg = smin(d[:, ix('thigh' + s)], d[:, ix('shin' + s)], 0.03)
        out = smin(smin(out, arm, 0.035), leg, 0.05)
        # Shallow sockets, so the eyes sit in the head and not on it.
        e = H + side(J['eye'], -1 if s == 'L' else 1)
        out = -smin(-out, np.linalg.norm(p - e - np.array([0.004, 0, 0.012 if s == 'R' else -0.012]), axis=1) - 0.034, 0.02)
    # Loose skin and uneven weight, so it is not a perfect egg.
    return out + 0.007 * fbm3(p * 9, 3, 5) + 0.004 * fbm3(p * 26, 2, 9)

v, f = surface(body, (-0.34, -0.29, -0.31), (0.44, 0.88, 0.31), 0.0175)
d = dist(v)
w = np.exp(-(d - d.min(1, keepdims=True)) / 0.022)
w[w < 0.04] = 0
w /= w.sum(1, keepdims=True)
order = np.argsort(-w, 1)[:, 4:]
np.put_along_axis(w, order, 0, 1)
w /= w.sum(1, keepdims=True)

# Coat: ochre flanks, dark spine, cream belly with a crisp side line, short on face and limbs.
lerp = lambda a, b, t: a + (b - a) * t[:, None]
st = lambda x, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
n = fbm3(v * 14, 3, 2)
is_head = st(w[:, names.index('head')], 0.2, 0.8)
front = v[:, 0] - np.where(v[:, 1] > 0.3, 0.02, -0.02)
low_head = (H[1] + 0.035 - v[:, 1]) + 0.25 * (v[:, 0] - H[0] - 0.12)
belly = st(front / 0.12 + 0.35 * n - np.abs(v[:, 2]) * 2.2, 0.1, 0.62) * (1 - is_head)
arms = sum(w[:, names.index(k)] for k in names if 'Arm' in k)
belly *= 1 - 0.92 * st(arms, 0.25, 0.7) * st(np.abs(v[:, 2]), 0.09, 0.14)
belly = np.maximum(belly, is_head * st(low_head + 0.012 * n, -0.004, 0.03))
spine = np.exp(-(v[:, 2] / 0.085) ** 2) * st(-v[:, 0] + 0.3 * is_head, -0.02, 0.2)
ochre, brown, dark, cream = map(np.array, ([0.56, 0.345, 0.17], [0.37, 0.235, 0.135], [0.20, 0.138, 0.096], [0.80, 0.74, 0.66]))
c = lerp(np.broadcast_to(ochre, v.shape), brown, np.clip(0.45 + 0.6 * n, 0, 1))
c = lerp(c, dark, np.clip(spine * 0.6 + 0.16 * fbm3(v * 40, 2, 4), 0, 0.9))
c = lerp(c, cream, belly)
limbs = sum(w[:, names.index(k)] for k in names if 'foreArm' in k or 'shin' in k)
nose = H + np.array([0.31, 0.04, 0])
bare = np.exp(-np.linalg.norm(v - nose, axis=1) / 0.03)
length = np.clip(1 - 0.60 * is_head - 0.62 * limbs + 0.15 * n, 0.2, 1) * (1 - 0.9 * np.clip(bare * 1.5, 0, 1))
eyes = np.minimum(*[np.linalg.norm(v - H - side(J['eye'], s), axis=1) for s in (-1, 1)])
length *= 0.12 + 0.88 * st(eyes, 0.036, 0.075)
c = lerp(c, dark, 0.8 * (1 - st(eyes, 0.036, 0.058)))
c = lerp(c, np.array([0.70, 0.36, 0.33]), np.clip(bare * 1.6, 0, 1))
coat = mesh_object('coat', v, f, ('fur',), colors=np.concatenate([c, length[:, None]], 1))
fix_normals(coat)

arm = bpy.data.armatures.new('bones')
rig = bpy.data.objects.new('bones', arm)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for i, name in enumerate(names):
    b = arm.edit_bones.new(name)
    b.head, b.tail = (i * 0.01, 0, 0), (i * 0.01, 0, 0.05)
bpy.ops.object.mode_set(mode='OBJECT')
for i, name in enumerate(names):
    g = coat.vertex_groups.new(name=name)
    for j in np.nonzero(w[:, i])[0]:
        g.add([int(j)], float(w[j, i]), 'REPLACE')
coat.parent = rig
coat.modifiers.new('bones', 'ARMATURE').object = rig

# Long bare hind foot: heel at the origin, five splayed toes with knuckles and claws.
def toes(base, tips, r0, r1, extra):
    fs = [capsule(*e) for e in extra]
    for b, t in zip(base, tips):
        b, t = np.array(b, float), np.array(t, float)
        k = (b + t) / 2 + np.array([0, 0.011, 0])
        fs += [capsule(b, k, r0, r0 * 0.92), capsule(k, t, r0 * 0.9, r1)]
        fs.append(ellipsoid(t + np.array([0.002, -0.002, 0]), (r1 * 1.35, r1 * 1.0, r1 * 1.15)))
    def d(p):
        out = fs[0](p)
        for q in fs[1:]:
            out = smin(out, q(p), 0.007)
        return out + 0.0012 * fbm3(p * 90, 2, 3)
    return d
def limb_end(name, fn, lo, hi, voxel, claws):
    v, f = surface(fn, lo, hi, voxel)
    b = Builder()
    pink = np.array([0.78, 0.50, 0.45])
    shade = 0.9 + 0.12 * fbm3(v * 45, 2, 6)
    tip = np.clip((v[:, 0] - 0.1) * 4, 0, 1)
    col = np.clip(pink * shade[:, None] + np.outer(tip, [0.05, -0.03, -0.02]), 0, 1)
    b.add(v, f, 'skin', col)
    for t, d in claws:
        t, d = np.array(t, float), np.array(d, float)
        b.tube([t, t + d * 0.5 + (0, 0.001, 0), t + d + (0, -0.005, 0)], [0.0038, 0.0028, 0.0005], 5, 'claw', (0.72, 0.60, 0.50))
    return b.object(name)
fb = [(0.125, 0.012, z) for z in (-0.030, -0.015, 0.0, 0.015, 0.029)]
ft = [(0.178, 0.004, -0.064), (0.212, 0.004, -0.031), (0.222, 0.004, 0.002), (0.213, 0.004, 0.034), (0.172, 0.004, 0.062)]
foot = limb_end('foot', toes(fb, ft, 0.0125, 0.0075, [((-0.015, 0.02, 0), (0.06, 0.016, 0), 0.022, 0.021), ((0.06, 0.016, -0.006), (0.13, 0.012, -0.012), 0.021, 0.016), ((0.06, 0.016, 0.006), (0.13, 0.012, 0.012), 0.021, 0.016)]),
                (-0.06, -0.03, -0.095), (0.26, 0.07, 0.095), 0.0042, [(t, (0.017, 0, 0)) for t in ft])
hb = [(0.042, 0.0, z) for z in (-0.018, -0.006, 0.006, 0.018)]
ht = [(0.088, -0.012, -0.036), (0.104, -0.014, -0.012), (0.103, -0.014, 0.014), (0.084, -0.012, 0.037)]
hand = limb_end('hand', toes(hb, ht, 0.0092, 0.0058, [((-0.012, 0, 0), (0.035, 0, 0), 0.016, 0.022)]),
                (-0.045, -0.045, -0.06), (0.135, 0.04, 0.06), 0.0036, [(t, (0.011, -0.003, 0)) for t in ht])

# Thin cupped ear. The base is at the origin, opening forward.
rows, cols = 22, 27
def ear_side(off):
    out = []
    for i in range(rows):
        t = i / (rows - 1)
        half = 0.034 * (1 - t) ** 3 + 0.112 * math.sqrt(max(0.0, 1 - ((t - 0.53) / 0.531) ** 2))
        for j in range(cols):
            u = j / (cols - 1) * 2 - 1
            cup = 0.050 * (1 - u * u) * math.sin(math.pi * min(1, 0.25 + 0.7 * t))
            wave = 0.004 * math.sin(u * 7 + t * 5)
            rim = 0.010 * abs(u) ** 8
            out.append((-cup + 0.02 * t + rim + wave - off * (1 - 0.65 * max(abs(u), t) ** 4), 0.222 * t - 0.018 * u * u * t, u * half))
    return np.array(out)
inner, outer = ear_side(0), ear_side(0.008)
q = [(i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j) for i in range(rows - 1) for j in range(cols - 1)]
k = rows * cols
edge = [i * cols for i in range(rows)] + [(rows - 1) * cols + j for j in range(1, cols)] + [i * cols + cols - 1 for i in range(rows - 2, -1, -1)]
faces = [t[::-1] for t in q] + [tuple(a + k for a in t) for t in q] + [(edge[i], edge[i + 1], edge[i + 1] + k, edge[i] + k) for i in range(len(edge) - 1)]
ev = np.concatenate([inner, outer])
vein = np.clip(fbm3(ev * np.array([1, 16, 34]), 3, 8), 0, 1)
ec = np.array([0.50, 0.33, 0.28]) * (0.95 - 0.30 * vein)[:, None]
ec[k:] = ec[k:] * 0.45 + np.array([0.09, 0.062, 0.042])
root = np.clip(1 - ev[:, 1] / 0.09, 0, 1)[:, None]
ec = ec * (1 - 0.55 * root)
ear = mesh_object('ear', ev, faces, ('ear',), colors=ec)
fix_normals(ear)

export(os.path.join(BUILD, 'mouse.glb'), [rig, coat, foot, hand, ear])
