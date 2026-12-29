"""The things the player buys for the hall and the kitchen, for the decor sheet.

A floor piece stands round the origin. A wall piece is built on the back wall: the origin is on the floor at
the foot of the wall, the wall's face is y = 0, -y comes into the room and z is the height on the wall.
Grid x is Blender +X. Never model a plate or a cup here: every one the player sees is counted."""
import math
import random

from corner import BEAM, GREEN, GREEN_DARK, IRON, RED, STEEL, door, jar, paint, slab, surface, top
from food import block, prism
from render import PX, ball, box, cylinder, finish, material, ring, shape
from stations import kettle

BRASS, TERRACOTTA, LINEN, PETAL = '#C79A45', '#B4623A', '#F2E8D5', '#FFC22E'
UPRIGHT = (math.pi / 2, 0, 0)  # turns a cylinder's round end to the room


def lit(color, strength, roughness):
    """A material that shines by itself. Its roughness keeps it apart from the unlit one of this colour."""
    made = material(color, roughness)
    shader = made.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = shader.inputs['Base Color'].default_value
    shader.inputs['Emission Strength'].default_value = strength
    return made


def cone(at, bottom, top_radius, height, color):
    obj = shape(f'cone {bottom} {top_radius} {height}', lambda: bpy_cone(bottom, top_radius, height))
    obj.location = at
    return finish(obj, color, 0.7, 0, 0.012)


def bpy_cone(bottom, top_radius, height):
    import bpy

    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=bottom, radius2=top_radius, depth=height)


def leaves(x, y, z, spread, high, count, size, greens):
    for _ in range(count):
        while True:
            dx, dy, dz = (random.uniform(-1, 1) for _ in range(3))
            if dx * dx + dy * dy + dz * dz <= 1:
                break
        ball((x + dx * spread, y + dy * spread, z + dz * high), size, random.choice(greens), scale=(1, 0.65, 0.4),
             rotation=(random.random() - 0.5, random.random() - 0.5, random.random() * 3))


def plant():
    cylinder((0, 0, 0.02), 0.13, 0.04, '#8A4A2C')
    cone((0, 0, 0.17), 0.12, 0.18, 0.28, TERRACOTTA)
    ring((0, 0, 0.3), 0.175, 0.024, '#C9774A', roughness=0.8, metallic=0)
    leaves(0, 0, 0.53, 0.23, 0.2, 110, 0.07, ('#3F6A2C', '#5E8C38', '#7FA746'))
    for x, y, z in ((-0.14, -0.14, 0.62), (0.08, -0.17, 0.55), (0.17, -0.02, 0.66), (-0.02, -0.08, 0.75), (-0.17, 0.0, 0.5)):
        ball((x, y, z), 0.042, '#E2533B')


def ficus():
    cylinder((0, 0, 0.17), 0.22, 0.34, '#C58A3E', bevel=0.05)
    for z in (0.07, 0.29):
        ring((0, 0, z), 0.222, 0.018, '#35454B')
    cylinder((0, 0, 0.34), 0.19, 0.02, '#4A3426', bevel=0.004)
    for x, lean in ((-0.035, -0.07), (0.035, 0.08)):
        cylinder((x, 0, 0.6), 0.028, 0.56, '#7A5434', rotation=(0, lean, 0))
    greens = ('#24532C', '#2F6B35', '#3F7C3A', '#57964A')
    for x, y, z, spread in ((0, 0, 1.12, 0.27), (-0.13, -0.08, 0.89, 0.19), (0.15, -0.02, 0.93, 0.18)):
        leaves(x, y, z, spread, spread * 0.85, 80, 0.08, greens)


def lamp():
    cylinder((0, 0, 0.025), 0.15, 0.05, '#35454B', metallic=0.6)
    cylinder((0, 0, 0.47), 0.022, 0.86, BRASS, metallic=0.8)
    ball((0, 0, 0.5), 0.045, BRASS)
    cone((0, 0, 0.99), 0.21, 0.11, 0.27, '#FFD97A').data.materials[0] = lit('#FFD97A', 1.3, 0.61)
    for z, r in ((0.86, 0.208), (1.125, 0.11)):
        ring((0, 0, z), r, 0.014, '#B4623A', roughness=0.8, metallic=0)
    ball((0, 0, 1.16), 0.03, BRASS)


def sideboard():
    """Grandmother's buffet: red wood, two glazed doors full of jam, a lace runner."""
    for x in (-0.48, 0.48):
        for y in (-0.13, 0.13):
            cylinder((x, y, 0.035), 0.035, 0.07, '#4E1C12')
    slab((0, 0, 0.32), (1.08, 0.34, 0.5), RED(), 0.02)
    for x in (-0.27, 0.27):
        box((x, -0.172, 0.33), (0.45, 0.02, 0.36), '#2C525C', bevel=0.004)
        for i, color in enumerate(('#D9A441', '#C94532', '#E6D4B9')):
            cylinder((x - 0.13 + i * 0.13, -0.19, 0.24), 0.047, 0.14, color, bevel=0.02)
        for dx in (-0.23, 0.23):
            slab((x + dx, -0.2, 0.33), (0.045, 0.03, 0.4), BEAM(), 0.006)
        for z in (0.14, 0.34, 0.52):
            slab((x, -0.2, z), (0.5, 0.03, 0.035), BEAM(), 0.006)
    for x in (-0.05, 0.05):
        ball((x, -0.23, 0.34), 0.025, BRASS)
    top(-0.58, 0.58, -0.2, 0.2, 0.61)
    box((0, -0.02, 0.632), (0.62, 0.3, 0.008), LINEN, bevel=0.002)
    for i in range(9):
        ball((-0.28 + i * 0.07, -0.17, 0.632), 0.025, LINEN, scale=(1, 1, 0.3))
    jar(-0.4, 0.02, 0.63, '#A8432F', 0.075, 0.13)
    cylinder((0.3, 0, 0.71), 0.065, 0.15, '#3E8E98', bevel=0.04)
    leaves(0.3, 0, 0.85, 0.11, 0.07, 26, 0.04, ('#3F6A2C', '#5E8C38'))
    for x, y, z in ((0.24, -0.05, 0.9), (0.33, -0.06, 0.87), (0.36, 0.02, 0.93), (0.27, 0.03, 0.95)):
        ball((x, y, z), 0.033, '#E9D0E8')


def record_player():
    for x in (-0.3, 0.3):
        for y in (-0.15, 0.15):
            cylinder((x, y, 0.17), 0.026, 0.34, '#4E1C12', rotation=(y * -0.35, x * 0.2, 0))
    # A shelf of record sleeves under the top.
    slab((0, 0, 0.12), (0.64, 0.34, 0.035), BEAM(), 0.008)
    for i, color in enumerate(('#B0392F', '#E6D4B9', '#3E8E98', '#D9A441', '#6E8F4A', '#8E5663')):
        box((-0.2 + i * 0.055, -0.03, 0.235), (0.035, 0.27, 0.2), color, bevel=0.006)
    slab((0, 0, 0.42), (0.76, 0.42, 0.16), RED(), 0.025)
    box((0, 0, 0.505), (0.7, 0.37, 0.015), '#E6D4B9', bevel=0.005)
    cylinder((-0.09, 0, 0.522), 0.175, 0.018, '#1E1D22', bevel=0.004)
    ring((-0.09, 0, 0.532), 0.115, 0.004, '#4A4850', roughness=0.8, metallic=0)
    cylinder((-0.09, 0, 0.535), 0.062, 0.008, '#D8433B', bevel=0.002)
    cylinder((-0.09, 0, 0.545), 0.01, 0.02, '#FFF8EB', bevel=0.002)
    cylinder((0.24, 0.08, 0.545), 0.035, 0.07, BRASS, metallic=0.8)
    cylinder((0.17, 0, 0.575), 0.013, 0.22, '#DCE4E3', metallic=0.8, rotation=(math.pi / 2, 0, -0.72))
    box((0.09, -0.075, 0.565), (0.05, 0.075, 0.025), '#35454B', turn=-0.72)
    for x in (-0.2, -0.08):
        cylinder((x, -0.215, 0.41), 0.026, 0.02, BRASS, metallic=0.8, rotation=UPRIGHT)
    # The open lid stands behind.
    box((0, 0.21, 0.66), (0.76, 0.03, 0.3), '#73301F', bevel=0.01)
    box((0, 0.192, 0.66), (0.66, 0.012, 0.22), '#E6D4B9', bevel=0.003)


GARLAND = 5.7  # units of wall, centred on the origin
SWAGS = 6


def garland():
    """A string of little lamps under the wall's cap, sagging between brass hooks."""
    def at(t):
        return (t - 0.5) * GARLAND, -0.08, 1.53 - 0.13 * abs(math.sin(t * math.pi * SWAGS))

    from mathutils import Vector

    steps = SWAGS * 12
    for i in range(steps):
        start, end = Vector(at(i / steps)), Vector(at((i + 1) / steps))
        way = end - start
        cylinder(tuple((start + end) / 2), 0.012, way.length * 1.08, '#35302A', bevel=0.003,
                 rotation=way.to_track_quat('Z', 'Y').to_euler())
    colors = ('#FFD54A', '#FF8A4C', '#FFF3C4')
    for i in range(SWAGS * 4):
        x, y, z = at((i + 0.5) / (SWAGS * 4))
        cylinder((x, y, z - 0.022), 0.016, 0.028, '#35302A', bevel=0.003)
        color = colors[i % 3]
        ball((x, y - 0.01, z - 0.068), 0.04, color, scale=(1, 1, 1.25)).data.materials[0] = lit(color, 0.55, 0.62)
    for i in range(SWAGS + 1):
        x, y, z = at(i / SWAGS)
        ball((x, -0.06, z), 0.028, BRASS)


def framed(u, z, width, height, rim, inside, border=0.045):
    """A frame on the back wall with its picture's face just behind it."""
    box((u, -0.025, z), (width, 0.05, height), inside, bevel=0.004)
    for side in (-1, 1):
        box((u + side * (width - border) / 2, -0.055, z), (border, 0.045, height), rim, bevel=0.012)
        box((u, -0.055, z + side * (height - border) / 2), (width, 0.05, border), rim, bevel=0.012)


def painting():
    framed(0, 1.01, 0.9, 0.62, '#D9A441', '#4C7F9C', 0.07)
    box((0, -0.055, 0.8), (0.76, 0.012, 0.07), '#B07C44', bevel=0.002)
    cylinder((0, -0.065, 0.87), 0.075, 0.02, '#E6D4B9', rotation=UPRIGHT)
    for x, z in ((-0.14, 1.08), (0.13, 1.12), (0.03, 0.97)):
        box(((x + 0.0) / 2, -0.055, (z + 0.89) / 2), (0.02, 0.01, math.hypot(x, z - 0.89)), '#3F6A2C', bevel=0.002).rotation_euler.y = math.atan2(x, z - 0.89)
        for i in range(10):
            turn = i * math.tau / 10
            ball((x + 0.072 * math.cos(turn), -0.062, z + 0.072 * math.sin(turn)), 0.045, PETAL, scale=(1, 0.3, 1))
        cylinder((x, -0.082, z), 0.048, 0.02, '#6B3F16', rotation=UPRIGHT)


def portrait(u, z, width, height, coat, hair, skin='#E8B48C'):
    framed(u, z, width, height, '#6B4026', LINEN)
    ball((u, -0.05, z - height * 0.2), width * 0.27, coat, scale=(1.05, 0.25, 0.8))
    ball((u, -0.06, z + height * 0.14), width * 0.19, hair, scale=(1, 0.3, 1))
    ball((u, -0.072, z + height * 0.09), width * 0.14, skin, scale=(1, 0.3, 1.1))


def family_photos():
    portrait(-0.18, 1.1, 0.35, 0.42, '#8E5663', '#D8D4CC')
    portrait(0.19, 0.89, 0.35, 0.42, '#3E6E80', '#51403A')
    portrait(0.19, 1.24, 0.24, 0.22, '#6E8F4A', '#A75E3E')


def knife():
    """Lying flat, with its tip to the left of the screen; the icon of the item turns it from here."""
    prism([(-15, -2), (3, -2), (3, 2), (-10, 2), (-15, 0)], 0.4, 0.7, '#C9D6D5')
    block(8, 0, 1.0, 10, 3.4, 1.8, '#49372D', bevel=0.7)
    block(4, 0, 1.3, 1.2, 3.6, 1.8, '#A89067', bevel=0.2)


def pro_knife():
    """Along the right edge of the board's cabinet, the handle towards the cook."""
    import bpy
    from mathutils import Matrix

    knife()
    bpy.context.view_layer.update()
    turn = Matrix.Rotation(math.radians(-135), 4, 'Z')
    for obj in bpy.data.objects:
        obj.matrix_world = turn @ obj.matrix_world


def dishwasher(state):
    """The drainer supplies the top. The steel door faces into the kitchen, along +X."""
    slab((0, -0.35, 0.05), (0.66, 0.05, 0.1), GREEN_DARK(), 0.01)
    slab((0.305, 0, 0.05), (0.05, 0.72, 0.1), GREEN_DARK(), 0.01)
    # Leave the top open so the drainer's own slats show through the sprite.
    slab((0, -0.38, 0.35), (0.76, 0.05, 0.5), GREEN(), 0.014)
    slab((0.355, 0, 0.35), (0.05, 0.81, 0.5), GREEN(), 0.014)
    door('y', (0, -0.405), 0.34, 0.65, 0.38, brace=False)
    slab((0.385, 0, 0.35), (0.035, 0.71, 0.47), IRON(), 0.012)
    slab((0.407, 0, 0.35), (0.025, 0.665, 0.43), STEEL(), 0.01)
    # An inset brass pull above the dark glass.
    box((0.425, 0, 0.49), (0.018, 0.5, 0.064), '#35454B', bevel=0.008)
    box((0.44, 0, 0.51), (0.035, 0.42, 0.035), BRASS, bevel=0.008, metallic=0.7)
    box((0.427, 0, 0.304), (0.022, 0.52, 0.25), '#263E46', bevel=0.01)
    if state == 'running':
        # Two ripples across the window.
        for z in (0.26, 0.35):
            wave = [(0.45, y, z + 0.032 * math.sin(y * math.pi * 10)) for y in (-0.2, -0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15, 0.2)]
            for a, b in zip(wave, wave[1:]):
                bar(a, b, 0.026, '#D2F5FF')
    elif state == 'clean':
        # The clean batch waits behind a bright check.
        points = [(0.45, 0.17, 0.31), (0.45, 0.06, 0.23), (0.45, -0.17, 0.39)]
        for a, b in zip(points, points[1:]):
            bar(a, b, 0.037, '#FFF5B1')


# The fittings (D09). Each is built in the coordinates of its station (art/stations.py), or of the machine
# above, so that the game puts its origin on the station's own. The top of a cooker's burner is at 0.68 and
# the top of a cabinet or a counter at 0.645.
ORANGE, TEAL, FLAME_BLUE = '#F08A24', '#3E8E98', '#0F62E8'


def bar(a, b, radius, color, metallic=0.0):
    from mathutils import Vector

    start, end = Vector(a), Vector(b)
    way = end - start
    return cylinder(tuple((start + end) / 2), radius, way.length, color, bevel=radius * 0.3, metallic=metallic,
                    rotation=way.to_track_quat('Z', 'Y').to_euler())


def turbo_burner():
    """A crown of tall blue jets round the burner, fed by a red bottle of gas at the corner."""
    for i in range(9):
        turn = i * math.tau / 9
        x, y = 0.26 * math.cos(turn), 0.26 * math.sin(turn)
        cylinder((x, y, 0.71), 0.045, 0.07, BRASS, metallic=0.8)
        flame = cone((x, y, 0.85), 0.058, 0.004, 0.22, FLAME_BLUE)
        flame.data.materials[0] = lit(FLAME_BLUE, 0.35, 0.63)
        cone((x + 0.012, y - 0.012, 0.8), 0.036, 0.003, 0.11, '#D5F4FF').data.materials[0] = lit('#D5F4FF', 1.0, 0.64)
    cylinder((0.34, -0.33, 0.85), 0.095, 0.34, '#D8433B', bevel=0.06)
    ring((0.34, -0.33, 0.77), 0.096, 0.014, '#FFF3C4', metallic=0)
    # A dial on its belly and a valve on top.
    cylinder((0.34, -0.43, 0.9), 0.05, 0.02, '#FFF8EB', rotation=UPRIGHT)
    box((0.355, -0.443, 0.915), (0.04, 0.008, 0.014), '#2B3033', bevel=0.002).rotation_euler.y = -0.7
    cylinder((0.34, -0.33, 1.05), 0.035, 0.07, BRASS, metallic=0.9)
    ball((0.34, -0.33, 1.1), 0.035, '#35454B')
    bar((0.34, -0.33, 1.02), (0.2, -0.18, 0.72), 0.022, BRASS, metallic=0.9)


def flame_spreader():
    """A broad steel plate with a copper rim over the burner: low even flames all round, and a wooden grip."""
    cylinder((0, 0, 0.705), 0.2, 0.05, '#35454B', metallic=0.7)
    for i in range(20):
        turn = i * math.tau / 20
        x, y = 0.32 * math.cos(turn), 0.32 * math.sin(turn)
        flame = cone((x, y, 0.725), 0.04, 0.004, 0.09, '#FF8A1E')
        flame.data.materials[0] = lit('#FF8A1E', 0.9, 0.63)
    cylinder((0, 0, 0.775), 0.33, 0.04, '#AEBCC4', bevel=0.012, roughness=0.3, metallic=0.75)
    ring((0, 0, 0.798), 0.315, 0.028, '#C96B3A', metallic=0.7)
    for radius in (0.1, 0.19):
        ring((0, 0, 0.797), radius, 0.012, '#3A464C', metallic=0.5)
    for i in range(6):
        turn = i * math.tau / 6
        box((0.145 * math.cos(turn), 0.145 * math.sin(turn), 0.798), (0.24, 0.028, 0.008), '#3A464C', bevel=0.002, turn=turn)
    ball((0, 0, 0.8), 0.05, '#C96B3A', scale=(1, 1, 0.6))
    bar((0.22, -0.22, 0.775), (0.38, -0.38, 0.8), 0.028, '#35454B', metallic=0.7)
    bar((0.36, -0.36, 0.797), (0.52, -0.52, 0.82), 0.05, '#8A4A2C')


def fridge_door(swing):
    """
    The upper right door of the fridge of art/stations.py, swung `swing` degrees out on its right hinge, over a lit
    inside that covers the closed door and its handle. The fridge stands round the origin.
    """
    import bpy

    front, hinge = -0.47, (0.355, -0.485)
    slab((0.185, front, 0.76), (0.34, 0.01, 0.62), lit('#FFF1C4', 0.35, 0.8), 0.002)
    # The reveal: dark along the top and the hinge, as deep inside as the lamp is bright.
    box((0.185, front - 0.008, 1.05), (0.34, 0.008, 0.04), '#2E4A40', bevel=0.002)
    box((0.337, front - 0.008, 0.76), (0.036, 0.008, 0.62), '#2E4A40', bevel=0.002)
    for z in (0.46, 0.66, 0.86):
        box((0.17, front - 0.02, z), (0.3, 0.04, 0.022), '#8FA3AA', bevel=0.004)
    cylinder((0.09, front - 0.03, 0.73), 0.036, 0.12, '#FBFBF6', bevel=0.012)
    cylinder((0.09, front - 0.03, 0.8), 0.018, 0.03, '#D8433B', bevel=0.005)
    ball((0.21, front - 0.03, 0.71), 0.042, '#C94532', roughness=0.35)
    box((0.13, front - 0.03, 0.9), (0.13, 0.04, 0.065), '#E8AE33', bevel=0.012)
    for x in (0.1, 0.17, 0.24):
        ball((x, front - 0.03, 0.51), 0.032, '#D99A62', scale=(1, 1, 1.25))

    before = set(bpy.data.objects)
    door('y', (0.185, hinge[1]), 0.76, 0.34, 0.62, brace=False)
    cylinder((0.035, hinge[1] - 0.045, 0.72), 0.014, 0.3, '#C3CCD0', metallic=0.9)
    # Its inner face, seen once it has swung past the side of the fridge.
    slab((0.185, hinge[1] + 0.02, 0.76), (0.3, 0.01, 0.57), lit('#FBF8EE', 0.15, 0.8), 0.002)
    box((0.185, hinge[1] + 0.04, 0.62), (0.28, 0.035, 0.05), '#8FA3AA', bevel=0.006)
    cylinder((0.13, hinge[1] + 0.04, 0.69), 0.026, 0.13, '#6E8F4A', bevel=0.01)
    parts = set(bpy.data.objects) - before
    pivot = bpy.data.objects.new('hinge', None)
    bpy.context.collection.objects.link(pivot)
    pivot.location = (*hinge, 0)
    bpy.context.view_layer.update()
    for part in parts:
        part.parent = pivot
        part.matrix_parent_inverse = pivot.matrix_world.inverted()
    pivot.rotation_euler.z = math.radians(swing)


def pendulum_knife():
    """A frame at the back of the board with a crescent blade swinging from it."""
    for y in (-0.3, 0.3):
        cylinder((-0.34, y, 0.97), 0.028, 0.66, '#8A4A2C')
        ball((-0.34, y, 1.31), 0.042, BRASS)
    bar((-0.34, -0.33, 1.26), (-0.34, 0.33, 1.26), 0.028, '#8A4A2C')
    # The arm has swung towards the near end.
    bar((-0.33, 0.02, 1.26), (-0.22, -0.11, 0.97), 0.018, BRASS, metallic=0.9)
    ball((-0.34, 0.02, 1.26), 0.045, BRASS)
    edge = [(-0.24, 0.02), (-0.18, -0.11), (-0.09, -0.17), (0.0, -0.19), (0.09, -0.17), (0.18, -0.11), (0.24, 0.02),
            (0.11, -0.04), (0.0, -0.05), (-0.11, -0.04)]
    blade(edge, (-0.21, -0.115, 1.0), 0.045, '#F2F7F8')
    ball((-0.19, -0.115, 0.975), 0.038, '#C94532')


def blade(outline, at, thick, color):
    """A flat shape standing in the plane along grid y, facing the room."""
    import bpy

    count = len(outline)
    points = [(x, u, z) for x in (-thick / 2, thick / 2) for u, z in outline]
    faces = [tuple(range(count))[::-1], tuple(range(count, count * 2))]
    faces += [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)]
    mesh = bpy.data.meshes.new('blade')
    mesh.from_pydata(points, [], faces)
    obj = bpy.data.objects.new('blade', mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    return finish(obj, color, 0.25, 0.75, 0.006)


def pedal_belt():
    """A striped belt along the far half of the counter, driven by a pedal on the floor."""
    box((0.06, 0.2, 0.672), (0.3, 0.72, 0.045), '#35454B', bevel=0.014)
    for i in range(6):
        box((0.06, -0.08 + i * 0.112, 0.697), (0.27, 0.052, 0.008), '#F2C230', bevel=0.002)
    for y in (-0.16, 0.56):
        cylinder((0.06, y, 0.685), 0.055, 0.34, '#C3CCD0', metallic=0.85, rotation=(0, math.pi / 2, 0))
        cylinder((0.245, y, 0.685), 0.035, 0.03, BRASS, metallic=0.9, rotation=(0, math.pi / 2, 0))
    # A thick brass rod runs down the front to the pedal.
    bar((0.25, 0.54, 0.685), (0.44, 0.54, 0.685), 0.035, BRASS, metallic=0.9)
    bar((0.44, 0.54, 0.685), (0.48, 0.3, 0.12), 0.038, BRASS, metallic=0.9)
    ball((0.44, 0.54, 0.685), 0.055, '#D8433B')
    box((0.49, 0.26, 0.035), (0.28, 0.34, 0.07), '#35454B', bevel=0.015)
    plate = box((0.49, 0.24, 0.13), (0.23, 0.32, 0.055), '#D8433B', bevel=0.015)
    plate.rotation_euler.x = -0.32
    for i in range(3):
        ball((0.49, 0.16 + i * 0.08, 0.172 - i * 0.027), 0.026, '#FFF3C4', scale=(3.2, 0.6, 0.6))


def drill_brush():
    """An orange hand drill clamped over the basin, with a round brush in its chuck."""
    x, y = -0.37, -0.09
    box((x, y, 0.69), (0.12, 0.14, 0.08), '#35454B', metallic=0.5)
    cylinder((x, y, 0.89), 0.03, 0.4, '#C3CCD0', metallic=0.85)
    cylinder((x + 0.06, y, 1.12), 0.095, 0.27, ORANGE, bevel=0.04, rotation=(0, math.pi / 2, 0))
    ring((x - 0.01, y, 1.12), 0.01, 0.01, '#35454B')
    box((x + 0.01, y, 1.0), (0.085, 0.085, 0.18), '#35454B', bevel=0.03).rotation_euler.y = 0.3
    cylinder((x + 0.22, y, 1.12), 0.055, 0.07, '#35454B', metallic=0.6, rotation=(0, math.pi / 2, 0))
    bar((x + 0.22, y, 1.12), (-0.11, y, 0.93), 0.02, '#C3CCD0', metallic=0.9)
    cylinder((-0.11, y, 0.9), 0.13, 0.06, TEAL, bevel=0.02)
    for i in range(18):
        turn = i * math.tau / 18
        bar((-0.11 + 0.1 * math.cos(turn), y + 0.1 * math.sin(turn), 0.885),
            (-0.11 + 0.15 * math.cos(turn), y + 0.15 * math.sin(turn), 0.795), 0.014, '#FFF3C4')
    # Its cord loops to the back wall.
    bar((x - 0.08, y, 1.12), (x - 0.08, y + 0.3, 0.68), 0.014, '#35302A')


def double_rack():
    """A second floor of wire baskets on the machine. Empty: every plate the player sees is counted."""
    for x in (-0.31, 0.31):
        for y in (-0.25, 0.25):
            cylinder((x, y, 0.93), 0.022, 0.42, '#F2C230', metallic=0.3)
            ball((x, y, 1.15), 0.035, '#D8433B')
    for z in (0.79, 0.99):
        for y in (-0.25, 0.25):
            bar((-0.31, y, z + 0.09), (0.31, y, z + 0.09), 0.022, '#F2C230', metallic=0.3)
            bar((-0.31, y, z), (0.31, y, z), 0.016, '#F2C230', metallic=0.3)
        for x in (-0.31, 0.31):
            bar((x, -0.25, z + 0.09), (x, 0.25, z + 0.09), 0.022, '#F2C230', metallic=0.3)
        for i in range(5):
            x = -0.22 + i * 0.11
            bar((x, -0.25, z), (x, 0.25, z), 0.012, '#C3CCD0', metallic=0.85)
            bar((x, -0.25, z), (x, -0.25, z + 0.09), 0.012, '#C3CCD0', metallic=0.85)


def recipe_book(color, emblem):
    # An upright cloth-bound volume on a little wall shelf, with a cream page block and a brass mark.
    box((0, 0, 0.14), (0.30, 0.21, 0.26), '#EEE1C7', bevel=0.008)
    for x in (-0.16, 0.16):
        box((x, 0, 0.14), (0.025, 0.23, 0.29), color, bevel=0.007)
    box((0, -0.115, 0.14), (0.34, 0.025, 0.29), color, bevel=0.007)
    cylinder((0, -0.133, 0.16), 0.055, 0.012, emblem, rotation=UPRIGHT)
    box((0, 0, -0.025), (0.42, 0.32, 0.04), '#8A4A2C', bevel=0.012)


def italian_book():
    recipe_book('#9C4938', '#E6D4B9')


def breakfast_book():
    recipe_book('#4D7770', '#E5BB62')


def auto_stop_list():
    # A small electronic availability display beside the menu board.
    box((0, 0, 0.22), (0.42, 0.10, 0.42), '#35454B', bevel=0.025)
    box((0, -0.057, 0.23), (0.34, 0.015, 0.30), '#B9D7BC', bevel=0.004)
    for z, color in ((0.32, '#3F6A2C'), (0.23, '#3F6A2C'), (0.14, '#A8432F')):
        ball((-0.12, -0.071, z), 0.022, color, scale=(1, 0.4, 1))
        box((0.04, -0.071, z), (0.20, 0.009, 0.018), '#476D5B', bevel=0.004)


def e_queue():
    # A tabletop order terminal, with a large angled screen and a single brass button.
    box((0, 0, 0.05), (0.34, 0.28, 0.10), '#51403A', bevel=0.025)
    screen = box((0, 0.02, 0.23), (0.34, 0.08, 0.33), '#35454B', bevel=0.025)
    screen.rotation_euler.x = -0.22
    display = box((0, -0.03, 0.24), (0.27, 0.012, 0.24), '#A5CBC0', bevel=0.008)
    display.rotation_euler.x = -0.22
    ball((0, -0.13, 0.105), 0.035, BRASS, scale=(1, 1, 0.35))


# Both chairs face a table at -Y with the seat as high as the guests of people.py sit.
def chair():
    """The plain chair every seat has: turned legs, a plank seat and a slatted back."""
    wood, dark = '#9A5F38', '#6B3F28'
    for x in (-0.17, 0.17):
        box((x, -0.16, 0.14), (0.05, 0.05, 0.28), dark, bevel=0.012)
        post = box((x, 0.19, 0.36), (0.05, 0.05, 0.72), dark, bevel=0.012)
        post.rotation_euler.x = -0.07
        box((x, 0.01, 0.13), (0.03, 0.34, 0.03), dark, bevel=0.008)
    box((0, 0, 0.29), (0.45, 0.43, 0.055), wood, bevel=0.024)
    for z, high in ((0.68, 0.1), (0.52, 0.07)):
        box((0, 0.17 + 0.07 * z, z), (0.41, 0.045, high), wood, bevel=0.018)


def comfy_chairs():
    # Cushioned, and wider than the plain chair it replaces.
    for x in (-0.19, 0.19):
        for y in (-0.18, 0.18):
            box((x, y, 0.13), (0.055, 0.055, 0.26), '#70402A', bevel=0.01)
    box((0, 0, 0.265), (0.5, 0.47, 0.11), '#A8543E', bevel=0.05)
    box((0, 0.21, 0.55), (0.5, 0.09, 0.52), '#70402A', bevel=0.035)
    box((0, 0.15, 0.56), (0.41, 0.06, 0.38), '#C77D5C', bevel=0.05)
    for x, z in ((-0.1, 0.65), (0.1, 0.65), (-0.1, 0.49), (0.1, 0.49)):
        ball((x, 0.112, z), 0.02, '#E6D4B9', scale=(1, 0.4, 1))


def bench():
    """What a couple shares: the plain chair made wide enough for two."""
    wood, dark = '#9A5F38', '#6B3F28'
    for x in (-0.46, 0.46):
        box((x, -0.16, 0.14), (0.05, 0.05, 0.28), dark, bevel=0.012)
        box((x, 0.01, 0.13), (0.03, 0.34, 0.03), dark, bevel=0.008)
    for x in (-0.46, 0, 0.46):
        post = box((x, 0.19, 0.36), (0.05, 0.05, 0.72), dark, bevel=0.012)
        post.rotation_euler.x = -0.07
    box((0, 0, 0.29), (1.04, 0.43, 0.055), wood, bevel=0.024)
    for z, high in ((0.68, 0.1), (0.52, 0.07)):
        box((0, 0.17 + 0.07 * z, z), (1.0, 0.045, high), wood, bevel=0.018)


def comfy_bench():
    # The cushions of the bought chairs, on a settee for two.
    for x in (-0.49, 0.49):
        for y in (-0.18, 0.18):
            box((x, y, 0.13), (0.055, 0.055, 0.26), '#70402A', bevel=0.01)
    box((0, 0, 0.265), (1.1, 0.47, 0.11), '#A8543E', bevel=0.05)
    box((0, 0.21, 0.55), (1.1, 0.09, 0.52), '#70402A', bevel=0.035)
    for side in (-1, 1):
        box((side * 0.26, 0.15, 0.56), (0.47, 0.06, 0.38), '#C77D5C', bevel=0.05)
        for x, z in ((-0.1, 0.65), (0.1, 0.65), (-0.1, 0.49), (0.1, 0.49)):
            ball((side * 0.26 + x, 0.112, z), 0.02, '#E6D4B9', scale=(1, 0.4, 1))


def container():
    """An open lidded tub for prepared portions, its lid standing behind. The game lays the food in it."""
    wall, rim = '#9FC4BF', '#E8F3EF'
    box((0, 0, 0.02), (0.46, 0.46, 0.04), '#C9DEDA', bevel=0.012)
    for x, y, w, d in ((-0.23, 0, 0.035, 0.49), (0.23, 0, 0.035, 0.49), (0, -0.23, 0.425, 0.035), (0, 0.23, 0.425, 0.035)):
        box((x, y, 0.08), (w, d, 0.13), wall, bevel=0.012)
        # Butted, or the corners speckle where the two rims share their faces.
        box((x, y, 0.15), (w + 0.012, d + 0.012 if w < d else d, 0.022), rim, bevel=0.006)
    # The lid leans on the two far walls' corner, with a clip to tell it from a plain plate.
    lid = box((-0.27, 0.27, 0.19), (0.40, 0.035, 0.24), '#5E9A93', bevel=0.016, turn=math.pi / 4)
    lid.rotation_euler.x = -0.25
    box((-0.285, 0.285, 0.325), (0.12, 0.05, 0.035), '#FFC35A', bevel=0.01, turn=math.pi / 4)


def facing(build):
    """A flat sign, built in screen pixels (right, up, towards the eye) and turned to face the game's camera."""
    def model():
        import bpy

        before = set(bpy.data.objects)
        build(lambda *lengths: tuple(n / PX for n in lengths))
        turned = bpy.data.objects.new('facing', None)
        bpy.context.collection.objects.link(turned)
        for obj in set(bpy.data.objects) - before - {turned}:
            obj.parent = turned
        turned.rotation_euler = (math.radians(60), 0, math.radians(45))

    return model


def screws(px, width, height, inset):
    for x in (-1, 1):
        for y in (-1, 1):
            ball(px(x * (width / 2 - inset), y * (height / 2 - inset), 4), 2 / PX, BRASS, scale=(1, 1, 0.5))


# The game cuts these two in nine and stretches the middle and the edges to fit the live words, so
# everything that must not stretch lies within SIGN_EDGE of a corner.
def chalkboard(px):
    box(px(0, 0, 0), px(62, 62, 2), '#294A3D', bevel=0.5 / PX)
    for side in (-1, 1):
        slab(px(side * 29.5, 0, 2), px(5, 64, 4), BEAM(), 1.5 / PX)
        slab(px(0, side * 29.5, 2.2), px(64, 5, 4), BEAM(), 1.5 / PX)
    screws(px, 64, 64, 2.6)


def name_sign(px):
    slab(px(0, 0, 0), px(64, 40, 4), BEAM(), 3 / PX)
    for side in (-1, 1):
        box(px(side * 28, 0, 2), px(1.4, 29, 1), BRASS, bevel=0.3 / PX, metallic=0.8)
        box(px(0, side * 15.5, 2), px(57, 1.4, 1), BRASS, bevel=0.3 / PX, metallic=0.8)
    screws(px, 64, 40, 3.4)


# name: builder, frame size, pixel of the origin in the frame (1x), floor shadow (centre, radii) or None
DECOR = {
    'container': (container, (44, 40), (22, 28), None),
    **{f'fridge-door-{i + 1}': (lambda swing=swing: fridge_door(swing), (96, 76), (48, 60), None)
       for i, swing in enumerate((45, 115, 150))},
    'chalkboard': (facing(chalkboard), (68, 68), (34, 34), None),
    'name-sign': (facing(name_sign), (68, 44), (34, 22), None),
    'italian-book': (italian_book, (36, 36), (18, 27), None),
    'breakfast-book': (breakfast_book, (36, 36), (18, 27), None),
    'auto-stop-list': (auto_stop_list, (40, 40), (20, 34), None),
    'e-queue': (e_queue, (40, 40), (20, 30), None),
    'chair': (chair, (48, 60), (24, 45), ((24, 45), (14, 5.5))),
    'comfy-chairs': (comfy_chairs, (48, 60), (24, 45), ((24, 45), (14, 5.5))),
    'bench': (bench, (72, 72), (36, 50), ((36, 50), (27, 10))),
    'comfy-bench': (comfy_bench, (72, 72), (36, 50), ((36, 50), (28, 10.5))),
    'plant': (plant, (32, 48), (16, 40), ((16, 40), (11, 5))),
    'ficus': (ficus, (48, 72), (24, 62), ((24, 62), (13, 6))),
    'lamp': (lamp, (32, 60), (16, 52), ((16, 52), (10, 4.5))),
    'sideboard': (sideboard, (60, 56), (30, 40), ((30, 40), (24, 10))),
    'record-player': (record_player, (52, 58), (26, 45), ((26, 45), (19, 9))),
    'garland': (garland, (196, 120), (98, 114), None),
    'painting': (painting, (40, 48), (20, 64), None),
    'family-photos': (family_photos, (36, 48), (18, 64), None),
    'dishwasher': (lambda: dishwasher('empty'), (64, 56), (32, 40), None),
    'dishwasher-running': (lambda: dishwasher('running'), (64, 56), (32, 40), None),
    'dishwasher-clean': (lambda: dishwasher('clean'), (64, 56), (32, 40), None),
    'pro-knife': (pro_knife, (38, 24), (19, 12), None),
    'kettle': (kettle, (36, 36), (16, 24), None),
    'turbo-burner': (turbo_burner, (64, 60), (32, 48), None),
    'flame-spreader': (flame_spreader, (64, 56), (32, 46), None),
    'pendulum-knife': (pendulum_knife, (44, 72), (28, 68), None),
    'pedal-belt': (pedal_belt, (72, 64), (26, 44), None),
    'drill-brush': (drill_brush, (44, 64), (30, 58), None),
    'double-rack': (double_rack, (52, 68), (26, 60), None),
}
# These are lit like the food, or the room's view washes them out. Furniture is lit like the stations.
VIVID = ('kettle', 'garland', 'painting', 'family-photos', 'pro-knife', 'container', 'chalkboard', 'name-sign')
