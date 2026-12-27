"""The floors and walls behind the stations, in the game's own projection. The hall's floor and the walls are
left pale so that the game can tint them with the colours the player chose."""
import math
import random

from corner import BEAM, GREEN, IRON, glow, jar, photo, slab
from render import ball, box, cylinder, ring

WALL = 1.58  # 62 px


def walls(depth):
    plaster = lambda: photo('plaster-pale', 'painted_plaster_wall', '#FFF8E4', 1.85, 0.35, 1.0, 0.12, True)
    slab((6.0, 0.11, WALL / 2 - 0.1), (12.0, 0.22, WALL + 0.2), plaster(), 0.012)
    slab((-0.11, -depth / 2, WALL / 2 - 0.1), (0.22, depth, WALL + 0.2), plaster(), 0.012)
    # Caps, skirting and posts of timber.
    slab((5.92, 0.11, WALL + 0.03), (12.36, 0.3, 0.07), BEAM(), 0.015)
    slab((-0.11, -depth / 2 - 0.045, WALL + 0.03), (0.3, depth + 0.01, 0.07), BEAM(), 0.015)
    slab((6.0, -0.02, 0.06), (12.0, 0.05, 0.14), BEAM(), 0.01)
    slab((0.02, -depth / 2, 0.06), (0.05, depth, 0.14), BEAM(), 0.01)
    for x in (0.06, 6.0, 11.94):
        slab((x, -0.02, WALL / 2), (0.14, 0.07, WALL), BEAM(), 0.012)


def kitchen_dressing():
    """Things on the kitchen's walls, above everything the game draws there."""
    for x0 in (0.5, 4.75):
        slab((x0 + 0.5, -0.07, 1.12), (1.1, 0.16, 0.045), GREEN(), 0.012)
        for i, color in enumerate(('#C94532', '#E6D4B9', '#D9A441', '#6E8F4A', '#B4502F')):
            jar(x0 + 0.12 + i * 0.19, -0.08, 1.14, color, 0.06, 0.15)
    for y in (-0.7, -1.5):
        slab((0.06, y, 1.33), (0.04, 0.55, 0.05), IRON(), 0.01)
        for dy, r in ((-0.15, 0.12), (0.16, 0.16)):
            cylinder((0.07, y + dy, 1.0), r, 0.04, '#3A4246', metallic=0.7, rotation=(0, math.pi / 2, 0))
            box((0.07, y + dy, 1.0 + r + 0.08), (0.02, 0.035, 0.17), '#23282B', bevel=0.006, metallic=0.6)
    cylinder((0.06, -3.1, 1.15), 0.24, 0.05, '#6B4026', rotation=(0, math.pi / 2, 0))
    cylinder((0.09, -3.1, 1.15), 0.2, 0.02, '#FFF8EB', rotation=(0, math.pi / 2, 0))
    box((0.11, -3.1, 1.2), (0.012, 0.02, 0.12), '#23282B', bevel=0.003)
    box((0.11, -3.05, 1.15), (0.012, 0.11, 0.02), '#23282B', bevel=0.003)


def floor(depth):
    random.seed(11)
    grout = photo('kitchen-grout', 'painted_plaster_wall', '#B9B8A8', 1.3, 0.8, 1.0, 0.1, True)
    slab((3.0, -4.0, -0.14), (6.0, 8.0, 0.24), grout, 0.008)
    marble = photo('floor', 'marble_01', '#F2F6E8', 2.55, 0.3, 0.22, 0.10, True)
    for x in range(6):
        for y in range(8):
            shade = photo('floor-shade', 'marble_01', '#E4EBDC', 2.4, 0.3, 0.22, 0.10, True)
            slab((x + 0.5, -y - 0.5, -0.02), (0.975, 0.975, 0.04), marble if (x + y) % 2 else shade, 0.008)
    # The hall: boards along grid x, pale until the game tints them.
    slab((9.0, -depth / 2, -0.14), (6.0, depth, 0.24), photo('gap', 'wood_table_001', '#B5A48C', 7.0, 0.7, 1.0, 0.1, True), 0.008)
    boards = [photo(f'hall{i}', 'wood_table_001', tint, gain, 0.6 + i * 0.07, 1.0, 0.25, True) for i, (tint, gain) in enumerate(
        (('#FFFAF0', 19), ('#F6EEDF', 18), ('#FFFDF6', 20)))]
    for row in range(depth * 3):
        x = 6.0 - random.uniform(0, 1.2)
        while x < 12:
            length = random.uniform(1.3, 2.3)
            a, b = max(x, 6.0), min(x + length, 12.0)
            if b - a > 0.02:
                slab(((a + b) / 2, -(row + 0.5) / 3, -0.02), (b - a - 0.012, 1 / 3 - 0.012, 0.04), random.choice(boards), 0.005)
            x += length


def room(depth):
    floor(depth)
    walls(depth)
    kitchen_dressing()
    glow(9.5, -0.45, 1.2, 12)


def terrace(closed):
    """The deck beyond the hall's right wall: grid x 12..15, y 3..8."""
    tone = ('#9A9690', 3.2) if closed else ('#E2AE74', 4.2)
    wood = photo('deck', 'wood_table_001', tone[0], tone[1], 0.7, 0.5 if closed else 1.0, 0.3, True)
    for i in range(15):
        slab((13.5, -3 - (i + 0.5) / 3, -0.05), (3.0, 1 / 3 - 0.015, 0.1), wood, 0.008)
    rail = [(12.0, -3.05), (14.95, -3.05), (14.95, -7.95), (12.0, -7.95)]
    for (x0, y0), (x1, y1) in zip(rail, rail[1:]):
        count = round(max(abs(x1 - x0), abs(y1 - y0)))
        for i in range(count + 1):
            box((x0 + (x1 - x0) * i / count, y0 + (y1 - y0) * i / count, 0.17), (0.07, 0.07, 0.34), '#6B4A2F', bevel=0.012)
        slab(((x0 + x1) / 2, (y0 + y1) / 2, 0.34), (abs(x1 - x0) + 0.08, abs(y1 - y0) + 0.08, 0.05), BEAM(), 0.012)
    for x, y in ((14.65, -3.35), (14.65, -7.65)):
        cylinder((x, y, 0.14), 0.16, 0.28, '#B4583A', bevel=0.05)
        for _ in range(30):
            ball((x + random.uniform(-.14, .14), y + random.uniform(-.14, .14), 0.32 + random.uniform(0, 0.18)), 0.07,
                 random.choice(('#3F6A2C', '#5E8C38', '#4D6B4F')), scale=(1, 0.7, 0.6),
                 rotation=(random.random(), random.random(), random.random() * 3))
    if closed:
        for x, y in ((12.7, -3.9), (13.8, -5.0), (12.9, -6.4), (14.0, -7.2)):
            cylinder((x, y, 0.002), 0.3, 0.004, '#6F8FAC', bevel=0.001, roughness=0.1)
        cylinder((12.05, -5.5, 0.3), 0.025, 4.9, '#B0392F', rotation=(math.pi / 2, 0, 0))
        for y in (-3.2, -7.8):
            box((12.05, y, 0.17), (0.07, 0.07, 0.34), '#C79A45', bevel=0.012, metallic=0.8)


# name: builder, frame size, pixel of the grid's origin in the frame (1x)
ROOMS = {
    'room': (lambda: room(8), (960, 540), (400, 105)),
    'room-large': (lambda: room(11), (960, 540), (400, 105)),
    'terrace': (lambda: terrace(False), (256, 160), (-128, -216)),
    'terrace-closed': (lambda: terrace(True), (256, 160), (-128, -216)),
}
