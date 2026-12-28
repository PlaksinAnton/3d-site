"""Called by bake.mjs. Unfolds every shape onto one shared square and bakes shade, worn edges and dirt.

    python3 bake.py <folder> <size> <name of the fixed group>       needs: pip install bpy
"""
import json
import sys

import bpy
import numpy as np

folder, size, fixed = sys.argv[1], int(sys.argv[2]), sys.argv[3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=folder + 'scene.glb', merge_vertices=False)

copies = [o for o in bpy.data.objects if o.type == 'MESH']
group = {o: o.parent.name.split(':')[1] for o in copies}
first = {}
for o in sorted(copies, key=lambda o: o.name):
    name, _, number = o.name.rpartition('|')
    if number == '0':
        first[name] = o


def density(name):
    """How sharp the picture is on a part: less for what lies deep inside or shows no wear."""
    if name.startswith(('Chassis', 'Lamp_Board', 'Wiring', 'Keyboard_Plate_Enigma_Parts', 'Letter_Film', 'Plugboard_Enigma_Parts')):
        return 0.45
    if 'Wood' in name or name.startswith('Cable'):
        return 0.55
    if name.startswith(('Key', 'Window', 'Jack', 'screw', 'Bulb')):
        return 1.8
    return 1.15 if name.startswith('Rotor') else 1.0


def select(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


shapes = list(first.values())
for o in shapes:
    while o.data.uv_layers:
        o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='wear')
# The unfolding needs neighbouring faces to share points, so it runs on welded twins with the same faces.
for o in shapes:
    mesh = o.data
    count, corners = len(mesh.vertices), len(mesh.loops)
    where = np.empty(count * 3)
    mesh.vertices.foreach_get('co', where)
    _, keep, same = np.unique(np.round(where.reshape(-1, 3), 3), axis=0, return_index=True, return_inverse=True)
    index = np.empty(corners, int)
    mesh.loops.foreach_get('vertex_index', index)
    faces = same.reshape(-1)[index].reshape(-1, 3)
    welded = bpy.data.meshes.new('twin')
    welded.vertices.add(len(keep)); welded.vertices.foreach_set('co', where.reshape(-1, 3)[keep].ravel())
    welded.loops.add(corners); welded.loops.foreach_set('vertex_index', faces.ravel())
    welded.polygons.add(len(faces)); welded.polygons.foreach_set('loop_start', np.arange(len(faces)) * 3)
    welded.update(calc_edges=True)
    welded.uv_layers.new(name='wear')
    o['twin'] = bpy.data.objects.new('twin:' + o.name, welded)
    bpy.context.scene.collection.objects.link(o['twin'])

twins = [o['twin'] for o in shapes]
select(twins)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=0, correct_aspect=False, scale_to_bounds=False)
bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
for o in shapes:
    layer, k = o['twin'].data.uv_layers['wear'].uv, density(o.name.rpartition('|')[0])
    uv = np.empty(len(layer) * 2, np.float32)
    layer.foreach_get('vector', uv)
    layer.foreach_set('vector', uv * k)
select(twins)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=1.6 / size, shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT')

table, places, at = {}, [], 0
for name, o in first.items():
    twin = o['twin']
    uv = np.empty(len(o.data.loops) * 2, np.float32)
    twin.data.uv_layers['wear'].uv.foreach_get('vector', uv)
    o.data.uv_layers['wear'].uv.foreach_set('vector', uv)
    table[name] = [at, len(uv) // 2]
    at += len(uv) // 2
    places.append(uv)
    del o['twin']
    bpy.data.objects.remove(twin)
flat = np.concatenate(places)
area = flat.reshape(-1, 3, 2)
a, b = area[:, 1] - area[:, 0], area[:, 2] - area[:, 0]
print('used part of the square:', np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2, file=sys.stderr)
flat = flat.reshape(-1, 2).copy()
flat[:, 1] = 1 - flat[:, 1]  # glTF counts from the top
flat.astype('<f4').tofile(folder + 'places.bin')
json.dump(table, open(folder + 'places.json', 'w'))

# ---- Baking ----
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 16
scene.cycles.use_denoising = False
scene.render.bake.margin = 6
scene.render.bake.use_clear = False
image = bpy.data.images.new('wear', size, size, float_buffer=False)
image.colorspace_settings.name = 'Non-Color'
image.pixels.foreach_set(np.tile(np.array([1, 0, 0, 1], np.float32), size * size))

material = bpy.data.materials.new('wear')
material.use_nodes = True
nodes, links = material.node_tree.nodes, material.node_tree.links
nodes.clear()
join = nodes.new('ShaderNodeCombineColor')


def shade(distance, inside=False):
    node = nodes.new('ShaderNodeAmbientOcclusion')
    node.samples, node.inside, node.only_local = 5, inside, inside
    node.inputs['Distance'].default_value = distance  # mm
    return node.outputs['AO']


def inverted(output):
    node = nodes.new('ShaderNodeMath')
    node.operation = 'SUBTRACT'
    node.inputs[0].default_value = 1
    links.new(output, node.inputs[1])
    return node.outputs[0]


links.new(shade(22), join.inputs[0])
links.new(inverted(shade(1.1, inside=True)), join.inputs[1])
links.new(inverted(shade(3.0)), join.inputs[2])
glow, end, target = nodes.new('ShaderNodeEmission'), nodes.new('ShaderNodeOutputMaterial'), nodes.new('ShaderNodeTexImage')
links.new(join.outputs[0], glow.inputs[0])
links.new(glow.outputs[0], end.inputs[0])
target.image = image
nodes.active = target
for o in copies:
    o.data.materials.clear()
    o.data.materials.append(material)

rotors = {'Rotor_Left', 'Rotor_Middle', 'Rotor_Right'}
for name in sorted(set(group.values())):
    baked = [o for o in shapes if group[o] == name]
    if not baked:
        continue
    seen = {name} | ({fixed} | rotors if name == fixed or name in rotors else set())
    for o in copies:
        o.hide_render = group[o] not in seen
    # One object bakes much faster than hundreds, so the first copies are joined for this.
    select(baked)
    bpy.ops.object.duplicate()
    twins = bpy.context.selected_objects[:]
    bpy.context.view_layer.objects.active = twins[0]
    bpy.ops.object.join()
    for o in baked:
        o.hide_render = True
    joined = bpy.context.view_layer.objects.active
    joined.hide_render = False
    joined.data.materials.clear()
    joined.data.materials.append(material)
    bpy.ops.object.bake(type='EMIT')
    bpy.data.objects.remove(joined)
image.filepath_raw = folder + 'mask.png'
image.file_format = 'PNG'
image.save()
