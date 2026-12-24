"""Quick clay picture of a built model. blender --background --python art/blender/preview.py -- file.glb out.png [object names]"""
import sys, bpy, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
s = bpy.context.scene
obs = [o for o in s.objects if o.type == 'MESH']
if a[2:]:
    for o in obs: o.hide_render = o.name not in a[2:]
    obs = [o for o in obs if o.name in a[2:]]
x = 0
if len(a) != 3:
    for o in obs:
        w = max(o.dimensions.x, 0.01)
        if o.name != 'coat': o.location.x += 0.45 + x; x += w + 0.05
pts = [o.matrix_world @ mathutils.Vector(c) for o in obs for c in o.bound_box]
bpy.context.view_layer.update()
pts = [o.matrix_world @ mathutils.Vector(c) for o in obs for c in o.bound_box]
lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
mid = (lo + hi) / 2; size = (hi - lo).length
s.render.engine = 'BLENDER_WORKBENCH'
s.display.shading.light = 'STUDIO'; s.display.shading.color_type = 'VERTEX'; s.display.shading.show_cavity = True; s.display.shading.show_shadows = True
s.render.resolution_x, s.render.resolution_y = 1100, 700
s.render.film_transparent = False
s.world = bpy.data.worlds.new('w'); s.world.color = (0.2, 0.2, 0.2)
for i, (dx, dy, dz) in enumerate([(0.6, -1, 0.45), (-1, -0.25, 0.4)]):
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = size * 0.95; cam.data.clip_end = size * 10
    d = mathutils.Vector((dx, dy, dz)).normalized()
    cam.location = mid + d * size * 3; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    s.camera = cam; s.render.filepath = a[1].replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)
