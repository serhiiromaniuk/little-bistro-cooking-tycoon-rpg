"""The stations of the game in the approved style, each built around the middle of its floor at the origin.

A grid cell is one unit; grid x is Blender +X, grid y is Blender -Y. The camera sees the -Y and +X faces."""
import math
import random

import bpy
from mathutils import Vector

from corner import (BEAM, GREEN, GREEN_DARK, IRON, RED, STEEL, bottle, door, flame, glow, jar, lamp_glass, paint, plant, slab, stones,
                    surface, top, turned_leg)
from render import ball, box, cylinder, ring

PORCELAIN, BRASS, IRON_DARK = '#F4F1E8', '#C79A45', '#3B4448'


def cabinet(half_x=0.44, half_y=0.42, height=0.62, side_door=True, worktop=True):
    """A green panelled cabinet on a dark plinth under a red hardwood top."""
    slab((0, 0, 0.05), (half_x * 2 - 0.08, half_y * 2 - 0.08, 0.1), GREEN_DARK(), 0.01)
    if worktop:
        slab((0, 0, (height + 0.1) / 2), (half_x * 2, half_y * 2, height - 0.1), GREEN(), 0.02)
    else:
        # Leave the top of the cabinet hollow for the basin.
        slab((0, 0, 0.25), (half_x * 2, half_y * 2, 0.3), GREEN(), 0.02)
        for side in (-1, 1):
            slab((side * (half_x - 0.04), 0, 0.51), (0.08, half_y * 2, 0.22), GREEN(), 0.01)
            slab((0, side * (half_y - 0.04), 0.51), (half_x * 2 - 0.16, 0.08, 0.22), GREEN(), 0.01)
    middle = (height + 0.1) / 2
    door('y', (0, -half_y - 0.005), middle, half_x * 1.7, height - 0.2)
    if side_door:
        door('x', (half_x + 0.005, 0), middle, half_y * 1.7, height - 0.2)
    if worktop:
        top(-half_x - 0.03, half_x + 0.03, -half_y - 0.03, half_y + 0.03, height + 0.05)
    return height + 0.075


def small_plant(x, y, z, flower, spread=0.09):
    cylinder((x, y, z + 0.055), 0.06, 0.11, '#3E8E98', bevel=0.02)
    for _ in range(24):
        ball((x + random.uniform(-1, 1) * spread, y + random.uniform(-1, 1) * spread, z + random.uniform(0.13, 0.27)), 0.034,
             random.choice(('#3F6A2C', '#5E8C38', '#7FA746')), scale=(1, 0.6, 0.45),
             rotation=(random.random(), random.random(), random.random() * 3))
    for _ in range(7):
        ball((x + random.uniform(-1, 1) * spread, y + random.uniform(-1, 1) * spread, z + random.uniform(0.23, 0.3)), 0.026, flower)


def candle(x, y, z):
    cylinder((x, y, z + 0.012), 0.055, 0.024, BRASS, metallic=0.9)
    cylinder((x, y, z + 0.075), 0.026, 0.11, '#F2E3C0', bevel=0.006)
    flame(x, y, z + 0.155, 0.6)


def crock(x, y, z):
    """A jug of wooden spoons and a whisk."""
    cylinder((x, y, z + 0.07), 0.06, 0.14, '#E6D4B9', bevel=0.02)
    ring((x, y, z + 0.1), 0.06, 0.008, '#4C6F8C', metallic=0)
    for dx, dy, h, color in ((-0.025, 0.01, 0.27, '#B98552'), (0.02, 0.025, 0.3, '#8A5A34'), (0.02, -0.02, 0.25, '#C99B66')):
        cylinder((x + dx, y + dy, z + h / 2 + 0.03), 0.009, h, color)
        ball((x + dx, y + dy, z + h + 0.04), 0.028, color, scale=(1, 0.6, 1.4))


def cloth(x, y, z, w, d, turn=0.0, color='green'):
    dark, light, stripe = dict(green=('#3F6B4F', '#5F8F6A', '#E6D4B9'), red=('#9A3528', '#B84A38', '#F2E3C0'))[color]
    slab((x, y, z + 0.006), (w, d, 0.012), surface(f'cloth-{color}', dark, light, 30, 0.95), 0.004, turn=turn)
    for side in (-1, 1):
        lift = side * d * 0.32
        box((x - math.sin(turn) * lift, y + math.cos(turn) * lift, z + 0.013), (w, 0.018, 0.004), stripe, bevel=0.001, turn=turn)


def basket(x, y, z):
    """A low basket with three loaves."""
    for i in range(3):
        ring((x, y, z + 0.02 + i * 0.03), 0.15 + i * 0.008, 0.02, ('#A8763E', '#C2904F')[i % 2], roughness=0.9, metallic=0)
    cylinder((x, y, z + 0.02), 0.15, 0.03, '#8A5A34')
    for dx, dy, turn in ((-0.05, -0.06, 0.4), (0.06, -0.01, 1.3), (-0.02, 0.07, 0.2)):
        ball((x + dx, y + dy, z + 0.095), 0.06, '#C98A45', scale=(1.5, 0.8, 0.75), rotation=(0, 0, turn))


def fridge():
    slab((0, 0, 0.56), (0.76, 0.76, 1.08), GREEN_DARK(), 0.025)
    for x in (-0.185, 0.185):
        door('y', (x, -0.39), 0.76, 0.34, 0.62, brace=False)
        door('y', (x, -0.39), 0.24, 0.34, 0.34)
    for x in (-0.035, 0.035):
        cylinder((x, -0.45, 0.72), 0.014, 0.3, '#C3CCD0', metallic=0.9)
    door('x', (0.39, 0), 0.76, 0.62, 0.62, brace=False)
    door('x', (0.39, 0), 0.24, 0.62, 0.34)
    slab((0, 0, 1.13), (0.86, 0.86, 0.08), GREEN(), 0.03)
    jar(-0.24, -0.12, 1.17, '#C9702F', 0.09, 0.17)
    jar(-0.04, -0.25, 1.17, '#E6D4B9', 0.065, 0.12)
    small_plant(0.2, 0.04, 1.17, '#E2533B', 0.11)


def cutting_board():
    z = cabinet()
    slab((-0.04, -0.02, z + 0.025), (0.54, 0.4, 0.045), BEAM(), 0.012, turn=0.12)
    box((0.04, -0.16, z + 0.056), (0.24, 0.045, 0.008), '#DCE4E3', bevel=0.003, metallic=0.9, turn=0.3)
    box((-0.13, -0.21, z + 0.062), (0.12, 0.035, 0.025), '#3B2E28', bevel=0.008, turn=0.3)
    for x, y in ((-0.18, 0.06), (-0.08, 0.1), (-0.2, -0.05)):
        ball((x, y, z + 0.095), 0.055, '#C94532', roughness=0.35)
    for i in range(3):
        cylinder((0.12 + i * 0.045, 0.06, z + 0.075), 0.024, 0.2, '#D9822B', bevel=0.02, rotation=(math.pi / 2, 0, 0.35))
    bottle(0.35, 0.33, z, '#35502C')
    jar(0.2, 0.36, z, '#D9A441', 0.055, 0.12)
    crock(-0.36, 0.33, z)
    cloth(0.33, -0.2, z, 0.17, 0.34, 0.1)


def cooker(trim):
    stones((-0.46, -0.44, 0.0), (-0.31, 0.44, 0.6), 0.17)
    stones((0.31, -0.44, 0.0), (0.46, 0.44, 0.6), 0.17)
    slab((0, 0.02, 0.3), (0.62, 0.84, 0.6), STEEL(), 0.02)
    slab((0, -0.41, 0.27), (0.54, 0.035, 0.34), IRON(), 0.012)
    box((0, -0.435, 0.25), (0.34, 0.012, 0.16), '#2C525C', bevel=0.004, roughness=0.1)
    cylinder((0, -0.45, 0.42), 0.016, 0.42, trim, metallic=0.9, rotation=(0, math.pi / 2, 0))
    for x in (-0.18, 0, 0.18):
        cylinder((x, -0.43, 0.52), 0.035, 0.05, trim, metallic=0.85, rotation=(math.pi / 2, 0, 0))
    slab((0, 0, 0.625), (0.96, 0.92, 0.05), IRON(), 0.018)
    cylinder((0, 0, 0.655), 0.25, 0.012, '#2B3033', roughness=0.7)
    ring((0, 0, 0.668), 0.23, 0.022, '#454E52')
    ring((0, 0, 0.668), 0.11, 0.016, trim)
    for turn in (math.pi / 4, -math.pi / 4):
        box((0, 0, 0.678), (0.54, 0.03, 0.022), '#23282B', bevel=0.008, turn=turn, metallic=0.6)


def stove():
    cooker(BRASS)
    crock(-0.38, 0.36, 0.65)
    bottle(0.4, 0.37, 0.65, '#5A2A20')


def stove2():
    cooker('#B4623A')
    jar(-0.4, 0.37, 0.65, '#C94532', 0.05, 0.11)
    jar(0.39, 0.38, 0.65, '#6E8F4A', 0.055, 0.13)


def basin(x, y, z):
    """A continuous porcelain lip, sloping sides and a pool below the worktop."""
    import bpy
    from render import finish

    # Rounded corners on each horizontal section of the bowl.
    vertices, faces = [], []
    for w, d, h in ((0.29, 0.275, -0.025), (0.29, 0.275, 0.018), (0.245, 0.23, 0.018),
                    (0.205, 0.19, -0.16)):
        for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for j in range(5):
                angle = (i + j / 4) * math.pi / 2
                vertices.append((x + sx * (w - 0.05) + 0.05 * math.cos(angle),
                                 y + sy * (d - 0.05) + 0.05 * math.sin(angle), z + h))
    for row in range(3):
        for i in range(20):
            a, b = 20 * row + i, 20 * row + (i + 1) % 20
            faces.append((a, b, b + 20, a + 20))
    mesh = bpy.data.meshes.new('basin')
    mesh.from_pydata(vertices, [], faces)
    bowl = bpy.data.objects.new('basin', mesh)
    bpy.context.collection.objects.link(bowl)
    finish(bowl, PORCELAIN, 0.38, 0, 0.005)
    box((x, y, z - 0.117), (0.46, 0.43, 0.01), '#79ACB3', bevel=0.004, roughness=0.3)
    cylinder((x, y, z - 0.11), 0.052, 0.008, '#41626B', bevel=0.003)


def sink():
    """The basin takes the left of the top. The right edge is for the dirty ware (art/ware.py)."""
    z = cabinet(worktop=False)
    x, y = -0.1, -0.055
    # Cut the opening into the boards. The enamel flares out over the cut edges.
    top(-0.47, -0.36, -0.45, 0.45, z - 0.025)
    top(0.16, 0.47, -0.45, 0.45, z - 0.025)
    for start, end in ((-0.45, -0.30), (0.19, 0.45)):
        slab((x, (start + end) / 2, z - 0.035), (0.52, end - start, 0.07), RED(), 0.008)
    basin(x, y, z)
    cylinder((x, 0.27, z + 0.17), 0.028, 0.34, BRASS, metallic=0.9)
    cylinder((x, 0.16, z + 0.33), 0.022, 0.23, BRASS, metallic=0.9, rotation=(math.pi / 2, 0, 0))
    for dx, color in ((-0.1, '#FFF8EB'), (-0.02, '#B0392F'), (0.06, '#FFF8EB')):
        box((x + dx, -0.475, z - 0.14), (0.075, 0.02, 0.27), color, bevel=0.008)
    # Grooves of a drainer under the ware, soap and a pot of herbs at the back.
    box((0.31, 0, z + 0.006), (0.27, 0.84, 0.014), '#B98552', bevel=0.005)
    for i in range(9):
        box((0.31, -0.36 + i * 0.09, z + 0.014), (0.23, 0.014, 0.008), '#8A5A34', bevel=0.003)
    cylinder((0.08, 0.36, z + 0.065), 0.04, 0.13, '#6E9FA6', bevel=0.012)
    cylinder((0.08, 0.36, z + 0.15), 0.012, 0.05, BRASS, metallic=0.9)
    small_plant(-0.38, 0.35, z, '#A9C77A', 0.06)


def long_run():
    """The 1x2 piece runs along grid y. Its top is wide and long enough for three dishes apart."""
    for y in (-0.72, 0.72):
        stones((-0.3, y - 0.11, 0.0), (0.3, y + 0.11, 0.56), 0.17)
    for z in (0.1, 0.33):
        slab((0, 0, z), (0.54, 1.32, 0.045), GREEN(), 0.012)
    # Bread and folded linen. No plates here: every plate the player sees is one that is counted.
    for y in (-0.38, 0.38):
        basket(0, y, 0.123)
    for y, color in ((-0.3, 'green'), (0.02, 'red'), (0.32, 'green')):
        for i in range(3):
            cloth(0.05, y, 0.353 + i * 0.022, 0.3, 0.24, color=color)
    top(-0.4, 0.4, -0.88, 0.88, 0.62)


def wall_cabinet():
    """A cupboard of the left wall. Its top spans the whole cell along the wall, so neighbours make one run."""
    slab((0, 0, 0.05), (0.76, 0.96, 0.1), GREEN_DARK(), 0.01)
    slab((0, 0, 0.335), (0.84, 0.96, 0.47), GREEN(), 0.02)
    door('x', (0.425, 0), 0.335, 0.76, 0.37)
    door('y', (0, -0.485), 0.335, 0.68, 0.37, brace=False)
    top(-0.47, 0.47, -0.5, 0.5, 0.67)


def counter():
    wall_cabinet()
    crock(-0.3, 0.34, 0.645)
    jar(-0.31, 0.06, 0.645, '#C94532', 0.065, 0.14)
    # The clean ware stands at the back (art/ware.py), and the dish being made at the near corner.
    cloth(0.02, 0.14, 0.638, 0.44, 0.34, 0.05)


def kettle(steam=False):
    """
    The kettle of tea over its own middle, its spout along grid x: in the tea corner (art/decor.py), and in
    hands and on a burner (art/food.py). Boiling, it steams from the spout and under its lid.
    """
    teal, dark = '#3E8E98', '#3B2E28'
    cylinder((0, 0, 0.012), 0.105, 0.024, IRON_DARK)
    ball((0, 0, 0.125), 0.155, teal, scale=(1, 1, 0.8), roughness=0.2)
    lift = 0.03 if steam else 0
    cylinder((0, 0, 0.25 + lift), 0.07, 0.024, BRASS, metallic=0.9)
    ball((0, 0, 0.275 + lift), 0.022, dark)
    ring((0, 0, 0.235), 0.115, 0.016, dark, metallic=0).rotation_euler.x = math.pi / 2
    cylinder((0.175, 0, 0.16), 0.026, 0.17, teal, rotation=(0, math.pi / 4, 0))
    if steam:
        # A plume out of the spout and a smaller one from under the lid, each a winding row of puffs.
        for x, z, high, wide in ((0.27, 0.27, 0.24, 0.043), (-0.1, 0.28, 0.13, 0.03)):
            for i in range(24):
                t = i / 23
                ball((x + 0.032 * math.sin(t * 7), 0, z + t * high), wide * (0.55 + 0.75 * math.sin(math.pi * (0.1 + 0.75 * t))),
                     '#FFFFFF', roughness=0.95)


def tea_corner():
    wall_cabinet()
    z = 0.645
    # A red tea tin and a jug of bottled water beside the kettle's place.
    cylinder((-0.26, 0.3, z + 0.11), 0.09, 0.22, '#B0392F', roughness=0.35)
    cylinder((-0.26, 0.3, z + 0.235), 0.095, 0.035, BRASS, metallic=0.9)
    # The same bottled water as on the dry shelf: nothing here may read as a cup.
    cylinder((-0.22, -0.28, z + 0.13), 0.085, 0.26, '#8FC3D9', bevel=0.04, roughness=0.08)
    cylinder((-0.22, -0.28, z + 0.29), 0.035, 0.07, '#8FC3D9', roughness=0.08)
    cylinder((-0.22, -0.28, z + 0.34), 0.042, 0.035, '#2C525C')


def drainer():
    """A slatted shelf on two stone piers; the bought dishwasher stands between them."""
    for y in (-0.455, 0.455):
        stones((-0.41, y - 0.045, 0.0), (0.41, y + 0.045, 0.61), 0.17)
    slab((-0.4, 0, 0.3), (0.05, 0.86, 0.56), GREEN_DARK(), 0.01)
    top(-0.47, 0.47, -0.5, 0.5, 0.67)
    # Two rails, the slats between them and a row of pegs for the washed plates.
    for x in (-0.28, 0.3):
        cylinder((x, 0, 0.72), 0.022, 0.86, BRASS, metallic=0.9, rotation=(math.pi / 2, 0, 0))
    for i in range(7):
        box((0.01, -0.36 + i * 0.12, 0.71), (0.58, 0.045, 0.03), '#C99B66', bevel=0.01)
    for i in range(6):
        cylinder((-0.2, -0.3 + i * 0.12, 0.81), 0.018, 0.17, '#B98552')


def dry_shelf():
    """Open shelves of what keeps without the cold, facing the kitchen from the corner."""
    slab((0, 0.37, 0.57), (0.88, 0.06, 1.12), GREEN_DARK(), 0.012)
    for x in (-0.42, 0.42):
        slab((x, 0.07, 0.57), (0.06, 0.66, 1.12), GREEN(), 0.014)
    for z in (0.08, 0.44, 0.78):
        slab((0, 0.06, z), (0.8, 0.64, 0.045), BEAM(), 0.01)
    top(-0.47, 0.47, -0.3, 0.42, 1.16)
    # Sacks of flour and potatoes, bread and water, jars and oil.
    for x, color in ((-0.2, '#E6D4B9'), (0.18, '#B99462')):
        ball((x, -0.06, 0.22), 0.15, color, scale=(1, 0.85, 1), roughness=0.95)
        cylinder((x, -0.06, 0.38), 0.05, 0.07, color, roughness=0.95)
    basket(-0.19, -0.08, 0.46)
    for x in (0.11, 0.27):
        cylinder((x, -0.1, 0.57), 0.065, 0.22, '#8FC3D9', bevel=0.03, roughness=0.08)
        cylinder((x, -0.1, 0.7), 0.028, 0.05, '#2C525C')
    for x, color in ((-0.25, '#D9A441'), (-0.05, '#A8432F')):
        jar(x, -0.1, 0.8, color, 0.08, 0.18)
    bottle(0.2, -0.08, 0.8, '#8A8A2C')


def shelf():
    """A free board to put one load on, a higher one for the containers and the scrap bin beside."""
    for y in (-0.44, 0.44):
        slab((-0.38, y, 0.56), (0.09, 0.08, 1.12), BEAM(), 0.014)
        slab((0.12, y, 0.31), (0.08, 0.07, 0.62), BEAM(), 0.012)
    top(-0.45, 0.22, -0.5, 0.5, 0.62)
    top(-0.45, -0.1, -0.5, 0.5, 1.06)
    for y, color in ((-0.22, 'red'), (0.2, 'green')):
        cloth(-0.14, y, 0.62, 0.28, 0.26, color=color)
    cylinder((0.3, -0.24, 0.19), 0.15, 0.38, '#6E7C80', bevel=0.03, metallic=0.6)
    cylinder((0.3, -0.24, 0.39), 0.165, 0.035, IRON_DARK, metallic=0.6)


def serving_pass():
    long_run()
    for y in (-0.62, 0.62):
        cylinder((-0.36, y, 0.83), 0.022, 0.4, BRASS, metallic=0.9)
    cylinder((-0.36, 0, 1.03), 0.022, 1.26, BRASS, metallic=0.9, rotation=(math.pi / 2, 0, 0))
    for y, color in ((-0.35, '#F1ECD8'), (0.05, '#D9A441')):
        box((-0.36, y, 0.94), (0.012, 0.16, 0.18), color, bevel=0.004)
    # A runner under the plates, and the bell at the edge between two of them.
    cloth(0.02, 0, 0.638, 1.5, 0.34, math.pi / 2, 'red')
    ball((0.3, -0.35, 0.655), 0.055, BRASS, scale=(1, 1, 0.8))
    ball((0.3, -0.35, 0.705), 0.014, '#3B2E28')


def table():
    for x in (-0.3, 0.3):
        for y in (-0.3, 0.3):
            turned_leg(x, y, 0.58)
    slab((0, 0, 0.19), (0.62, 0.05, 0.04), GREEN(), 0.01)
    slab((0, 0, 0.19), (0.05, 0.62, 0.04), GREEN(), 0.01)
    paint(cylinder((0, 0, 0.6), 0.54, 0.065, '#808080', bevel=0.022), RED())
    ring((0, 0, 0.625), 0.52, 0.016, '#73301F', roughness=0.8, metallic=0)
    # A square woven placemat, with coarse crossing threads visible at phone size.
    box((0, 0, 0.636), (0.55, 0.44, 0.008), '#D6C2A0', bevel=0.005)
    for offset in range(-4, 5):
        box((offset * 0.055, 0, 0.642), (0.012, 0.42, 0.004), '#A78D6A', bevel=0.001)
    for offset in range(-3, 4):
        box((0, offset * 0.055, 0.645), (0.53, 0.01, 0.004), '#F0DFC0', bevel=0.001)
    # Cutlery on both sides of the mat, laid for a guest at +Y. The game mirrors the table for one at -X.
    for side, along, length in ((-0.38, 0.02, 0.2), (0.38, -0.02, 0.22)):
        box((side, along, 0.642), (0.022, length, 0.01), '#DCE4E3', bevel=0.004, metallic=0.9)
        ball((side, along - length / 2, 0.642), 0.024, '#DCE4E3', scale=(1, 1.5, 0.25))


# The doorway is built round the middle of its threshold, on the hall's open side: +X leads out, +Y to the far post.
# `DOOR` in src/scene/BistroScene.ts stands it on the room.
POST, OPENING = 0.55, 1.65


def entrance():
    """Stone jambs, a timber lintel and a striped canopy, high enough for a guest with a hat."""
    for y in (-POST, POST):
        stones((-0.08, y - 0.07, 0.0), (0.08, y + 0.07, OPENING), 0.15)
    slab((0, 0, OPENING + 0.06), (0.2, POST * 2 + 0.24, 0.12), BEAM(), 0.016)
    slab((0, 0, OPENING + 0.145), (0.26, POST * 2 + 0.3, 0.05), GREEN(), 0.014)
    for i in range(10):
        y = -0.6 + (i + 0.5) * 0.12
        color = '#B8483A' if i % 2 == 0 else '#F2E8D5'
        box((0.2, y, OPENING + 0.09), (0.22, 0.118, 0.022), color, bevel=0.005).rotation_euler.y = 0.45
        box((0.31, y, OPENING + 0.005), (0.018, 0.116, 0.075), color, bevel=0.006)
    # A lantern on the far jamb, where the leaf, a picture of its own on top, is never in front of it wrongly.
    slab((0.14, POST, 1.24), (0.13, 0.025, 0.025), IRON(), 0.005)
    paint(box((0.18, POST, 1.14), (0.085, 0.085, 0.13), '#FFE59A', bevel=0.012), lamp_glass())
    glow(0.34, POST - 0.1, 1.16, 1.5)
    slab((0.18, POST, 1.22), (0.125, 0.125, 0.03), IRON(), 0.01)


def door_leaf(angle):
    """The glazed door hung on the far jamb, swung out by this many degrees. Its glass is left out, so the room shows."""
    hinge = bpy.data.objects.new('hinge', None)
    bpy.context.collection.objects.link(hinge)
    hinge.location = (0, POST - 0.07, 0)
    hinge.rotation_euler.z = math.radians(angle)
    wide, high = 0.95, OPENING - 0.04

    def part(u, z, du, dz, made, depth=0.05, out=0.0):
        slab((out, -u, z), (depth, du, dz), made, 0.008).parent = hinge

    for u in (0.05, wide - 0.05):
        part(u, high / 2 + 0.02, 0.1, high, GREEN())
    for z, dz in ((0.11, 0.17), (0.76, 0.11), (high - 0.04, 0.12)):
        part(wide / 2, z, wide - 0.1, dz, GREEN())
    part(wide / 2, 0.45, wide - 0.18, 0.54, GREEN_DARK(), 0.035)
    part(wide / 2, 0.45, wide - 0.34, 0.38, GREEN(), 0.022, 0.028)
    for u in (wide / 3, wide * 2 / 3):
        part(u, (0.8 + high) / 2, 0.035, high - 0.86, GREEN(), 0.035)
    part(wide / 2, (0.8 + high) / 2, wide - 0.16, 0.035, GREEN(), 0.035)
    for side in (-1, 1):
        ball((side * 0.05, -(wide - 0.09), 0.82), 0.035, BRASS, roughness=0.25).parent = hinge


def sign_arm():
    """The iron arm off the far jamb, level on the screen, with the two chains the bistro's name hangs on."""
    start = Vector((0, POST, 1.76))
    along = Vector((1, 1, 0)).normalized()
    paint(cylinder(tuple(start + along * 1.22), 0.028, 2.45, '#23282B', rotation=(0, math.pi / 2, math.pi / 4)), IRON())
    ball(tuple(start + along * 2.47), 0.05, BRASS, roughness=0.3)
    # A curved stay from the jamb up to the arm.
    for i in range(17):
        t = i / 16
        paint(ball(tuple(start + along * 0.62 * t + Vector((0, 0, -0.34 * (1 - t) ** 1.6))), 0.024, '#23282B'), IRON())
    for far in (1.05, 2.26):
        for i in range(7):
            link = ring(tuple(start + along * far + Vector((0, 0, -0.04 - i * 0.045))), 0.026, 0.009, '#3B4448')
            link.rotation_euler = (math.pi / 2, 0, math.pi / 4 + (i % 2) * math.pi / 2)


def cash_desk():
    z = cabinet(0.42, 0.34, 0.6)
    slab((-0.08, 0.02, z + 0.085), (0.36, 0.28, 0.17), IRON(), 0.04)
    slab((-0.08, 0.1, z + 0.22), (0.3, 0.07, 0.12), STEEL(), 0.02)
    box((-0.08, 0.06, z + 0.23), (0.2, 0.012, 0.07), '#8FBABA', bevel=0.003)
    for i in range(4):
        for j in range(3):
            ball((-0.17 + i * 0.06, -0.09 + j * 0.05, z + 0.175), 0.017, BRASS, roughness=0.4)
    ball((0.26, -0.1, z + 0.035), 0.075, BRASS, scale=(1, 1, 0.7), roughness=0.3)
    ball((0.26, -0.1, z + 0.095), 0.018, '#3B2E28')
    box((0.28, 0.2, z + 0.02), (0.17, 0.22, 0.035), '#6B4026', bevel=0.008, turn=0.15)
    box((0.28, 0.2, z + 0.04), (0.14, 0.19, 0.01), '#FFF8EB', bevel=0.002, turn=0.15)
    small_plant(-0.33, 0.26, z, '#D96BA0', 0.06)


def rack():
    """Low and open from both sides: a tray of slats and pegs for every plate and cup that is dirty."""
    for x in (-0.34, 0.34):
        for y in (-0.38, 0.38):
            turned_leg(x, y, 0.5)
    slab((0, 0, 0.2), (0.76, 0.84, 0.04), GREEN_DARK(), 0.008)
    slab((0, 0, 0.53), (0.86, 0.94, 0.06), BEAM(), 0.012)
    slab((0, 0, 0.57), (0.72, 0.8, 0.025), STEEL(), 0.008)
    for x, y, w, d in ((0, -0.43, 0.86, 0.04), (0, 0.43, 0.86, 0.04), (-0.39, 0, 0.04, 0.86), (0.39, 0, 0.04, 0.86)):
        slab((x, y, 0.62), (w, d, 0.09), RED(), 0.012)
    for x in (-0.18, 0.12):
        for i in range(5):
            cylinder((x, -0.28 + i * 0.14, 0.65), 0.018, 0.15, '#B98552')
    cloth(0.24, -0.16, 0.585, 0.2, 0.28, 0.25, 'red')


# id: model, frame size, floor origin in the frame, shadow centre and radii (1x pixels). Without radii there is no
# shadow and the game places the picture by the floor origin itself, as it does the parts of the doorway.
ONE, TWO = ((96, 76), (48, 60), (51, 62), (33, 11)), ((96, 76), (64, 52), (63, 56), (32, 15))
STATIONS = {
    'fridge': (fridge, *ONE), 'cutting-board': (cutting_board, *ONE), 'stove': (stove, *ONE), 'stove2': (stove2, *ONE),
    'sink': (sink, *ONE), 'counter': (counter, *ONE), 'pass': (serving_pass, *TWO), 'table-1': (table, *ONE),
    'cash-desk': (cash_desk, *ONE), 'dry-shelf': (dry_shelf, *ONE), 'drainer': (drainer, *ONE),
    'tea-corner': (tea_corner, *ONE), 'shelf': (shelf, *ONE), 'rack': (rack, *ONE),
    'entrance': (entrance, (96, 128), (48, 100), None, None),
    **{f'entrance-leaf-{i + 1}': (lambda angle=angle: door_leaf(angle), (128, 128), (64, 100), None, None)
       for i, angle in enumerate((0, 32, 62, 90))},
    'entrance-arm': (sign_arm, (320, 128), (160, 100), None, None),
}
random.seed(3)
