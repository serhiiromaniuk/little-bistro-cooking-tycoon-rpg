"""Render the 17 comic panels with the title's cast, sets and materials.

/snap/blender/current/blender -b -P art/comic.py -- intro-1 first-week-2
Omit the names for all panels, or add draft for half-size previews. Pack with python3 art/pack.py --comic.
A panel with lettering prints where each word goes on the page's 320×224 grid; copy that into
src/content/comics.ts when a sign moves.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix, Vector

from corner import GREEN, GREEN_DARK, door, jar, plant, slab, top
from decor import family_photos, garland
from food import pancakes, pasta
from people import CAST, mesh
from render import material
from rooms import BACK as BACK_WALL, shelves
from stations import cooker
from title import (CREAM, GOLD, LEAVES, OUT, RED, STONE, TIMBER, WALL, WOOD, ball, box, cylinder,
                   family_pot, front, glow, hero, lathe, render, ring, steam, table, tiles, timber, tub, tube)

GLASS = '#3C5F66'
TEA = '#8E4A2C'
REST = (0.05, 0.4)
NIGHT = '#34436A'
BACK = 0.81  # the face of room()'s wall
HOB = 0.54  # the top of the game's cooker at the size it has in a set


def room():
    tiles(-3.5, 3.5, -3.6, 0.95)
    timber((0, 0.9, 1.5), (8, 0.18, 3), WALL())
    timber((0, 0.78, 0.12), (8, 0.08, 0.24), TIMBER())


def cup(x, y, z, r):
    lathe([(z, r * 0.72, r * 0.72), (z + r * 1.4, r, r)], CREAM, thickness=0.008, centre=(x, y))
    cylinder((x, y, z + r * 1.26), r * 0.91, 0.01, TEA, bevel=0)
    ring((x, y, z + r * 1.4), r, r * 0.07, RED, metallic=0)
    handle = ring((x - r, y, z + r * 0.73), r * 0.43, r * 0.12, CREAM, metallic=0)
    handle.rotation_euler.x = 1.57
    steam(x, y, z + r * 1.6, r * 2.3, (0,))


def retirement():
    room()
    # A framed chef's hat behind Lev's favourite chair.
    timber((-0.72, 0.76, 1.05), (0.58, 0.09, 0.58), TIMBER())
    box((-0.72, 0.7, 1.05), (0.48, 0.04, 0.48), GLASS)
    for x in (-0.82, -0.62, -0.72):
        ball((x, 0.64, 1.09 if x != -0.72 else 1.14), 0.09, CREAM)
    box((-0.72, 0.63, 0.99), (0.26, 0.08, 0.12), CREAM)
    glow(0.82, 0.68, 1.12)
    timber((0, 0.25, 0.64), (0.93, 0.26, 1.11), TIMBER(), 0.13)
    timber((0, 0.11, 0.18), (0.92, 0.48, 0.13), TIMBER(), 0.06)
    for side in (-1, 1):
        x = side * 0.45
        timber((x, 0.03, 0.31), (0.16, 0.51, 0.35), TIMBER(), 0.08)
        timber((x, 0.03, 0.49), (0.17, 0.53, 0.11), WOOD(), 0.05)
        for y in (-0.16, 0.25):
            cylinder((x, y, 0.08), 0.056, 0.16, TEA)
    hand = person_at('lev', 0, 0, 0, ((0.35, 0.65), (0.95, 1.7, 0.1, 0.45)), seated=True, tilt=-0.12, look=12,
                     grip=(None, 'fist'))[1]
    cup_at(hand[0] - 0.02, hand[1] - 0.08, hand[2] + 0.04, 0.09)
    # A low tea table with a round kettle.
    cylinder((0.82, -0.25, 0.19), 0.07, 0.38, TEA)
    cylinder((0.82, -0.25, 0.035), 0.23, 0.07, TEA)
    cylinder((0.82, -0.25, 0.39), 0.33, 0.065, TEA)
    ball((0.82, -0.25, 0.55), 0.16, GLASS, scale=(1, 1, 0.83))
    cylinder((0.82, -0.25, 0.68), 0.099, 0.03, GOLD)
    ball((0.82, -0.25, 0.71), 0.037, TEA)
    tube([(0.72, -0.25, 0.57), (0.62, -0.25, 0.65), (0.61, -0.25, 0.78)], [0.056, 0.043, 0.03], GLASS)
    tube([(0.95, -0.25, 0.49), (1.06, -0.25, 0.57), (1.03, -0.25, 0.66), (0.95, -0.25, 0.63)], [0.022] * 4, TEA)


def vacancy():
    front()
    timber((0, 1.25, 1.4), (8, 0.16, 2.8), WALL())
    timber((0, 1.16, 0.14), (8, 0.04, 0.4), TIMBER())
    timber((0, 0.15, -0.14), (8, 2, 0.25), STONE())
    timber((0, -2.35, -0.07), (8, 3, 0.14), STONE())
    tub(-1.42, 0.45, '#E2533B')
    tub(1.42, 0.45, '#F3C04B')
    for x in (-0.24, 0.24):
        tube([(x, 0.87, 1.02), (0, 0.87, 1.32)], [0.009] * 2, TEA)
    timber((0, 0.86, 0.98), (0.78, 0.05, 0.32), WOOD())
    box((0, 0.827, 0.98), (0.71, 0.02, 0.25), CREAM)
    hero('lev', -0.88, -0.27, 29, ((0.3, 1.4, 0, 0.9), (0.85, 2.1, 0, 0.75)), tilt=-0.1, look=16, grip=(None, 'fist'))
    hero('mira', 0.88, -0.27, -26, ((1.6, 0.6, 0.9, -0.5), (0.42, 1.22)), tilt=-0.15, look=-15, grip=('point', 'fist'))
    # Mira's clipboard.
    box((0.96, -0.67, 0.68), (0.29, 0.04, 0.35), TEA, turn=-0.45)
    box((0.95, -0.69, 0.68), (0.25, 0.014, 0.31), CREAM, turn=-0.45)
    box((0.95, -0.69, 0.82), (0.1, 0.025, 0.04), GOLD, turn=-0.45)


def roles():
    room()
    timber((0, 0.37, 0.96), (0.13, 0.87, 1.92), WOOD())
    for x in (-0.74, 0.74):
        timber((x, 0.74, 1.35), (0.89, 0.09, 0.32), WOOD())
        box((x, 0.68, 1.35), (0.82, 0.04, 0.25), CREAM)
    # The stove on Lev's side.
    stove(-1.02, 0.05)
    family_pot(-1.02, 0.03, HOB, 0.23)
    steam(-1.02, 0.11, HOB + 0.43, 0.32)
    hand = person_at('lev', -0.43, -0.33, -25, ((1.25, 0.9, 0.35, 0.2), REST), tilt=-0.04, look=-17, grip=('fist', None))[0]
    spoon((hand[0] + 0.05, hand[1], hand[2] + 0.07), (-0.93, -0.12, HOB + 0.3))
    # The dining table and the first place setting.
    table(1.18)
    cup(1.3, -0.34, 0.57, 0.08)
    left, right = person_at('mira', 0.44, -0.33, 25, ((0.6, 1.25), (0.6, 1.25)), tilt=-0.04, look=17, grip=('fist', 'fist'))
    mid = [(a + b) / 2 for a, b in zip(left, right)]
    cylinder((mid[0], mid[1] - 0.06, mid[2] + 0.02), 0.19, 0.022, WOOD_BROWN, bevel=0.008)
    cup_at(mid[0] - 0.07, mid[1] - 0.07, mid[2] + 0.085, 0.065)
    jar(mid[0] + 0.08, mid[1] - 0.05, mid[2] + 0.03, '#E6D4B9', 0.05, 0.1)


def savings():
    room()
    table()
    hand = person_at('lev', -0.79, -0.1, 21, (REST, (1.2, 1.2, 0.55, -0.2)), tilt=0.03, look=10, grip=(None, 'fist'))[1]
    cylinder((hand[0] + 0.02, hand[1] - 0.08, hand[2] + 0.04), 0.085, 0.03, GOLD, bevel=0.006, rotation=(1.3, 0.2, 0))
    hero('mira', 0.79, -0.1, -20, ((0.55, 1.75, 0.1, 0.8), (0.55, 1.75, 0.1, 0.8)), tilt=0.03, look=-10, grip=('fist', 'fist'))
    # A sign above the savings, with a clear face for the amount.
    for x, count in ((-0.19, 5), (0, 8), (0.19, 4)):
        for i in range(count):
            cylinder((x, -0.25, 0.59 + i * 0.035), 0.095, 0.034, GOLD, bevel=0.006)
    for x in (-0.29, 0.29):
        timber((x, -0.02, 0.81), (0.045, 0.045, 0.49), TIMBER())
    timber((0, -0.02, 1.13), (0.7, 0.09, 0.32), WOOD())
    box((0, -0.09, 1.13), (0.63, 0.04, 0.25), CREAM)
    # A crate of produce, a bill and a chair for the hall, on the foreground counter.
    timber((0, -1.41, 0.4), (2.8, 1.42, 0.1), WOOD())
    timber((-0.76, -0.98, 0.54), (0.57, 0.39, 0.18), TIMBER())
    for x, z, color in ((-0.91, 0.67, RED), (-0.76, 0.73, LEAVES[1]), (-0.61, 0.68, GOLD)):
        ball((x, -0.98, z), 0.107, color)
        ball((x, -0.98, z + 0.106), 0.055, LEAVES[0], scale=(1, 0.5, 0.27), rotation=(0, 0.5, 0))
    box((0, -1, 0.465), (0.57, 0.57, 0.03), CREAM)
    for y in (-0.79, -0.86):
        box((0, y, 0.485), (0.42, 0.024, 0.014), '#ABA597')
    for x in (0.62, 0.9):
        for y in (-1.1, -0.86):
            timber((x, y, 0.59), (0.046, 0.046, 0.28), TIMBER())
        timber((x, -0.86, 0.83), (0.046, 0.046, 0.26), TIMBER())
    timber((0.76, -0.98, 0.71), (0.35, 0.32, 0.055), WOOD())
    timber((0.76, -0.86, 0.94), (0.35, 0.05, 0.12), WOOD())


# --- shared pieces of the other strips

WOOD_BROWN = '#9A5A3A'


def put(build, x=0.0, y=0.0, z=0.0, scale=1.0, turn=0.0):
    """Builds a model around the origin and moves it as one."""
    before = set(bpy.data.objects)
    build()
    pivot = bpy.data.objects.new('put', None)
    bpy.context.collection.objects.link(pivot)
    for obj in set(bpy.data.objects) - before - {pivot}:
        if obj.parent is None:
            obj.parent = pivot
    pivot.location, pivot.scale, pivot.rotation_euler.z = (x, y, z), (scale,) * 3, turn
    return pivot


def dish(model, x, y, z, width=0.34):
    """A dish of the food sheet on a surface, turned to the reader."""
    put(model, x, y, z, width / 0.68, -math.pi / 4)


def lit(obj, color, strength):
    shader = obj.data.materials[0].node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = color
    shader.inputs['Emission Strength'].default_value = strength
    return obj


def person_at(name, x, y, turn, arms=(REST, REST), *, seated=False, tilt=-0.08, look=0, size=1.0, z=0.0, grip=(None, None)):
    """A hero() and where their left and right hands are."""
    before = set(bpy.data.objects)
    hero(name, x, y, turn, arms, seated=seated, tilt=tilt, look=look, grip=grip)
    pivot = next(obj for obj in set(bpy.data.objects) - before if obj.name.startswith('person'))
    pivot.scale, pivot.location.z = (1.05 * size,) * 3, z
    turned = Matrix.Rotation(math.radians(turn), 3, 'Z')
    return [tuple(turned @ Vector(pivot[hand]) * 1.05 * size + Vector((x, y, z))) for hand in ('left', 'right')]


def bricks(x0, x1, z0, z1):
    """A stretch of bare brick on the back wall."""
    high = 0.1
    for row in range(round((z1 - z0) / high)):
        x = x0 - (0.11 if row % 2 else 0)
        while x < x1 - 0.02:
            left, right = max(x, x0), min(x + 0.22, x1)
            if right - left > 0.04:
                box(((left + right) / 2, BACK, z0 + high * (row + 0.5)), (right - left - 0.014, 0.05, high - 0.014),
                    random.choice(('#A8503A', '#B86248', '#9C4632', '#C07050')), bevel=0.012, roughness=0.9)
            x += 0.22


def window(x, z, night=True, w=0.62, h=0.58):
    pane = box((x, 0.79, z), (w, 0.04, h), NIGHT if night else '#A9D3DC', bevel=0.004)
    if night:
        lit(ball((x + w * 0.2, 0.76, z + h * 0.2), 0.07, '#F4F0D8', scale=(1, 0.3, 1)), (1, 0.93, 0.7, 1), 0.7)
        for dx, dz in ((-0.3, 0.28), (-0.12, -0.02), (0.3, -0.18), (-0.33, -0.25)):
            lit(ball((x + dx * w, 0.76, z + dz * h), 0.012, CREAM), (1, 0.95, 0.8, 1), 1.0)
    else:
        lit(pane, (0.45, 0.7, 0.8, 1), 0.25)
        lit(ball((x + w * 0.22, 0.76, z + h * 0.22), 0.075, '#FFD86A', scale=(1, 0.3, 1)), (1, 0.75, 0.25, 1), 0.8)
    for side in (-1, 1):
        timber((x + side * w / 2, 0.76, z), (0.07, 0.1, h + 0.07), WOOD())
        timber((x, 0.76, z + side * h / 2), (w + 0.07, 0.1, 0.07), WOOD())
    timber((x, 0.755, z), (0.035, 0.05, h), WOOD(), 0.008)
    timber((x, 0.755, z), (w, 0.05, 0.035), WOOD(), 0.008)
    timber((x, 0.72, z - h / 2 - 0.05), (w + 0.18, 0.18, 0.05), WOOD())


def shelf(x, z, w=0.7):
    """The kitchen's open green cupboard."""
    put(lambda: shelves(BACK_WALL, x - w / 2, x + w / 2, z - 0.15, 1), y=BACK)


def cabinet(x, y, w, h=0.56, d=0.46):
    """A green cupboard under a red wooden top; returns the height of the top."""
    slab((x, y, 0.04), (w - 0.08, d - 0.08, 0.08), GREEN_DARK(), 0.01)
    slab((x, y, (h + 0.08) / 2), (w, d, h - 0.08), GREEN(), 0.02)
    count = max(1, round(w / 0.42))
    for i in range(count):
        door('y', (x - w / 2 + (i + 0.5) * w / count, y - d / 2 - 0.005), (h + 0.08) / 2, w / count - 0.05, h - 0.14)
    top(x - w / 2 - 0.03, x + w / 2 + 0.03, y - d / 2 - 0.03, y + d / 2 + 0.03, h + 0.045)
    return h + 0.063


def hanging_lamp(x, z):
    tube([(x, 0.45, 2.6), (x, 0.45, z + 0.12)], [0.008] * 2, '#4E2F1C')
    lathe([(z - 0.02, 0.17, 0.17), (z + 0.06, 0.13, 0.13), (z + 0.13, 0.04, 0.04)], '#3F6B6A', centre=(x, 0.45))
    lit(ball((x, 0.45, z - 0.02), 0.07, '#FFE2A0'), (1, 0.72, 0.3, 1), 2.0)
    light = bpy.data.lights.new('lamp', 'POINT')
    light.energy, light.color, light.shadow_soft_size = 9, (1, 0.66, 0.3), 0.1
    bulb = bpy.data.objects.new('lamp', light)
    bpy.context.collection.objects.link(bulb)
    bulb.location = (x, 0.3, z - 0.12)


def board(x, z, w, h, face=CREAM, rim=WOOD, y=0.76):
    """A framed board on the wall; lettering lies on its face."""
    timber((x, y + 0.01, z), (w, 0.06, h), rim(), 0.02)
    box((x, y - 0.025, z), (w - 0.09, 0.025, h - 0.09), face, bevel=0.005)
    return y - 0.04


def cup_at(x, y, z, r=0.07):
    cup(x, y, z - r * 0.7, r)


def saucer(x, y, z, r=0.11):
    cylinder((x, y, z + 0.008), r, 0.016, CREAM, bevel=0.007)
    cup(x, y, z + 0.016, r * 0.6)


def teapot(x, y, z):
    ball((x, y, z + 0.125), 0.14, GLASS, scale=(1, 1, 0.85))
    cylinder((x, y, z + 0.245), 0.08, 0.025, GOLD)
    ball((x, y, z + 0.275), 0.03, TEA)
    tube([(x + 0.11, y, z + 0.11), (x + 0.2, y, z + 0.18), (x + 0.21, y, z + 0.27)], [0.045, 0.035, 0.022], GLASS)
    tube([(x - 0.12, y, z + 0.08), (x - 0.22, y, z + 0.13), (x - 0.2, y, z + 0.21), (x - 0.11, y, z + 0.2)], [0.018] * 4, TEA)


def paper(x, y, z, w, h, turn=0.0, lines=4):
    box((x, y, z), (w, 0.016, h), CREAM, bevel=0.004, turn=turn)
    for i in range(lines):
        box((x, y - 0.012, z + h * (0.3 - i * 0.6 / max(1, lines - 1))), (w * 0.7, 0.006, 0.014), '#8D9A98', bevel=0.001, turn=turn)


def pencil(hand, tip):
    tube([hand, tip], [0.018, 0.018], '#EDB03C', 0.5)
    ball(tip, 0.02, '#3B2E28')


def spoon(hand, tip):
    tube([hand, tip], [0.018, 0.016], '#B98552')
    ball(tip, 0.045, '#B98552', scale=(1, 0.7, 1.15))


def tomato(x, y, z, r=0.1):
    ball((x, y, z), r, '#D63A28', scale=(1, 0.8, 0.92))
    for i in range(5):
        a = i / 5 * math.tau
        ball((x + math.cos(a) * r * 0.35, y - r * 0.55, z + r * 0.7 + math.sin(a) * r * 0.18), r * 0.3, LEAVES[0], scale=(1, 0.5, 0.45))


def cheese(x, y, z, size=0.22):
    s = size
    corners = [(x - s * 0.6, y, z - s * 0.4), (x + s * 0.6, y, z - s * 0.4), (x + s * 0.6, y, z + s * 0.45),
               (x - s * 0.6, y, z - s * 0.4 + 0.001)]
    verts = corners + [(a, b + 0.1, c) for a, b, c in corners]
    faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    wedge = mesh('cheese', verts, faces, '#FFC52F')
    for polygon in wedge.data.polygons:
        polygon.use_smooth = False
    for dx, dz, r in ((0.25, -0.1, 0.11), (0.38, 0.2, 0.07), (-0.05, -0.22, 0.07)):
        ball((x + dx * s, y - 0.005, z + dz * s), r * s, '#D9971C', scale=(1, 0.3, 1))


def arrow(x0, x1, y, z, color=TEA):
    box(((x0 + x1) / 2 - 0.03, y, z), (x1 - x0 - 0.06, 0.025, 0.045), color, bevel=0.01)
    head = mesh('arrow', [(x1 - 0.11, y, z + 0.09), (x1 - 0.11, y, z - 0.09), (x1, y, z)], [(0, 1, 2)], color, thickness=0.03)
    for polygon in head.data.polygons:
        polygon.use_smooth = False


def check(x, y, z, size=0.05):
    tube([(x - size, y, z + size * 0.1), (x - size * 0.25, y, z - size * 0.7), (x + size, y, z + size * 0.8)], [0.017] * 3, '#2F7D4F')


def plates(x, y, z, count, r=0.15):
    for i in range(count):
        cylinder((x, y, z + 0.015 + i * 0.033), r - 0.012 * (i % 2), 0.028, CREAM, bevel=0.01)
        ring((x, y, z + 0.029 + i * 0.033), r * 0.66 - 0.012 * (i % 2), 0.006, '#6F8FA6', metallic=0)


def coins(x, y, z, count):
    for i in range(count):
        cylinder((x, y, z + 0.015 + i * 0.03), 0.075, 0.028, GOLD, bevel=0.006)


def stove(x, y=0.05):
    """The game's stone cooker, its top at HOB."""
    put(lambda: cooker(GOLD), x, y, 0, HOB / 0.668)


def open_book(x, y, z, w=0.62, lean=0.85):
    """Lies on a top, its far edge lifted towards the reader."""
    def build():
        box((0, 0, 0), (w + 0.05, 0.4, 0.028), '#9C3A2C', bevel=0.01)
        for side in (-1, 1):
            box((side * w / 4, 0, 0.026), (w / 2 - 0.012, 0.36, 0.028), '#FBF3DF', bevel=0.01)
            for i in range(4):
                box((side * w / 4, 0.11 - i * 0.07, 0.043), (w * 0.34, 0.016, 0.004), '#8D9A98', bevel=0.001)
        tube([(0, -0.18, 0.047), (0.01, -0.27, 0.0)], [0.012] * 2, GOLD)
    put(build, x, y, z).rotation_euler.x = lean


def doorway(x):
    """An open door in the back wall."""
    lit(box((x, 0.79, 0.77), (0.72, 0.04, 1.54), '#BFE0E6', bevel=0.004), (0.55, 0.75, 0.85, 1), 0.3)
    timber((x, 0.7, 0.01), (0.66, 0.22, 0.03), STONE(), 0.008)
    for side in (-1, 1):
        timber((x + side * 0.4, 0.75, 0.8), (0.09, 0.12, 1.6), WOOD())
    timber((x, 0.75, 1.6), (0.9, 0.12, 0.09), WOOD())
    timber((x - 0.52, 0.52, 0.77), (0.07, 0.58, 1.5), TIMBER())
    ball((x - 0.47, 0.3, 0.72), 0.035, GOLD)


# --- the other strips; each returns its words and where their middles are

def first_evening_1():
    room()
    bricks(-1.9, -1.0, 0.24, 1.9)
    window(0.02, 1.12)
    put(family_photos, 0.63, BACK, 0.05, 0.85)
    shelf(1.25, 1.3, 0.4)
    hanging_lamp(-0.62, 1.47)
    table(0.02)
    teapot(-0.14, -0.3, 0.57)
    saucer(0.24, -0.42, 0.57)
    saucer(-0.36, -0.5, 0.57, 0.09)
    hero('lev', -0.93, -0.22, 34, ((0.35, 0.5), (0.3, 0.75)), seated=True, tilt=0.12, look=-6)
    left, right = person_at('mira', 0.98, -0.2, -30, ((0.8, 1.25, 0.1, 0.2), (0.8, 1.25, 0.1, 0.2)), tilt=-0.08, look=-10,
                            grip=('fist', 'fist'))
    mid = [(a + b) / 2 for a, b in zip(left, right)]
    paper(mid[0], mid[1] - 0.08, mid[2] + 0.12, 0.34, 0.4, -0.4)


def first_evening_2():
    room()
    window(-1.33, 1.18, w=0.46)
    face = board(0.22, 1.14, 1.2, 0.95)
    box((0.22, face - 0.012, 1.615), (0.16, 0.05, 0.06), GOLD, bevel=0.015)
    top = cabinet(0.22, 0.44, 0.9, 0.4, 0.34)
    for x, color in ((-0.06, '#D63A28'), (0.08, '#7FA746'), (0.2, '#E9A23B')):
        ball((x, 0.42, top + 0.13), 0.085, color)
    timber((0.07, 0.42, top + 0.055), (0.46, 0.27, 0.11), WOOD())
    jar(0.52, 0.42, top, '#E6D4B9', 0.07, 0.13)
    shelf(1.3, 1.36, 0.46)
    tub(1.5, 0.45, '#E2533B')
    hanging_lamp(-0.72, 1.62)
    _, hand = person_at('lev', -0.92, -0.2, 26, (REST, (0.7, 1.35)), tilt=-0.1, look=6, grip=(None, 'fist'))
    cup_at(hand[0], hand[1] - 0.07, hand[2] + 0.03, 0.085)
    _, hand = person_at('mira', 1.08, -0.12, -70, (REST, (1.9, 0.35)), tilt=-0.1, look=30, grip=(None, 'fist'))
    pencil(hand, (hand[0] - 0.24, hand[1] + 0.14, hand[2] + 0.18))
    return [('ПЛАН', 0.22, face, 1.45), ('1. Чай', 0.22, face, 1.24), ('2. Продукти', 0.22, face, 1.05), ('3. Покупки', 0.22, face, 0.86)]


def first_helper_1():
    room()
    doorway(0.02)
    shelf(-1.2, 1.22, 0.62)
    put(family_photos, 1.22, BACK, 0.02, 0.85)
    cylinder((0.02, 0.33, 0.012), 0.36, 0.02, '#B4503C')
    tub(1.45, 0.42, '#F3C04B')
    left, right = person_at('helper', 0.02, 0.0, 6, ((0.55, 1.05), (0.55, 1.05)), tilt=-0.2, grip=('fist', 'fist'))
    plates((left[0] + right[0]) / 2, (left[1] + right[1]) / 2 - 0.05, left[2], 4, 0.15)
    tube([(0.62, 0.66, 0.2), (0.52, 0.76, 1.1)], [0.022] * 2, '#B98552')
    box((0.63, 0.64, 0.12), (0.24, 0.1, 0.16), '#D9A441', bevel=0.04)
    hero('lev', -0.92, -0.22, 34, (REST, (0.9, 1.7, 1.0, -0.2)), tilt=-0.08, look=10, grip=(None, 'open'))
    hero('mira', 0.94, -0.22, -34, ((0.9, 0.6, 0.5, -0.5), REST), tilt=-0.08, look=-10, grip=('open', None))


def first_helper_2():
    room()
    for x in [i * 0.19 for i in range(-9, 10)]:
        for z in (0.66, 0.85):
            box((x, BACK, z), (0.175, 0.025, 0.175), '#DCE9E2', bevel=0.006)
    face = board(0.3, 1.34, 0.86, 0.5)
    top = cabinet(-0.22, -0.05, 1.28, 0.52, 0.5)
    box((-0.47, -0.08, top + 0.04), (0.54, 0.36, 0.09), '#F4F1E8', bevel=0.035)
    box((-0.47, -0.08, top + 0.087), (0.44, 0.27, 0.01), '#A9D6E2', bevel=0.004)
    tube([(-0.47, 0.14, top), (-0.47, 0.14, top + 0.27), (-0.47, 0.03, top + 0.31), (-0.47, -0.02, top + 0.22)], [0.022] * 4, '#8C979C')
    for x, y, r in ((-0.63, -0.12, 0.055), (-0.55, -0.17, 0.045), (-0.34, -0.06, 0.05), (-0.42, -0.14, 0.036)):
        ball((x, y, top + 0.11), r, '#FFFFFF')
    plates(0.05, -0.08, top, 6)
    left, right = person_at('helper', -1.14, -0.3, 40, ((1.05, 0.7), (1.05, 0.7)), tilt=-0.1, look=-4, grip=('fist', 'fist'))
    plate = [(a + b) / 2 for a, b in zip(left, right)]
    cylinder((plate[0] + 0.04, plate[1] - 0.04, plate[2] + 0.04), 0.14, 0.022, CREAM, bevel=0.01, rotation=(1.15, 0, 0.6))
    coins(0.3, -0.18, top, 4)
    left, _ = person_at('mira', 1.05, -0.2, -32, ((0.8, 1.0, 0.25, 0), (0.15, 0.6)), tilt=-0.1, look=-12, grip=('fist', None))
    paper(left[0] - 0.02, left[1] - 0.07, left[2] + 0.1, 0.26, 0.34, -0.4)
    return [('120 ₴', 0.3, face, 1.43), ('за зміну', 0.3, face, 1.23)]


def first_dish_1():
    room()
    bricks(-1.9, -0.82, 0.24, 1.9)
    window(-0.45, 1.18, w=0.46)
    face = board(0.62, 1.2, 1.18, 0.62)
    tomato(0.28, face - 0.03, 1.2, 0.13)
    arrow(0.49, 0.76, face - 0.02, 1.2)
    cheese(0.98, face - 0.04, 1.2, 0.25)
    stove(0.32)
    family_pot(0.32, 0.0, HOB, 0.23)
    steam(0.32, 0.08, HOB + 0.43, 0.3)
    shelf(-1.3, 1.22, 0.5)
    hand = person_at('lev', -0.55, -0.34, 24, ((0.25, 0.5), (1.25, 1.5, 0, 0.3)), tilt=-0.02, look=-6, grip=(None, 'fist'))[1]
    spoon((hand[0] + 0.04, hand[1] - 0.06, hand[2] - 0.03), (-0.45, -0.62, 0.95))
    top = cabinet(1.2, -0.12, 0.62, 0.5, 0.44)
    tomato(1.02, -0.18, top + 0.075, 0.08)
    cheese(1.34, -0.24, top + 0.065, 0.17)
    jar(1.3, 0.02, top, '#7FA746', 0.065, 0.16)


def first_dish_2():
    room()
    bricks(0.95, 1.9, 0.24, 1.9)
    face = board(0.0, 1.42, 1.68, 0.34)
    put(family_photos, -1.28, BACK, 0.2, 0.75)
    table(0.12)
    open_book(0.12, -0.42, 0.65, 0.66, 0.62)
    hand = person_at('mira', 0.12, 0.2, 0, ((0.95, 0.55), (1.45, 0.75)), tilt=-0.02, grip=(None, 'fist'))[1]
    pencil((hand[0] + 0.07, hand[1] - 0.12, hand[2] + 0.08), (0.27, -0.5, 0.74))
    saucer(-0.31, -0.45, 0.57, 0.09)
    jar(0.55, -0.2, 0.57, '#C9523C', 0.06, 0.13)
    hero('lev', -0.97, -0.2, 34, (REST, (1.35, 0.25, 0.3, -0.15)), tilt=-0.02, look=12, grip=(None, 'point'))
    tub(1.3, 0.2, '#E2533B')
    return [('СІМЕЙНА КНИГА', 0.0, face, 1.42)]


def first_dish_3():
    room()
    shelf(-1.18, 1.3, 0.6)
    shelf(1.3, 1.3, 0.46)
    face = board(0.0, 1.06, 1.12, 1.12, '#2F4A42')
    for z, w in ((1.24, 0.66), (1.08, 0.52), (0.92, 0.7)):
        box((-0.46 + w / 2, face - 0.004, z), (w, 0.008, 0.022), '#BFD0C8', bevel=0.002)
        ball((0.4, face - 0.004, z), 0.022, '#BFD0C8')
    box((0, face - 0.03, 0.49), (1.16, 0.09, 0.04), '#A65336')
    box((-0.2, face - 0.05, 0.525), (0.14, 0.03, 0.025), CREAM, bevel=0.008)
    hand = person_at('mira', 0.92, -0.2, -52, (REST, (1.35, 0.55)), tilt=-0.1, look=28, grip=(None, 'fist'))[1]
    pencil(hand, (hand[0] - 0.24, hand[1] + 0.2, hand[2] + 0.04))
    hand = person_at('lev', -0.96, -0.22, 30, (REST, (1.3, 1.5, 0.6, -0.1)), tilt=-0.1, look=10, grip=(None, 'fist'))[1]
    cup_at(hand[0], hand[1] - 0.07, hand[2] + 0.04, 0.09)
    return [('МЕНЮ', 0.0, face, 1.47), ('+ наша!', 0.0, face, 0.7)]


def first_week_1():
    room()
    face = board(-0.06, 1.34, 1.24, 0.66)
    box((-0.06, face - 0.006, 1.52), (1.13, 0.014, 0.2), '#B4503C', bevel=0.003)
    for i in range(7):
        x = -0.54 + i * 0.16
        box((x, face - 0.008, 1.22), (0.13, 0.012, 0.22), '#EFE3C8', bevel=0.006)
        check(x, face - 0.03, 1.22)
    table(0.0)
    paper(-0.02, -0.36, 0.72, 0.24, 0.27, lines=3)
    saucer(0.3, -0.44, 0.57, 0.09)
    hand = person_at('lev', -0.93, -0.22, 30, (REST, (1.25, 1.5, 0.5, -0.1)), tilt=0.0, look=14, grip=(None, 'fist'))[1]
    spoon((hand[0], hand[1] - 0.04, hand[2]), (hand[0] + 0.16, hand[1] - 0.08, hand[2] + 0.22))
    left, right = person_at('mira', 0.92, -0.18, -18, ((1.35, 0.85), (1.35, 0.85)), tilt=-0.06, look=-6, grip=('fist', 'fist'))
    mid = [(a + b) / 2 for a, b in zip(left, right)]
    # The long sheet runs from her hands to the floor and curls towards the reader.
    drop = mid[2] + 0.08
    paper(mid[0], mid[1] - 0.09, drop / 2 + 0.02, 0.36, drop, -0.2, lines=13)
    cylinder((mid[0], mid[1] - 0.17, 0.045), 0.045, 0.38, CREAM, rotation=(0, math.pi / 2, -0.2))
    return [('ТИЖДЕНЬ', -0.06, face - 0.02, 1.52)]


def first_week_2():
    room()
    words = []
    for x, name in ((-0.84, 'КОМАНДА'), (0.84, 'РЕЦЕПТ')):
        face = board(x, 1.31, 1.5, 1.18)
        words += [(name, x, face, 1.785), ('Герої →', x, face, 1.045), (None, x, face, 0.86)]
    words[2], words[5] = ('Персонал', *words[2][1:]), ('Лабораторія', *words[5][1:])
    # Two more pairs of hands on one side, the family's book on the other.
    for x, name, turn, arms in ((-1.1, 'helper', 14, (REST, (2.4, 0.6))), (-0.6, 'waiter', -14, ((0.75, 1.3), REST))):
        person_at(name, x, 0.64, turn, arms, size=0.31, z=1.248)
    timber((-0.84, 0.68, 1.23), (1.0, 0.1, 0.035), TIMBER(), 0.008)
    open_book(0.72, 0.64, 1.47, 0.6, 1.45)
    tomato(0.6, 0.55, 1.5, 0.065)
    family_pot(1.18, 0.67, 1.248, 0.13)
    timber((0.84, 0.68, 1.23), (1.0, 0.1, 0.035), TIMBER(), 0.008)
    timber((0, 0.72, 0.9), (0.075, 0.12, 1.8), WOOD())
    ball((0, 0.66, 1.82), 0.07, GOLD)
    person_at('mira', -0.34, -0.5, 30, ((2.6, 0.25, 0.8, -0.2), REST), tilt=-0.12, look=-16, size=0.86, grip=('point', None))
    person_at('lev', 0.34, -0.5, -30, (REST, (2.6, 0.25, 0.8, -0.2)), tilt=-0.12, look=16, size=0.86, grip=(None, 'point'))
    return words


def street(night):
    """The bistro's front with the sky round it and an open door in place of the middle panes."""
    front()
    timber((0, 1.5, 1.6), (9, 0.1, 3.6), material(NIGHT if night else '#B5DCE6', 0.9), 0.0)
    timber((0, -1.2, -0.2), (9, 5.4, 0.2), STONE())
    if night:
        lit(ball((1.86, 1.4, 1.98), 0.11, '#F4F0D8', scale=(1, 0.3, 1)), (1, 0.93, 0.7, 1), 0.8)
        for x, z in ((-1.95, 1.9), (-1.7, 1.35), (1.75, 1.5), (-2.05, 0.9), (2.05, 1.1), (-0.9, 2.45), (1.0, 2.4)):
            lit(ball((x, 1.42, z), 0.018, CREAM), (1, 0.95, 0.8, 1), 1.2)
    for x in (-0.68, 0.68):
        pane = box((x, 0.958, 1.12), (0.62, 0.006, 1.27), '#FFD27A' if night else '#86B9C2', bevel=0.001)
        lit(pane, (1, 0.62, 0.22, 1), 0.55 if night else 0.06)
    inside = box((0, 0.955, 0.86), (0.66, 0.01, 1.7), '#FFE0A0', bevel=0.001)
    lit(inside, (1, 0.68, 0.28, 1), 0.7 if night else 0.3)
    for x in (-0.36, 0.36):
        timber((x, 0.9, 0.86), (0.09, 0.12, 1.72), WOOD())
    timber((0, 0.9, 1.72), (0.81, 0.12, 0.08), WOOD())
    timber((0, 0.85, 0.02), (0.7, 0.3, 0.06), STONE(), 0.012)


def hung_sign(x, y, z, w, h):
    for dx in (-w * 0.32, w * 0.32):
        tube([(x + dx, y, z), (x + dx, y + 0.02, z + h / 2 + 0.3)], [0.009] * 2, TEA)
    timber((x, y, z), (w, 0.06, h), WOOD(), 0.02)
    box((x, y - 0.035, z), (w - 0.08, 0.02, h - 0.075), CREAM, bevel=0.004)
    return y - 0.05


def first_week_3():
    street(True)
    face = hung_sign(0, 0.28, 1.57, 1.9, 0.36)
    tub(-1.48, 0.4, '#E2533B')
    tub(1.48, 0.4, '#F3C04B')
    hand = person_at('lev', -0.52, -0.22, 14, (REST, (1.5, 0.45, 0.85, -0.45)), tilt=-0.14, look=10, grip=(None, 'fist'))[1]
    cup_at(hand[0] + 0.02, hand[1] - 0.06, hand[2] + 0.05, 0.085)
    hand = person_at('mira', 0.52, -0.22, -14, ((1.5, 0.45, 0.85, -0.45), REST), tilt=-0.14, look=-10, grip=('fist', None))[0]
    cup_at(hand[0] - 0.02, hand[1] - 0.06, hand[2] + 0.05, 0.085)
    return [('Маленьке бістро', 0, face, 1.57)]


def first_month_1():
    street(False)
    face = hung_sign(0, 0.28, 1.62, 0.98, 0.33)
    tub(-1.6, 0.45, '#E2533B')
    tub(1.72, 0.45, '#F3C04B')
    hero('mira', -0.42, 0.28, 32, ((0.1, 0.5), (1.15, 0.45, 0.7, -0.55)), tilt=-0.14, look=14, grip=(None, 'open'))
    hero('lev', -1.08, -0.18, 40, (REST, (1.0, 1.1)), tilt=-0.14, look=8)
    hero('grandma-1', 0.34, -0.3, -52, ((0.9, 1.8, 1.0, -0.25), REST), tilt=-0.14, look=12, grip=('open', None))
    hero('student-1', 0.88, -0.02, -55, (REST, (0.5, 0.9)), tilt=-0.14, look=6)
    hero('office-1', 1.42, -0.2, -48, (REST, REST), tilt=-0.14, look=10)
    return [('БІСТРО', 0, face, 1.62)]


def first_month_2():
    room()
    bricks(-1.9, -0.4, 0.24, 1.9)
    window(0.2, 1.22, night=False, w=0.56, h=0.5)
    shelf(-0.98, 1.36, 0.74)
    face = board(1.08, 1.37, 0.94, 0.32)
    stove(-1.12, 0.1)
    family_pot(-1.12, 0.08, HOB, 0.22)
    steam(-1.12, 0.14, HOB + 0.41, 0.3)
    hand = person_at('lev', -0.52, -0.34, -30, ((0.95, 0.9), (0.1, 0.5)), tilt=-0.06, look=-10, grip=('fist', None))[0]
    spoon((hand[0] + 0.02, hand[1] - 0.03, hand[2]), (-1.06, -0.06, HOB + 0.27))
    hero('grandma-1', 0.18, 0.34, 8, ((0.9, 0.9), (0.9, 0.9)), seated=True, tilt=-0.1, look=-8)
    cylinder((0.2, -0.02, 0.46), 0.3, 0.05, '#A65336')
    cylinder((0.2, -0.02, 0.22), 0.05, 0.44, TEA)
    dish(pasta, 0.2, -0.08, 0.485, 0.32)
    top = cabinet(1.06, -0.22, 0.78, 0.5, 0.44)
    open_book(0.94, -0.28, top + 0.09, 0.48, 0.5)
    hands = person_at('mira', 1.12, 0.2, -10, ((0.9, 0.7), (0.9, 0.7)), tilt=-0.08, look=-8, grip=('fist', 'fist'))
    pencil(hands[0], (0.98, -0.2, top + 0.15))
    coins(1.36, -0.3, top, 3)
    return [('РАХУНКИ', 1.08, face, 1.37)]


def first_month_3():
    room()
    bricks(-1.9, -1.02, 0.24, 1.9)
    bricks(1.02, 1.9, 0.24, 1.9)
    window(0.0, 1.14)
    put(garland, 0, BACK, -0.02, 0.62).location.z = 0.6
    hanging_lamp(-0.62, 1.66)
    table(0.0)
    teapot(0.02, -0.26, 0.57)
    saucer(-0.34, -0.46, 0.57)
    saucer(0.34, -0.46, 0.57)
    dish(pancakes, 0.0, -0.54, 0.57, 0.3)
    hand = person_at('lev', -0.88, -0.24, 38, (REST, (1.35, 1.2, 0.5, -0.2)), seated=True, tilt=-0.02, look=10,
                     grip=(None, 'fist'))[1]
    cup_at(hand[0] + 0.02, hand[1] - 0.06, hand[2] + 0.05, 0.08)
    hand = person_at('mira', 0.88, -0.24, -38, ((1.35, 1.2, 0.5, -0.2), REST), seated=True, tilt=-0.02, look=-10,
                     grip=('fist', None))[0]
    cup_at(hand[0] - 0.02, hand[1] - 0.06, hand[2] + 0.05, 0.08)
    tub(1.48, 0.45, '#F3C04B')


# name: set, turn towards the camera, units across, point in the middle of the frame
PANELS = {
    'intro-1': (retirement, 45, 2.55, (0.09, 0, 0.74)),
    'intro-2': (vacancy, 45, 3.4, (0, 0, 1.04)),
    'intro-3': (roles, 45, 3.1, (0, 0, 0.81)),
    'intro-4': (savings, 45, 2.74, (0, 0, 0.61)),
    'first-evening-1': (first_evening_1, 45, 3.0, (0, 0, 0.86)),
    'first-evening-2': (first_evening_2, 45, 3.2, (0, 0, 0.9)),
    'first-helper-1': (first_helper_1, 45, 3.2, (0, 0, 0.9)),
    'first-helper-2': (first_helper_2, 45, 3.1, (0, 0, 0.88)),
    'first-dish-1': (first_dish_1, 45, 3.1, (0, 0, 0.88)),
    'first-dish-2': (first_dish_2, 45, 3.1, (0, 0, 0.86)),
    'first-dish-3': (first_dish_3, 45, 3.1, (0, 0, 0.92)),
    'first-week-1': (first_week_1, 45, 3.1, (0, 0, 0.9)),
    'first-week-2': (first_week_2, 45, 3.4, (0, 0, 1.03)),
    'first-week-3': (first_week_3, 45, 3.7, (0, 0, 1.03)),
    'first-month-1': (first_month_1, 45, 3.9, (0, 0, 1.03)),
    'first-month-2': (first_month_2, 45, 3.15, (0, 0, 0.9)),
    'first-month-3': (first_month_3, 45, 3.0, (0, 0, 0.86)),
}


def place(span, aim, x, y, z):
    """Where a point of the set lands on the page's 320×224 grid, for an aim on the middle line."""
    unit = 320 / span
    return round(160 + x * unit), round(112 - ((z - aim) * math.cos(math.radians(30)) + y / 2) * unit)


def lettered(scene, span, aim):
    def build():
        for words, x, y, z in scene() or ():
            print(f'letter {scene.__name__} {words} {place(span, aim, x, y, z)}', flush=True)

    return build


if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    for name in [name for name in names if name != 'draft'] or PANELS:
        scene, turn, span, aim = PANELS[name]
        light = dict(view='Standard', exposure=-0.5 if name == 'first-week-3' else -0.12)
        render(name, 'draft' in names, (lettered(scene, span, aim[2]), turn, span, (960, 672), aim, light))
