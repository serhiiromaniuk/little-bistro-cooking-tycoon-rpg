"""The title picture and the app icons: the family pot with the heart under the bistro's striped awning.

`/snap/blender/current/blender -b -P art/title.py [-- title icon icon-maskable]` renders into art/out/, then
`python3 art/pack.py --title` writes src/ui/art/title.webp and every icon in public/. With `draft` among the names
the pictures are small and rough, as art/out/draft-<name>.png. The sets use the game's floor and wood, so art/textures/
must be there. They are built facing -Y and turned to the camera as a whole."""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from bpy_extras.object_utils import world_to_camera_view

from corner import matte, paint, pastel, shoot, surface, top, turned_leg
from people import CAST, lathe, mesh, person, pose_at, tube
from render import OUT, ball, box, cylinder, ring

CREAM, RED, GOLD = '#FFF6E2', '#C23A2B', '#EDB03C'
LEAVES = ('#3F6A2C', '#5E8C38', '#7FA746')
SAFE = 0.4  # radius of the circle no launcher cuts from a maskable icon, as a share of its side

WOOD = lambda: surface('title wood', '#8E3F2A', '#B45C3E', 5, 0.8, (1, 9, 9), bump=0.15)
TIMBER = lambda: surface('title timber', '#4F6E3A', '#6D8E50', 6, 0.8, (7, 7, 1), bump=0.12)
WALL = lambda: surface('title wall', '#EBD59A', '#F6E6B8', 3, 0.9, bump=0.08)
STONE = lambda: surface('title stone', '#C9C3B5', '#DDD8CC', 5, 0.9, bump=0.1)


def timber(at, size, made, bevel=0.02):
    return paint(box(at, size, '#808080', bevel=bevel), made)


# --- the motif

def heart(x, y, z, size, radius, color):
    """A heart that lies on the front of a round wall of this radius around (x, y)."""
    outline = []
    for i in range(64):
        a = i / 64 * math.tau
        outline.append((math.sin(a) ** 3, (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 16 + 0.1))
    rings = ((0.02, 0.014), (0.3, 0.014), (0.6, 0.014), (0.88, 0.014), (0.96, 0.01), (1, 0))  # share of the size, height
    verts = []
    for share, lift in rings:
        for u, v in outline:
            u, v = u * size * share, v * size * share
            verts.append((x + u, y - math.sqrt((radius + lift) ** 2 - u * u), z + v))
    faces = [tuple(range(63, -1, -1))]
    for r in range(len(rings) - 1):
        faces += [(r * 64 + i, r * 64 + (i + 1) % 64, (r + 1) * 64 + (i + 1) % 64, (r + 1) * 64 + i) for i in range(64)]
    return mesh('heart', verts, faces, color)


def family_pot(x, y, z, r=0.34):
    """Cream enamel, a golden lid and the heart of the family book."""
    before = set(bpy.data.objects)
    high = r * 1.28
    lathe([(z, 0.001, 0.001), (z, r * 0.8, r * 0.8), (z + r * 0.05, r * 0.92, r * 0.92), (z + r * 0.16, r, r), (z + high, r, r)],
          CREAM, steps=64, centre=(x, y))
    ring((x, y, z + high), r * 1.005, r * 0.055, RED, metallic=0)
    lathe([(z + high + r * k, r * w, r * w) for k, w in ((0.02, 1.0), (0.1, 0.97), (0.22, 0.8), (0.31, 0.5), (0.35, 0.2), (0.355, 0.001))],
          GOLD, steps=64, centre=(x, y))
    cylinder((x, y, z + high + r * 0.4), r * 0.09, r * 0.14, '#8E4A2C')
    ball((x, y, z + high + r * 0.52), r * 0.16, '#8E4A2C', scale=(1, 1, 0.75))
    for side in (-1, 1):
        tube([(x + side * r * a, y, z + r * b) for a, b in ((0.97, 1.02), (1.3, 1.04), (1.36, 0.82), (1.24, 0.7), (0.97, 0.72))],
             [r * 0.085] * 5, RED)
    heart(x, y, z + r * 0.62, r * 0.46, r, RED)
    return set(bpy.data.objects) - before


def vapour(length):
    """Thin steam: a soft white that is gone by the end of a wisp this long."""
    name = f'vapour {length:.3f}'
    found = bpy.data.materials.get(name)
    if found:
        return found
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    nodes, link = made.node_tree.nodes, made.node_tree.links.new
    shader = nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (1, 0.98, 0.95, 1)
    shader.inputs['Emission Color'].default_value = (1, 0.97, 0.92, 1)
    shader.inputs['Emission Strength'].default_value = 0.25
    rest, along, share, fade = (nodes.new(t) for t in (
        'ShaderNodeAttribute', 'ShaderNodeSeparateXYZ', 'ShaderNodeMapRange', 'ShaderNodeValToRGB'))
    rest.attribute_name = 'rest'
    link(rest.outputs['Vector'], along.inputs['Vector'])
    link(along.outputs['Z'], share.inputs['Value'])
    share.inputs['From Max'].default_value = length
    link(share.outputs['Result'], fade.inputs['Fac'])
    stops = fade.color_ramp.elements
    stops.new(0.3)
    for stop, (at, alpha) in zip(stops, ((0, 0.1), (0.3, 0.5), (1, 0))):
        stop.position, stop.color = at, (alpha, alpha, alpha, 1)
    link(fade.outputs['Color'], shader.inputs['Alpha'])
    return made


def steam(x, y, z, size, places=(-0.32, 0.32)):
    before = set(bpy.data.objects)
    for i, dx in enumerate(places):
        way = -1 if i % 2 else 1
        tube([(x + size * (dx + way * a), y, z + size * b) for a, b in ((0, 0), (0.13, 0.24), (-0.1, 0.52), (0.09, 0.9))],
             [size * t for t in (0.025, 0.085, 0.06, 0.006)], vapour(size))
    return set(bpy.data.objects) - before


def awning(back, z, width, reach, fall, stripes, drop):
    """Red and cream canvas from a wall down to a scalloped edge."""
    step = width / stripes
    front, low = back - reach, z - fall
    for i in range(stripes):
        x0, x1 = -width / 2 + i * step, -width / 2 + (i + 1) * step
        color = CREAM if i % 2 else RED
        verts = [(x0, back, z), (x1, back, z), (x1, front, low), (x0, front, low)]
        mid, count = (x0 + x1) / 2, 14
        scallop = [(mid + math.cos(a) * step / 2, front - 0.004, low - drop * 0.45 - math.sin(a) * drop * 0.55)
                   for a in (math.pi * k / count for k in range(count + 1))]
        verts += scallop
        canvas = mesh('canvas', verts, [(0, 3, 2, 1), (3, *range(4 + count, 3, -1), 2)], color, thickness=0.018)
        for polygon in canvas.data.polygons:
            polygon.use_smooth = False


# --- the sets

def bush(x, y, z, spread, count, flowers):
    for _ in range(count):
        a, up = random.uniform(0, math.tau), random.uniform(0, 1)
        out = spread * math.sqrt(1 - up * up * 0.8) * random.uniform(0.55, 1)
        ball((x + math.sin(a) * out, y + math.cos(a) * out, z + up * spread * 1.15), spread * 0.26, random.choice(LEAVES),
             scale=(1, 0.7, 0.5), rotation=(random.random() - 0.5, random.random() - 0.5, a))
    for i in range(7):
        a = i / 7 * math.tau + 0.4
        ball((x + math.sin(a) * spread * 0.75, y - abs(math.cos(a)) * spread * 0.7, z + spread * (0.55 + 0.5 * math.cos(a * 2 + 1))),
             spread * 0.17, flowers)


def tub(x, y, flowers):
    lathe([(0.0, 0.13, 0.13), (0.02, 0.15, 0.15), (0.28, 0.2, 0.2), (0.3, 0.2, 0.2)], '#C9774A', centre=(x, y))
    ring((x, y, 0.29), 0.2, 0.027, '#B8683E', roughness=0.8, metallic=0)
    ball((x, y, 0.27), 0.19, '#4A3A2C', scale=(1, 1, 0.3))
    bush(x, y, 0.33, 0.27, 100, flowers)


def tiles(x0, x1, y0, y1, width=0.7, depth=0.65):
    """The pale stone floor of the game, laid tile by tile with grout between, its top at z = 0."""
    timber(((x0 + x1) / 2, (y0 + y1) / 2, -0.07), (x1 - x0, y1 - y0, 0.13), STONE(), 0.01)
    # Mottled, not the room's marble: at this size its veins read as scratches across the tiles.
    shades = [surface(f'set tile{i}', dark, light, 2.2, 0.85, bump=0.05)
              for i, (dark, light) in enumerate((('#CDD0C2', '#DCDFD2'), ('#C0C5B6', '#D0D4C6')))]
    for i in range(round((x1 - x0) / width)):
        for j in range(round((y1 - y0) / depth)):
            timber((x0 + width * (i + 0.5), y0 + depth * (j + 0.5), -0.015), (width - 0.018, depth - 0.018, 0.04),
                   shades[(i + j) % 2], 0.008)


def front():
    """The bistro's front: a wide window under the awning, on its own piece of pavement."""
    tiles(-1.75, 1.75, -0.85, 1.1)
    wall = 0.98
    timber((0, wall + 0.09, 1.05), (3.0, 0.18, 2.1), WALL())
    timber((0, wall - 0.02, 0.17), (3.04, 0.1, 0.34), TIMBER())
    timber((0, wall + 0.07, 2.14), (3.16, 0.34, 0.12), WOOD(), 0.03)
    for x in (-1.46, 1.46):
        timber((x, wall - 0.01, 1.05), (0.13, 0.1, 2.06), TIMBER())
    # The dark glass is the ground the pale pot and its steam stand out from.
    box((0, wall - 0.005, 1.12), (2.0, 0.03, 1.3), '#3C5F66', bevel=0.005)
    for x in (-1.02, -0.34, 0.34, 1.02):
        timber((x, wall - 0.04, 1.12), (0.075, 0.08, 1.36), TIMBER())
    timber((0, wall - 0.035, 1.36), (2.0, 0.06, 0.05), TIMBER(), 0.01)
    timber((0, wall - 0.09, 0.45), (2.24, 0.24, 0.07), WOOD())
    awning(wall, 2.05, 2.9, 0.62, 0.3, 11, 0.2)
    for x in (-1.22, 1.22):
        glow(x, wall - 0.1, 1.2)


def table(offset=0):
    top(offset - 0.53, offset + 0.53, -0.68, 0.04, 0.55)
    timber((offset, -0.32, 0.45), (0.94, 0.6, 0.09), TIMBER())
    for x in (-0.42, 0.42):
        for y in (-0.6, -0.04):
            turned_leg(offset + x, y, 0.48)
    timber((offset, -0.32, 0.14), (0.9, 0.56, 0.04), TIMBER())
    for x in (-0.24, 0.02, 0.27):  # loaves on the shelf
        ball((offset + x, -0.38, 0.215), 0.12, '#CF8A3E', scale=(1, 0.8, 0.65))
        for i in (-1, 0, 1):
            box((offset + x + i * 0.05, -0.46, 0.262), (0.014, 0.07, 0.012), '#F1CE8C', bevel=0.004, turn=0.4)


def glow(x, y, z):
    """A round lamp on the wall."""
    globe = ball((x, y, z), 0.075, '#FFE2A0')
    lamp = globe.data.materials[0].node_tree.nodes['Principled BSDF']
    lamp.inputs['Emission Color'].default_value, lamp.inputs['Emission Strength'].default_value = (1, 0.72, 0.3, 1), 1.2
    cylinder((x, y, z + 0.085), 0.045, 0.05, '#8E4A2C')
    light = bpy.data.lights.new('glow', 'POINT')
    light.energy, light.color, light.shadow_soft_size = 7, (1, 0.62, 0.26), 0.08
    bulb = bpy.data.objects.new('glow', light)
    bpy.context.collection.objects.link(bulb)
    bulb.location = (x, y - 0.14, z)


def low_chair(pivot):
    """The pictures' own chair, lower than the game's, under whoever stands on this pivot."""
    parts = [box((0, 0.04, 0.235), (0.46, 0.43, 0.06), '#A65336', bevel=0.025), box((0, 0.235, 0.58), (0.46, 0.06, 0.1), '#A65336')]
    for side in (-1, 1):
        parts += [box((side * 0.16, -0.08, 0.11), (0.05, 0.05, 0.22), '#765039'),
                  box((side * 0.19, 0.235, 0.31), (0.05, 0.05, 0.62), '#765039')]
    for part in parts:
        part.parent = pivot


def hero(name, x, y, turn, arms, *, seated=False, tilt=-0.3, look=0, grip=(None, None)):
    """
    Standing, with the chin up to the viewer, who looks from above. `arms`: swing and bend of the left and right
    one, then if need be its swing out and the forearm's inwards. `grip`: what each hand does (people.gesture).
    """
    before = set(bpy.data.objects)
    pose = pose_at('sit' if seated else 'idle', 'front', 0)
    pose.update(lean=0, head=math.radians(look), arms={side: (*arm, 0, 0)[:4] for side, arm in zip((-1, 1), arms)},
                grip={side: kind for side, kind in zip((-1, 1), grip) if kind})
    if seated:
        pose.update(height=-0.13, legs={side: (0.08, 0.19, 0) for side in (-1, 1)})
    pivot = person(**CAST[name], pose=pose)
    if seated:
        low_chair(pivot)
    skull = next(obj for obj in set(bpy.data.objects) - before if obj.name.startswith('head'))
    skull.rotation_euler.x = tilt
    pivot.scale = (1.05,) * 3
    pivot.location = (x, y, 0)
    pivot.rotation_euler.z = math.radians(turn)


def title():
    front()
    table()
    family_pot(0, -0.3, 0.57)
    steam(0, -0.16, 1.2, 0.62)
    hero('lev', -0.9, -0.12, 20, ((0.05, 0.4), (0.75, 0.5)), grip=(None, 'open'))
    hero('mira', 0.88, -0.12, -16, ((0.75, 0.5), (0.05, 0.4)), grip=('open', None))
    tub(-1.42, 0.45, '#E2533B')
    tub(1.42, 0.45, '#F3C04B')


def icon():
    """Fills its frame: canvas above, a dark green wall behind, the table below."""
    box((0, 1.2, 0), (9, 0.1, 9), '#7FA57A', bevel=0)
    timber((0, -0.4, -0.1), (9, 2.7, 0.2), WOOD(), 0.03)
    awning(1.1, 1.38, 4.5, 0.75, 0.3, 15, 0.3)
    return family_pot(0, -0.05, 0) | steam(0, 0.1, 0.6, 0.34)


# name: set, turn towards the camera, units across, pixels, point in the middle of the frame, view
PICTURES = {
    'title': (title, 45, 3.66, (1200, 1040), (0, 0, 1.12), dict(view='Standard', exposure=-0.12)),
    'icon': (icon, 45, 1.36, (768, 768), (0, 0, 0.4), dict(view='Standard', exposure=0.12)),
    'icon-maskable': (icon, 45, 1.6, (768, 768), (0, 0, 0.4), dict(view='Standard', exposure=0.12)),
}


def reach(objects):
    """How far from the middle of the frame these objects come, as a share of its side."""
    scene, seen = bpy.context.scene, bpy.context.evaluated_depsgraph_get()
    far = 0
    for obj in objects:
        solid = obj.evaluated_get(seen)
        shape = solid.to_mesh()
        for vertex in shape.vertices:
            at = world_to_camera_view(scene, scene.camera, solid.matrix_world @ vertex.co)
            far = max(far, math.hypot(at.x - 0.5, at.y - 0.5))
        solid.to_mesh_clear()
    return far


def render(name, draft, picture=None):
    build, turn, span, size, aim, light = picture or PICTURES[name]
    file = f'{"draft-" if draft else ""}{name}.png'
    path = os.path.join(OUT, file)
    if os.path.exists(path):
        os.remove(path)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(5)
    motif = build()
    stage = bpy.data.objects.new('stage', None)
    bpy.context.collection.objects.link(stage)
    for obj in list(bpy.data.objects):
        if obj.parent is None and obj is not stage:
            obj.parent = stage
    stage.rotation_euler.z = math.radians(turn)
    matte()
    pastel()
    shoot(50 if draft else 100, file, span, size, aim, samples=12 if draft else 48, **light)
    if not os.path.isfile(path):
        sys.exit(f'Missing render: {name}')
    if motif:
        far = reach(motif)
        print(f'{name}: the pot reaches {far:.3f} of the side from the middle')
        if name == 'icon-maskable' and far > SAFE:
            sys.exit(f'The pot leaves the safe circle of {SAFE}')


if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    pictures = [name for name in names if name != 'draft'] or list(PICTURES)
    if set(pictures) - PICTURES.keys():
        sys.exit(f'Unknown picture: {", ".join(sorted(set(pictures) - PICTURES.keys()))}')
    os.makedirs(OUT, exist_ok=True)
    for picture in pictures:
        render(picture, 'draft' in names)
