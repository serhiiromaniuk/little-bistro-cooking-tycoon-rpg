"""Render complete 3× sheets into art/out/ for pack.py. No names means all sheets."""
import json
import random
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent / 'out'
SCALE = 3
# The packer checks this catalogue independently of the run manifest, without importing Blender.
PEOPLE = ('lev', 'mira', 'student', 'grandma', 'office', 'gourmet', 'freelancer', 'regular',
          'critic', 'oksana', 'taras', 'cook', 'waiter', 'assistant', 'helper', 'couple')
SHEETS = {
    'stations': ('fridge', 'cutting-board', 'stove', 'stove2', 'sink', 'counter', 'pass',
                 'table-1', 'entrance', 'cash-desk', 'dish-return'),
    **{name: (name,) for name in PEOPLE},
    'room': ('room',),
    'room-large': ('room-large',),
    'terrace': ('terrace', 'terrace-closed'),
}
# Extra space for the pass rail and deck rails. Keep the original anchors.
PADDING = {'pass': (0, 4, 0, 0),
           'terrace': (4, 0, 4, 0), 'terrace-closed': (4, 0, 4, 0)}


def couple():
    import bpy
    from mathutils import Vector
    from people import CAST, person

    pair = bpy.data.objects.new('couple', None)
    bpy.context.collection.objects.link(pair)
    for spec, x in ((dict(CAST['freelancer'], prop=None, top='#629C89', hair_color='#51403A', skin='light', style='short'), -0.24),
                    (dict(CAST['grandma'], glasses=False, scarf=None, hair_color='#A75E3E', style='bob', top='#CE8996',
                          skirt='#8E5663'), 0.24)):
        pivot = person(**spec)
        pivot.parent = pair
        pivot.location = (x * 0.707, x * 0.707, 0)
        pivot.scale = (0.84,) * 3
    # The pair stands on one foot point. Its landmarks follow the person on the right.
    for point in ('chin', 'crown'):
        pair[point] = pivot.matrix_basis @ Vector(pivot[point])
    return pair


def figure(name):
    if name == 'couple':
        return couple()
    from people import CAST, person

    pivot = person(**CAST[name])
    pivot.scale = (1.05,) * 3
    return pivot


def shoot_mask(name):
    """The same view at half the size, opaque only where the game paints the player's colours."""
    import bpy
    from rooms import TINTED

    for made in bpy.data.materials:
        if not made.node_tree:
            continue
        nodes = made.node_tree.nodes
        shown = nodes.new('ShaderNodeEmission' if made.name.startswith(TINTED) else 'ShaderNodeHoldout')
        output = next(node for node in nodes if node.type == 'OUTPUT_MATERIAL')
        made.node_tree.links.new(shown.outputs[0], output.inputs['Surface'])
    scene = bpy.context.scene
    scene.render.resolution_percentage = 50
    scene.cycles.samples, scene.cycles.use_denoising = 16, False
    scene.render.filepath = str(OUT / f'{name}-mask@3x.png')
    bpy.ops.render.render(write_still=True)


def render(name, model, size, origin, shadow=None):
    import bpy
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Vector

    from corner import matte, pastel, shoot
    from render import PX

    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(3)
    pivot = model()
    matte()
    pastel()
    left, top, right, bottom = PADDING.get(name, (0, 0, 0, 0))
    width, height = size[0] + left + right, size[1] + top + bottom
    ox, oy = origin[0] + left, origin[1] + top
    pixels = (width * SCALE, height * SCALE)
    # The origin of the grid lands on pixel (ox, oy) of the logical frame.
    path = OUT / f'{name}@3x.png'
    path.unlink(missing_ok=True)
    shoot(100, path.name, width / PX, pixels, (0, 0, 0),
          ((width / 2 - ox) / width, (oy - height / 2) / width), samples=32)
    if not path.is_file():
        raise RuntimeError(f'Missing render: {path.name}')
    if name in SHEETS['room'] + SHEETS['room-large']:
        shoot_mask(name)

    # Points are in untrimmed source pixels, relative to the top left.
    if name in PEOPLE:
        foot = (ox * SCALE, oy * SCALE)
    else:
        foot = (pixels[0] // 2, pixels[1] - bottom * SCALE) if shadow else (left * SCALE, top * SCALE)
    if shadow:
        (x, y), radii = shadow
        shadow = ((x + left, y + top), radii)
    frame = dict(size=pixels, foot=foot, shadow=shadow)
    if name in PEOPLE:
        scene = bpy.context.scene
        for point in ('chin', 'crown'):
            world = pivot.matrix_world @ Vector(pivot[point])
            pos = world_to_camera_view(scene, scene.camera, world)
            frame[point] = (round(pos.x * pixels[0], 2), round((1 - pos.y) * pixels[1], 2))
    return frame


def main():
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    unknown = set(wanted) - SHEETS.keys()
    if unknown:
        sys.exit(f'Unknown sheet: {", ".join(sorted(unknown))}')

    from people import CAST
    from rooms import ROOMS
    from stations import STATIONS

    rooms = set(SHEETS['terrace']) | {'room', 'room-large'}
    if (set(PEOPLE) != CAST.keys() | {'couple'} or set(SHEETS['stations']) != STATIONS.keys()
            or rooms != ROOMS.keys()):
        sys.exit('Sheet catalogue does not match the models')
    OUT.mkdir(exist_ok=True)
    manifest = OUT / 'manifest.json'
    manifest.unlink(missing_ok=True)
    run = {}
    for sheet in wanted or SHEETS:
        frames = run[sheet] = {}
        for name in SHEETS[sheet]:
            if name in STATIONS:
                model, size, origin, centre, radii = STATIONS[name]
                frames[name] = render(name, model, size, origin, (centre, radii))
            elif name in PEOPLE:
                frames[name] = render(name, lambda: figure(name), (64, 72), (32, 67), ((32, 67.5), (18, 4)))
            else:
                frames[name] = render(name, *ROOMS[name])
    manifest.write_text(json.dumps(run))


if __name__ == '__main__':
    sys.path.insert(0, str(OUT.parent))
    main()
