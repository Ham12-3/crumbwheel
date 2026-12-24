"""Bakes every texture from maths. Run: blender --background --python art/blender/textures.py"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math
import numpy as np
from kit import BUILD

N = 1024
rng = np.random.default_rng(4)
fx = np.fft.fftfreq(N)[None, :] * N
fy = np.fft.fftfreq(N)[:, None] * N

def noise(lo, hi, slope=1.0, stretch=(1, 1), seed=None):
    """Tileable noise holding only detail between lo and hi cycles per tile."""
    r = np.random.default_rng(seed) if seed is not None else rng
    k = np.sqrt((fx * stretch[0]) ** 2 + (fy * stretch[1]) ** 2)
    amp = np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1) ** slope, 0)
    out = np.fft.ifft2(np.fft.fft2(r.normal(size=(N, N))) * amp).real
    return out / out.std()

def blur(a, cycles):
    k = np.sqrt(fx ** 2 + fy ** 2)
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-(k / cycles) ** 2)).real

def cells(count, seed):
    """Tileable distance to the nearest and second nearest of `count` random points, and which one."""
    r = np.random.default_rng(seed)
    g = int(math.sqrt(count))
    pts = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1) + r.random((g, g, 2))) / g
    val = r.random((g, g))
    y, x = np.mgrid[0:N, 0:N] / N
    cy, cx = (y * g).astype(int), (x * g).astype(int)
    f1, f2, who = np.full((N, N), 9.0), np.full((N, N), 9.0), np.zeros((N, N))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            iy, ix = (cy + dy) % g, (cx + dx) % g
            p = pts[iy, ix]
            ex = np.abs(x - p[..., 0]); ex = np.minimum(ex, 1 - ex)
            ey = np.abs(y - p[..., 1]); ey = np.minimum(ey, 1 - ey)
            d = np.hypot(ex, ey) * g
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            who = np.where(near, val[iy, ix], who)
            f1 = np.where(near, d, f1)
    return f1, f2, who

step = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))
unit = lambda a, spread=2.5: np.clip(a / spread * 0.5 + 0.5, 0, 1)

def save(name, rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=False, is_data=True)
    img.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(BUILD, name + '.png')
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)

def normal(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5

def pack(name, height, strength, var):
    """_n: normal. _m: height, crevice shade, slow variation."""
    save(name + '_n', normal(height, strength))
    cavity = np.clip(0.5 + (height - blur(height, 18)) / (4 * height.std()), 0, 1)
    save(name + '_m', np.stack([np.clip((height - np.percentile(height, 1)) / np.ptp(np.percentile(height, [1, 99])), 0, 1), cavity, var], -1))

# Baked batter: soft lumps, fine grain and scattered open bubbles.
f1, _, who = cells(1600, 1)
bubbles = np.where(who > 0.72, step(f1, 0.1, 0.34 + 0.2 * who), 1)
crust = 0.30 * noise(3, 20, 1.2) + 0.20 * noise(30, 120, 0.9) + 0.10 * noise(120, 400, 0.4) + 0.95 * blur(bubbles, 260)
pack('crust', crust, 5.0, unit(noise(1, 9, 1.3)))

# Cocoa biscuit: packed grains with gaps between them.
g1, g2, gw = cells(9000, 2)
h1, h2, hw = cells(1700, 3)
crumb = 0.55 * step(g2 - g1, 0, 0.5) + 0.5 * gw + 0.55 * step(h2 - h1, 0, 0.35) + 0.5 * hw + 0.22 * noise(4, 40, 1)
pack('crumb', blur(crumb, 330), 4.0, unit(noise(1, 14, 1.0)))

# Fired clay, cement and stone: pits, scratches and soot.
s1, _, sw = cells(2600, 5)
stone = 0.30 * noise(2, 30, 1.1) + 0.24 * noise(60, 380, 0.5) + 0.9 * np.where(sw > 0.8, step(s1, 0.05, 0.42), 1)
pack('stone', blur(stone, 360), 3.6, unit(noise(1, 7, 1.4)))

# Slate: split layers with stepped edges, fine riven lines.
base = noise(1, 10, 1.3, (1, 0.45)) + 0.25 * noise(10, 60, 1)
levels = base * 2.2
terrace = np.floor(levels) + step(levels - np.floor(levels), 0.0, 0.16)
slate = 0.42 * terrace + 0.12 * noise(20, 200, 0.6, (1, 0.12)) + 0.08 * noise(120, 420, 0.3)
pack('slate', slate, 3.2, unit(noise(1, 6, 1.2)))

# Wood grain running along u.
x = np.mgrid[0:N, 0:N][0] / N
rings = 0.5 + 0.5 * np.sin(2 * math.pi * (x * 14 + 0.16 * noise(1, 5, 1.4, (4, 1))))
wood = 0.5 * rings ** 2 + 0.34 * noise(10, 420, 0.5, (14, 1)) + 0.08 * noise(100, 400, 0.3)
pack('wood', wood, 2.2, unit(rings * 2 - 1, 1.4))

# Brick wall for far houses: 8 bricks by 24 courses, each brick its own shade.
v, u = np.mgrid[0:N, 0:N] / N
row = np.floor(v * 24)
col = u * 8 + 0.5 * (row % 2)
bu, bv = col % 1, (v * 24) % 1
wobble = 0.012 * noise(6, 60, 0.8)
edge = np.minimum(np.minimum(bu, 1 - bu) * 2.9, np.minimum(bv, 1 - bv)) + wobble
face = step(edge, 0.05, 0.15)
tone = np.random.default_rng(8).random((24, 8))[row.astype(int) % 24, np.floor(col).astype(int) % 8]
wall = face * (1 + 0.12 * tone) + 0.05 * noise(30, 300, 0.5)
save('wall_n', normal(blur(wall, 300), 6))
save('wall_m', np.stack([face, tone, unit(noise(1, 7, 1.3))], -1))

# Fog: two soft layers and a billowy one.
billow = 1 - np.abs(noise(2, 40, 1.5)) / 2.2
save('fog', np.stack([unit(noise(1, 60, 1.7)), unit(noise(2, 90, 1.6)), np.clip(billow, 0, 1)], -1))

# The biscuit's face: our own pattern of chimney pots around a rising sun.
y, x = np.mgrid[0:N, 0:N]
px, py = (x + 0.5) / N * 2 - 1, (y + 0.5) / N * 2 - 1
r, a = np.hypot(px, py), np.arctan2(py, px)
soft = 0.010
up = lambda d: step(-d, -soft, soft)  # 1 inside a shape whose signed distance is d
ring = lambda at, half: up(np.abs(r - at) - half)
raised = np.zeros((N, N))
def around(count, turn, shape):
    global raised
    w = 2 * math.pi / count
    t = (a + turn + w / 2) % w - w / 2
    raised = np.maximum(raised, up(shape(r * np.sin(t), r * np.cos(t))))
box = lambda px, py, hx, hy: np.maximum(np.abs(px) - hx, np.abs(py) - hy)
def pot(sx, sy):
    body = np.maximum(np.abs(sx) - (0.050 - 0.10 * (sy - 0.62)), np.abs(sy - 0.62) - 0.085)
    lip = box(sx, sy - 0.712, 0.060, 0.017)
    foot = box(sx, sy - 0.528, 0.068, 0.017)
    return np.minimum(np.minimum(body, lip), foot)
around(9, 0, pot)
around(9, math.pi / 9, lambda sx, sy: np.hypot(sx, sy - 0.665) - 0.030)
around(9, math.pi / 9, lambda sx, sy: np.hypot(sx, sy - 0.570) - 0.018)
around(18, 0, lambda sx, sy: np.maximum(np.abs(sx) - 0.030 * (0.42 - sy) / 0.17, np.abs(sy - 0.325) - 0.075))
raised = np.maximum(raised, np.maximum(up(r - 0.185), np.maximum(ring(0.460, 0.013), ring(0.800, 0.014))))
raised = raised * (1 - up(np.abs(r - 0.125) - 0.012))
grain = blur(crumb, 330)
grain = (grain - grain.mean()) / grain.std()
worn = np.clip(raised - 0.10 * np.clip(noise(8, 60, 0.8) - 0.9, 0, 3) * raised, 0, 1)
face_h = blur(worn, 260) * 1.0 + 0.045 * grain
save('biscuit_n', normal(face_h, 7.5))
low = blur(worn, 34)
save('biscuit_m', np.stack([worn, np.clip(0.55 + (blur(worn, 200) - low) * 0.9 + 0.05 * grain, 0, 1), unit(noise(1, 14, 1.0))], -1))
print('TEXTURES DONE')
