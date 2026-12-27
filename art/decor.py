"""The things the player buys for the hall and the kitchen, for the decor sheet.

A floor piece stands round the origin. A wall piece is built on the back wall: the origin is on the floor at
the foot of the wall, the wall's face is y = 0, -y comes into the room and z is the height on the wall.
Grid x is Blender +X. Never model a plate or a cup here: every one the player sees is counted."""
import math
import random

from corner import BEAM, GREEN, IRON, RED, jar, paint, slab, surface, top
from food import block, prism
from render import ball, box, cylinder, finish, material, ring, shape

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


def pro_knife():
    # Blade and handle lie flat on the near edge of the cutting board.
    prism([(-15, -2), (3, -2), (3, 2), (-10, 2), (-15, 0)], 0.4, 0.7, '#C9D6D5')
    block(8, 0, 1.0, 10, 3.4, 1.8, '#49372D', bevel=0.7)
    block(4, 0, 1.3, 1.2, 3.6, 1.8, '#A89067', bevel=0.2)


def dishwasher():
    """A compact under-counter machine, with a broad handle and visible control lights."""
    box((0, 0, 0.34), (0.70, 0.58, 0.68), '#9AA9A5', bevel=0.025)
    box((0, -0.301, 0.32), (0.62, 0.025, 0.46), '#D5DEDA', bevel=0.015)
    box((0, -0.321, 0.58), (0.62, 0.03, 0.11), '#47595B', bevel=0.01)
    box((-0.08, -0.343, 0.58), (0.34, 0.025, 0.035), '#E3E8DF', bevel=0.01)
    for x, color in ((0.16, '#A0CE85'), (0.25, '#E3BC73')):
        ball((x, -0.35, 0.58), 0.022, color)
    box((0, -0.33, 0.49), (0.45, 0.05, 0.035), '#687A7A', bevel=0.01)
    box((0, 0, 0.70), (0.75, 0.63, 0.055), '#E3E8DF', bevel=0.015)


# name: builder, frame size, pixel of the origin in the frame (1x), floor shadow (centre, radii) or None
DECOR = {
    'plant': (plant, (32, 48), (16, 40), ((16, 40), (11, 5))),
    'ficus': (ficus, (48, 72), (24, 62), ((24, 62), (13, 6))),
    'lamp': (lamp, (32, 60), (16, 52), ((16, 52), (10, 4.5))),
    'sideboard': (sideboard, (60, 56), (30, 40), ((30, 40), (24, 10))),
    'record-player': (record_player, (52, 58), (26, 45), ((26, 45), (19, 9))),
    'garland': (garland, (196, 120), (98, 114), None),
    'painting': (painting, (40, 48), (20, 64), None),
    'family-photos': (family_photos, (36, 48), (18, 64), None),
    'dishwasher': (dishwasher, (56, 60), (28, 42), ((28, 42), (20, 8))),
    'pro-knife': (pro_knife, (38, 18), (19, 9), None),
}
# These are lit like the food, or the room's view washes them out. Furniture is lit like the stations.
VIVID = ('garland', 'painting', 'family-photos', 'pro-knife')
