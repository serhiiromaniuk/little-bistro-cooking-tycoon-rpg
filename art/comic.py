"""Render the intro with the title's cast, set and materials.

/snap/blender/current/blender -b -P art/comic.py -- intro-1 intro-2 intro-3 intro-4
Omit the names for all panels, or add draft for half-size previews. Pack with python3 art/pack.py --comic.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from title import (CREAM, GOLD, LEAVES, OUT, RED, STONE, TIMBER, WALL, WOOD, ball, box, cylinder,
                   family_pot, front, glow, hero, lathe, render, ring, steam, table, timber, tub, tube)

GLASS = '#3C5F66'
TEA = '#8E4A2C'
REST = (0.05, 0.4)


def room():
    timber((0, -1, -0.1), (8, 6, 0.2), STONE())
    for x in range(-4, 5):
        box((x * 0.7, -1, 0.001), (0.014, 6, 0.004), '#ABA597', bevel=0)
    for y in (-1.65, -1, -0.35, 0.3):
        box((0, y, 0.001), (8, 0.014, 0.004), '#ABA597', bevel=0)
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
    hero('lev', 0, 0, 0, ((0.35, 0.65), (0.86, 1.48)), seated=True, tilt=-0.12, look=12)
    cup(0.35, -0.32, 0.52, 0.09)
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
    hero('lev', -0.88, -0.27, 29, (REST, (0.48, 1.1)), tilt=-0.1, look=16)
    hero('mira', 0.88, -0.27, -26, ((1.45, 1.32), (0.42, 1.22)), tilt=-0.15, look=-15)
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
    timber((-1.02, 0.05, 0.29), (0.72, 0.66, 0.58), STONE())
    box((-1.02, 0.05, 0.595), (0.77, 0.69, 0.06), GLASS)
    box((-1.02, -0.29, 0.23), (0.52, 0.04, 0.34), GLASS)
    box((-1.02, -0.32, 0.33), (0.42, 0.05, 0.035), TEA)
    for dx in (-0.23, 0, 0.23):
        cylinder((-1.02 + dx, -0.29, 0.49), 0.043, 0.06, GOLD, rotation=(1.57, 0, 0))
    family_pot(-1.02, 0, 0.625, 0.23)
    steam(-1.02, 0.08, 1.05, 0.32)
    hero('lev', -0.43, -0.33, -25, ((0.67, 1.2), REST), tilt=-0.04, look=-17)
    # The dining table and the first place setting.
    table(1.18)
    cup(1, -0.34, 0.57, 0.08)
    hero('mira', 0.44, -0.33, 25, (REST, (0.72, 1.2)), tilt=-0.04, look=17)


def savings():
    room()
    table()
    hero('lev', -0.79, -0.1, 21, (REST, (0.68, 1.24)), tilt=0.03, look=10)
    hero('mira', 0.79, -0.1, -20, ((0.68, 1.24), REST), tilt=0.03, look=-10)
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


PANELS = {
    'intro-1': (retirement, 45, 2.55, (0.09, 0, 0.74)),
    'intro-2': (vacancy, 45, 3.4, (0, 0, 1.04)),
    'intro-3': (roles, 45, 3.1, (0, 0, 0.81)),
    'intro-4': (savings, 45, 2.74, (0, 0, 0.61)),
}

if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    for name in [name for name in names if name != 'draft'] or PANELS:
        scene, turn, span, aim = PANELS[name]
        render(name, 'draft' in names, (scene, turn, span, (960, 672), aim, dict(view='Standard', exposure=-0.12)))
