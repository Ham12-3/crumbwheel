"""Shared helpers. Everything is written in game axes: x forward, y up, z right."""
import bpy, math, os
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BUILD = os.path.join(ROOT, 'art', 'build')

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)

def to_blender(v):
    v = np.asarray(v, dtype=float)
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)

def fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)

def noise3(p, seed=0):
    """Smooth value noise in -1..1 at any points (n, 3)."""
    p = np.asarray(p, dtype=float)
    i = np.floor(p).astype(np.int64)
    f = fade(p - i)
    def h(a):
        n = (a[:, 0] * 374761393 + a[:, 1] * 668265263 + a[:, 2] * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 32767.5 - 1
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        w = np.prod(np.where(o, f, 1 - f), axis=1)
        out = out + w * h(i + o)
    return out

def fbm3(p, octaves=4, seed=0):
    p = np.asarray(p, dtype=float)
    out, amp, total = 0, 1, 0
    for o in range(octaves):
        out = out + amp * noise3(p * 2 ** o + o * 17.3, seed + o)
        total += amp
        amp *= 0.5
    return out / total

def mesh_object(name, verts, faces, mats=('plain',), face_mat=None, colors=None, uv_scale=None, uvs=None, smooth=True, face_uvs=None):
    """uv_scale: box projection, so one texture repeat covers uv_scale metres."""
    me = bpy.data.meshes.new(name)
    verts = np.asarray(verts, dtype=float)
    me.from_pydata(to_blender(verts).tolist(), [], [list(map(int, f)) for f in faces])
    for m in mats:
        me.materials.append(material(m))
    if face_mat is not None:
        me.polygons.foreach_set('material_index', np.asarray(face_mat, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), bool(smooth)))
    me.validate()
    if colors is not None:
        c = np.ones((len(verts), 4))
        colors = np.asarray(colors, dtype=float)
        c[:, :colors.shape[1]] = colors
        a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', c.astype(np.float32).ravel())
    loops = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get('vertex_index', loops)
    if uvs is not None:
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', np.asarray(uvs, dtype=np.float32)[loops].ravel())
    elif uv_scale:
        layer = me.uv_layers.new(name='UVMap')
        uv = np.zeros((len(loops), 2), dtype=np.float32)
        # validate() may drop or turn faces, so they are found again by their corners.
        marked = {tuple(sorted(f)): dict(zip(f, u)) for f, u in zip(faces, face_uvs) if u} if face_uvs else None
        for p in me.polygons:
            idx = list(p.loop_indices)
            q = verts[loops[idx]]
            n = np.abs([p.normal.x, p.normal.z, p.normal.y])
            axis = int(np.argmax(n))
            # Upright faces keep v pointing up, so courses and drips run the right way.
            u, v = {0: (q[:, 2], q[:, 1]), 1: (q[:, 0], q[:, 2]), 2: (q[:, 0], q[:, 1])}[axis]
            uv[idx, 0], uv[idx, 1] = u / uv_scale, v / uv_scale
            own = marked.get(tuple(sorted(p.vertices))) if marked else None
            if own:
                uv[idx] = [own[i] for i in p.vertices]
        layer.data.foreach_set('uv', uv.ravel())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob

class Builder:
    """Collects shapes into one mesh."""
    def __init__(self):
        self.v, self.f, self.m, self.c, self.mats, self.u = [], [], [], [], [], []
        self.n = 0
    def add(self, verts, faces, mat='plain', color=(1, 1, 1), face_uvs=None):
        if mat not in self.mats:
            self.mats.append(mat)
        verts = np.asarray(verts, dtype=float)
        color = np.asarray(color, dtype=float)
        self.v.append(verts)
        self.c.append(np.broadcast_to(color, (len(verts), 3)) if color.ndim == 1 else color)
        for f in faces:
            self.f.append([i + self.n for i in f])
            self.m.append(self.mats.index(mat))
        self.u += face_uvs or [None] * len(faces)
        self.n += len(verts)
    def box(self, lo, hi, mat='plain', color=(1, 1, 1), bevel=0, turn=None, jitter=0, rng=None):
        lo, hi = np.array(lo, float), np.array(hi, float)
        c, h = (lo + hi) / 2, (hi - lo) / 2
        if bevel <= 0:
            s = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
            v = s * h
            f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        else:
            v, f = bevel_box(h, bevel)
        if jitter and rng is not None:
            v = v + rng.normal(0, jitter, v.shape)
        if turn is not None:
            v = v @ np.asarray(turn).T
        self.add(v + c, f, mat, color)
    def lathe(self, profile, seg=24, mat='plain', color=(1, 1, 1), at=(0, 0, 0), wobble=0, seed=0, closed=False, wrap=0):
        """profile: list of (radius, height). wrap: whole texture repeats round the shape, so nothing shows where they meet."""
        p = np.asarray(profile, float)
        a = np.arange(seg) / seg * 2 * math.pi
        v = np.array([[r * math.cos(t), y, r * math.sin(t)] for r, y in p for t in a])
        if wobble:
            v[:, [0, 2]] *= 1 + wobble * noise3(v * 0.5 / max(1e-6, p[:, 0].max()) * 3, seed)[:, None]
        f, st = [], []
        rows = len(p)
        tall = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]) * (wrap / (2 * math.pi * p[0, 0]) if wrap else 0)
        for i in range(rows if closed else rows - 1):
            for j in range(seg):
                k = (j + 1) % seg
                n = (i + 1) % rows
                f.append((i * seg + j, n * seg + j, n * seg + k, i * seg + k))
                a0, a1 = j / seg * wrap, (j + 1) / seg * wrap
                st.append([(a0, tall[i]), (a0, tall[n]), (a1, tall[n]), (a1, tall[i])])
        self.add(v + np.array(at), f, mat, color, st if wrap else None)
    def tube(self, points, radius, seg=8, mat='plain', color=(1, 1, 1)):
        pts = np.asarray(points, float)
        rad = np.broadcast_to(np.asarray(radius, float), (len(pts),))
        d = np.gradient(pts, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
        ref = np.array([0, 1, 0]) if abs(d[0][1]) < 0.9 else np.array([1, 0, 0])
        v = []
        for p, t, r in zip(pts, d, rad):
            x = np.cross(t, ref); x /= np.linalg.norm(x) + 1e-9
            y = np.cross(x, t)
            ref = y
            for j in range(seg):
                a = j / seg * 2 * math.pi
                v.append(p + r * (math.cos(a) * x + math.sin(a) * y))
        f = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(pts) - 1) for j in range(seg)]
        f.append(tuple(range(seg - 1, -1, -1)))
        f.append(tuple((len(pts) - 1) * seg + j for j in range(seg)))
        self.add(v, f, mat, color)
    def object(self, name, uv_scale=None, smooth=True):
        ob = mesh_object(name, np.concatenate(self.v), self.f, self.mats, self.m, np.concatenate(self.c), uv_scale, smooth=smooth, face_uvs=self.u)
        fix_normals(ob)
        return ob

def bevel_box(h, b):
    """A box with chamfered edges, as a plain vertex and face list."""
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    for v in bm.verts:
        v.co = [v.co[i] * h[i] for i in range(3)]
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=1, affect='EDGES')
    bm.verts.index_update()
    out = np.array([v.co[:] for v in bm.verts]), [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return out

def fix_normals(ob):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()

def sharp(ob, degrees=35):
    ob.data.set_sharp_from_angle(angle=math.radians(degrees))

def export(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True,
                              export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_attributes=True)
    print('SAVED', path, sum(len(o.data.polygons) for o in objects if o.type == 'MESH'), 'faces')
