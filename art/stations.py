"""The stations of the game in the approved style, each built around the middle of its floor at the origin.

A grid cell is one unit; grid x is Blender +X, grid y is Blender -Y. The camera sees the -Y and +X faces."""
import math
import random

from corner import (BEAM, GREEN, GREEN_DARK, IRON, RED, STEEL, bottle, door, flame, glow, jar, lamp_glass, paint, plant, slab, stones,
                    surface, top, turned_leg)
from render import ball, box, cylinder, ring

PORCELAIN, BRASS = '#F4F1E8', '#C79A45'


def cabinet(half_x=0.44, half_y=0.42, height=0.62, side_door=True):
    """A green panelled cabinet on a dark plinth under a red hardwood top."""
    slab((0, 0, 0.05), (half_x * 2 - 0.08, half_y * 2 - 0.08, 0.1), GREEN_DARK(), 0.01)
    slab((0, 0, (height + 0.1) / 2), (half_x * 2, half_y * 2, height - 0.1), GREEN(), 0.02)
    middle = (height + 0.1) / 2
    door('y', (0, -half_y - 0.005), middle, half_x * 1.7, height - 0.2)
    if side_door:
        door('x', (half_x + 0.005, 0), middle, half_y * 1.7, height - 0.2)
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


def sink():
    """The basin takes the left of the top. The right edge is for the dirty ware (art/ware.py)."""
    z = cabinet(side_door=True)
    x, y = -0.13, -0.09
    for dx, dy, w, d in ((0, -0.245, 0.58, 0.08), (0, 0.245, 0.58, 0.08), (-0.25, 0, 0.08, 0.41), (0.25, 0, 0.08, 0.41)):
        box((x + dx, y + dy, z + 0.05), (w, d, 0.13), PORCELAIN, bevel=0.03, roughness=0.15)
    box((x, y, z + 0.035), (0.44, 0.43, 0.012), '#8FB0B4', roughness=0.1)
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


def long_run(open_shelf):
    """The 1x2 pieces run along grid y."""
    for y in (-0.54, 0.54):
        stones((-0.3, y - 0.11, 0.0), (0.3, y + 0.11, 0.56), 0.17)
    if open_shelf:
        for z in (0.1, 0.33):
            slab((0, 0, z), (0.54, 0.96, 0.045), GREEN(), 0.012)
        # Bread and folded linen. No plates here: every plate the player sees is one that is counted.
        for y in (-0.27, 0.27):
            basket(0, y, 0.123)
        for y, color in ((-0.3, 'green'), (0.02, 'red'), (0.32, 'green')):
            for i in range(3):
                cloth(0.05, y, 0.353 + i * 0.022, 0.3, 0.24, color=color)
    else:
        slab((0, 0, 0.3), (0.54, 0.9, 0.52), GREEN(), 0.015)
        for y in (-0.22, 0.22):
            door('x', (0.275, y), 0.31, 0.4, 0.42)
    top(-0.33, 0.33, -0.65, 0.65, 0.62)


def counter():
    long_run(False)
    jar(-0.2, 0.36, 0.645, '#E6D4B9', 0.075, 0.18)
    jar(-0.2, 0.54, 0.645, '#C94532', 0.065, 0.14)
    jar(-0.03, 0.55, 0.645, '#6E8F4A', 0.055, 0.12)
    candle(0.2, 0.54, 0.645)
    # The clean ware stands at the near end (art/ware.py), and the dish being made on the cloth.
    cloth(0.02, 0.1, 0.638, 0.44, 0.3, 0.05)
    bottle(-0.24, 0.2, 0.645, '#35502C')


def serving_pass():
    long_run(True)
    for y in (-0.6, 0.6):
        cylinder((-0.26, y, 0.83), 0.022, 0.4, BRASS, metallic=0.9)
    cylinder((-0.26, 0, 1.03), 0.022, 1.22, BRASS, metallic=0.9, rotation=(math.pi / 2, 0, 0))
    for y, color in ((-0.35, '#F1ECD8'), (0.05, '#D9A441')):
        box((-0.26, y, 0.94), (0.012, 0.16, 0.18), color, bevel=0.004)
    # A runner under the plates and the bell at the end.
    cloth(0.03, 0, 0.638, 1.02, 0.34, math.pi / 2, 'red')
    ball((0.2, 0.57, 0.655), 0.055, BRASS, scale=(1, 1, 0.8))
    ball((0.2, 0.57, 0.705), 0.014, '#3B2E28')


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


def entrance():
    """The way out in the room's open side: stone jambs, a green door folded in, an awning and a lantern outside."""
    slab((0.02, 0, 0.012), (0.62, 0.7, 0.022), GREEN_DARK(), 0.008)
    slab((0.02, 0, 0.026), (0.5, 0.58, 0.012), surface('mat', '#8A6A44', '#B99462', 40, 1.0, bump=0.6), 0.004)
    for y in (-0.16, 0.16):
        slab((0.02, y, 0.033), (0.5, 0.03, 0.004), GREEN(), 0.001)
    for y in (-0.44, 0.44):
        stones((0.27, y - 0.09, 0.0), (0.46, y + 0.09, 1.1), 0.16)
        slab((0.365, y, 1.115), (0.23, 0.22, 0.045), BEAM(), 0.01)
    # The leaf stands open against the far jamb.
    slab((0.0, 0.37, 0.52), (0.48, 0.045, 1.0), GREEN(), 0.012)
    box((0.0, 0.344, 0.72), (0.34, 0.012, 0.46), '#37636A', bevel=0.003)
    slab((0.0, 0.338, 0.72), (0.025, 0.012, 0.46), GREEN(), 0.004)
    slab((0.0, 0.338, 0.72), (0.34, 0.012, 0.025), GREEN(), 0.004)
    slab((0.0, 0.342, 0.25), (0.32, 0.014, 0.26), GREEN_DARK(), 0.006)
    ball((-0.19, 0.32, 0.5), 0.026, BRASS)
    slab((0.365, 0, 1.19), (0.2, 1.12, 0.12), BEAM(), 0.016)
    slab((0.365, 0, 1.27), (0.28, 1.2, 0.05), GREEN(), 0.014)
    # Striped awning on the street side.
    for i in range(9):
        strip = box((0.575, -0.49 + (i + 0.5) * 0.109, 1.13), (0.27, 0.107, 0.022), '#B8483A' if i % 2 == 0 else '#F2E8D5', bevel=0.005)
        strip.rotation_euler.y = 0.6
        box((0.685, -0.49 + (i + 0.5) * 0.109, 1.025), (0.018, 0.105, 0.07), '#B8483A' if i % 2 == 0 else '#F2E8D5', bevel=0.006)
    # A lantern on the near jamb and a pot by the far one.
    slab((0.53, -0.44, 0.86), (0.12, 0.025, 0.025), IRON(), 0.005)
    paint(box((0.57, -0.44, 0.76), (0.08, 0.08, 0.13), '#FFE59A', bevel=0.012), lamp_glass())
    glow(0.72, -0.3, 0.78, 1.5)
    slab((0.57, -0.44, 0.84), (0.12, 0.12, 0.03), IRON(), 0.01)
    small_plant(-0.36, 0.36, 0.0, '#E9D0E8', 0.1)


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


def dish_return():
    """The hatch to the sink: an empty steel tray on rails and a flap in a frame. What is put here is washed next door."""
    z = cabinet(height=0.52)
    for y in (-0.4, 0.4):
        slab((-0.36, y, z + 0.2), (0.07, 0.07, 0.4), BEAM(), 0.012)
    slab((-0.36, 0, z + 0.42), (0.1, 0.94, 0.07), BEAM(), 0.014)
    slab((-0.37, 0, z + 0.27), (0.03, 0.72, 0.2), GREEN(), 0.01)
    for y in (-0.36, 0.36):
        box((0.06, y, z + 0.012), (0.72, 0.03, 0.024), BRASS, bevel=0.006, metallic=0.9)
    slab((0.06, 0, z + 0.03), (0.62, 0.66, 0.025), STEEL(), 0.01)
    for x, y, w, d in ((0.06, -0.33, 0.66, 0.03), (0.06, 0.33, 0.66, 0.03), (-0.255, 0, 0.03, 0.66), (0.375, 0, 0.03, 0.66)):
        slab((x, y, z + 0.055), (w, d, 0.06), STEEL(), 0.01)
    cloth(0.2, -0.12, z + 0.044, 0.2, 0.26, 0.25, 'red')


# id: model, frame size, floor origin in the frame, shadow centre and radii (1x pixels)
ONE, TWO = ((96, 76), (48, 60), (51, 62), (33, 11)), ((96, 76), (64, 52), (63, 56), (27, 13))
STATIONS = {
    'fridge': (fridge, *ONE), 'cutting-board': (cutting_board, *ONE), 'stove': (stove, *ONE), 'stove2': (stove2, *ONE),
    'sink': (sink, *ONE), 'counter': (counter, *TWO), 'pass': (serving_pass, *TWO), 'table-1': (table, *ONE),
    'entrance': (entrance, *ONE), 'cash-desk': (cash_desk, *ONE), 'dish-return': (dish_return, *ONE),
}
random.seed(3)
