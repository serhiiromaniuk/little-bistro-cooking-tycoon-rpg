"""The icons that stand for no thing of the game: a skill, what a hero is doing, a section of the night.

Each is one bold object of a few chunky parts, so its outline reads at 24 px and in grey. Units are those
of art/food.py; the camera in game.py frames whatever a model builds."""
import math

from corner import paint
from decor import BRASS, DECOR
from food import (CARROT, CHEESE, CUCUMBER, FOOD, TOMATO, U, WHITE, at, blob, block, disc, hoop, leaf, mixing_bowl,
                  pot, rod)
from render import finish
from stations import PORCELAIN

INK, STEEL, RED, BLUE, GREEN, YELLOW = '#35454B', '#AEBCC4', '#C23B2E', '#3F74A8', '#4F8B3A', '#FFC22E'
WOOD, DARKWOOD, CREAM, PINK = '#B9773C', '#7A4A2C', '#FFF4D8', '#D6336C'


def cut(outline, color, front=0.0, thick=4.0, bevel=0.6):
    """A chunky shape that stands facing the viewer; the outline is (right, up) pairs, anticlockwise as seen."""
    import bpy

    count = len(outline)
    corners = [at(right, front + side * thick / 2, up) for side in (-1, 1) for right, up in outline]
    faces = [tuple(range(count - 1, -1, -1)), tuple(range(count, count * 2))]
    faces += [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)]
    mesh = bpy.data.meshes.new('cut')
    mesh.from_pydata(corners, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('cut', mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, color, 0.6, 0, bevel * U)


def circle(right, up, radius, count=40, high=None):
    return [(right + math.cos(i * math.tau / count) * radius, up + math.sin(i * math.tau / count) * (high or radius))
            for i in range(count)]


def rect(left, bottom, right, top):
    return [(left, bottom), (right, bottom), (right, top), (left, top)]


def arc(right, up, radius, wide, start, end, high=None, count=24):
    """The outline of a curved band from one angle to another, anticlockwise."""
    def side(out):
        return [(right + math.cos(start + (end - start) * i / count) * (radius + out),
                 up + math.sin(start + (end - start) * i / count) * ((high or radius) + out)) for i in range(count + 1)]

    return side(wide / 2) + side(-wide / 2)[::-1]


def heart_shape(right, up, size):
    outline = [(0, -3.6), (3.8, 0), (4.0, 2.0), (2.4, 3.3), (0.9, 2.9), (0, 1.8),
               (-0.9, 2.9), (-2.4, 3.3), (-4.0, 2.0), (-3.8, 0)]
    return [(right + x * size, up + z * size) for x, z in outline]


def star_shape(right, up, outer, inner, points=5):
    return [(right + math.sin(i * math.pi / points) * -(outer if i % 2 == 0 else inner),
             up + math.cos(i * math.pi / points) * (outer if i % 2 == 0 else inner)) for i in range(points * 2)]


def sparkle(right, up, size, front=4.0, color=WHITE):
    cut(star_shape(right, up, size, size * 0.32, 4), color, front, 1.5, 0.3)


def steam(right, up, front=0.0):
    for offset in (-4.5, 3.5):
        points = [(right + offset + math.sin(i * 1.55) * 1.8, front, up + i * 3.2) for i in range(4)]
        for a, b in zip(points, points[1:]):
            rod(a, b, 1.1, WHITE)


def bar(a, b, radius, color, front=0.0, metallic=0.0):
    rod((a[0], front, a[1]), (b[0], front, b[1]), radius, color, metallic)


def chef_knife(handle, tip, front=2.0, wide=6.0):
    """A knife from the end of its handle to the point of its blade."""
    dx, dz = tip[0] - handle[0], tip[1] - handle[1]
    length = math.hypot(dx, dz)
    ux, uz = dx / length, dz / length

    def point(along, across):
        return handle[0] + ux * along - uz * across, handle[1] + uz * along + ux * across

    cut([point(length * 0.38, -wide * 0.5), point(length * 0.78, -wide * 0.55), point(length, wide * 0.5),
         point(length * 0.38, wide * 0.5)], STEEL, front, 2.2, 0.4)
    bar(point(0, wide * 0.15), point(length * 0.4, wide * 0.15), wide * 0.36, DARKWOOD, front)


def whisk(handle, head, front=2.0):
    dx, dz = head[0] - handle[0], head[1] - handle[1]
    length = math.hypot(dx, dz)
    ux, uz = dx / length, dz / length

    def point(along, across):
        return handle[0] + ux * along - uz * across, handle[1] + uz * along + ux * across

    bar(point(0, 0), point(length * 0.45, 0), 2.4, RED, front)
    for wide in (-6.5, -2.4, 2.4, 6.5):
        loop = [point(length * 0.45, 0), point(length * 0.68, wide * 0.8), point(length * 0.88, wide),
                point(length, wide * 0.35), point(length * 1.03, 0)]
        for a, b in zip(loop, loop[1:]):
            bar(a, b, 0.75, INK, front, 0.3)


def speech(color):
    """A speech bubble with its tail at the lower left."""
    cut(circle(0, 3, 17, high=13), color, 0, 4, 1.4)
    cut([(-13, -5), (-16, -17), (-3, -9)], color, 0, 3.6, 0.8)


def clock_face(right, up, radius, rim, front=0.0):
    cut(circle(right, up, radius), rim, front, 4, 1.2)
    cut(circle(right, up, radius * 0.78), CREAM, front + 2.2, 1, 0.3)
    bar((right, up), (right, up + radius * 0.6), radius * 0.09, INK, front + 3.4)
    bar((right, up), (right + radius * 0.45, up - radius * 0.2), radius * 0.09, INK, front + 3.4)


def standing_book(color, emblem):
    cut(rect(-11, -15, 14, 14), CREAM, -3, 4, 0.8)
    cut(rect(-13, -17, 12, 15), color, 0, 4, 1.2)
    cut(rect(-13, -17, -9, 15), INK, 0.6, 4.2, 1)
    cut(rect(3, -21, 7, -15), PINK, -1, 2, 0.4)
    emblem()


def arrow(start, end, color, front=0.0):
    """A straight stroke with a head at its end."""
    dx, dz = end[0] - start[0], end[1] - start[1]
    length = math.hypot(dx, dz)
    ux, uz = dx / length, dz / length
    neck = end[0] - ux * 9, end[1] - uz * 9
    bar(start, neck, 2.3, color, front)
    cut([(neck[0] + uz * 5.5, neck[1] - ux * 5.5), end, (neck[0] - uz * 5.5, neck[1] + ux * 5.5)], color, front, 4, 0.6)


# Skills, Lev's.

def precise_hand():
    """F01: a knife over even slices."""
    for i, right in enumerate((-13, -6, 1)):
        disc(right, 2 + i * 0.6, 2 + i * 0.4, 5.4, 3.4, '#D9650F')
        disc(right, 2 + i * 0.6, 4 + i * 0.4, 3.6, 1, '#FFB04A', bevel=0.3)
    chef_knife((17, 24), (-12, 8), wide=8)


def by_eye():
    """F02: an eye."""
    top = [(17 * math.cos(math.pi * i / 16), 11 * math.sin(math.pi * i / 16)) for i in range(17)]
    cut(top + [(-x, -z) for x, z in top[1:-1]], WHITE, 0, 4, 1)
    cut(circle(0, 0, 8.4), BLUE, 2.4, 1.6, 0.5)
    cut(circle(0, 0, 4), INK, 3.6, 1.4, 0.4)
    cut(circle(2.4, 2.6, 1.6, 16), WHITE, 4.8, 1, 0.2)
    cut(arc(0, 0, 18.5, 3.4, 0, math.pi, high=12.5), DARKWOOD, 1.5, 3, 1)


def old_pan():
    """F03: a pan with an egg that can wait."""
    disc(-3, 0, 2.6, 13.6, 5.2, INK, bevel=1.6)
    hoop(-3, 0, 5.2, 12.6, 1.2, '#7C8A90', metallic=0.6)
    disc(-3, 0, 5.4, 11.4, 0.8, '#59656B', bevel=0.2)
    rod((8, 0, 4.5), (22, 3, 10), 2.4, DARKWOOD)
    for right, front, radius in ((-5, -1, 7), (0, 2, 5), (-6, 3, 4.6)):
        disc(right, front, 6.2, radius, 1.2, WHITE, bevel=0.5)
    blob(-4, 1, 7.4, 4, YELLOW, high=0.7)


def flame_shape(size, lift=0.0):
    half = [(0, -13), (7, -11.5), (11, -5), (10, 2), (6, 7), (7, 13), (1, 9), (-1, 17), (-5, 10), (-8, 3), (-11, -3),
            (-9, -9.5)]
    return [(x * size, z * size + lift) for x, z in half]


def fire_friend():
    """F04: a flame."""
    cut(flame_shape(1.2), '#D9431E', 0, 5, 1.6)
    cut(flame_shape(0.72, -4), '#FF9E12', 3, 2.4, 0.8)
    cut(flame_shape(0.36, -8.5), '#FFE27A', 4.6, 1.6, 0.4)


def memories():
    """F05: a pile of family cookbooks."""
    for up, color, right, turn in ((3, '#8C3B32', 0, 0.08), (10, '#4F7B45', 1.5, -0.1), (17, '#3F6F9F', -1, 0.14)):
        block(right, 0, up, 30, 20, 6, color, turn=turn, bevel=1.2)
        block(right + 1.2, 1.4, up, 28.4, 18.6, 3.6, CREAM, turn=turn, bevel=0.5)
    block(5, 9, 17, 4, 4, 10, PINK, turn=0.14)


def substitutes():
    """F06: one thing for another."""
    for turn, color in ((0.0, '#E2761E'), (math.pi, GREEN)):
        first, last = turn + 0.35, turn + 2.5
        cut(arc(0, 0, 13, 5.4, first, last), color, 0, 4, 1)
        point = (13 * math.cos(last), 13 * math.sin(last))
        ahead, out = (-math.sin(last), math.cos(last)), (math.cos(last), math.sin(last))
        cut([(point[0] - out[0] * 7, point[1] - out[1] * 7), (point[0] + out[0] * 7, point[1] + out[1] * 7),
             (point[0] + ahead[0] * 10, point[1] + ahead[1] * 10)], color, 0, 4, 0.6)


def longer_preps():
    """F08: a closed box that keeps a day more."""
    block(-3, 0, 7, 28, 19, 13, '#BFE0EA', bevel=2.4)
    for right, color in ((-10, CARROT), (-3, CUCUMBER), (4, TOMATO)):
        block(right, 9.6, 6, 6, 0.8, 7, color, bevel=1)
    block(-3, 0, 15, 30.5, 21, 4, '#3F7F8C', bevel=1.4)
    cut(circle(12, 19, 9), GREEN, 11, 3, 1)
    cut(rect(6.5, 17.4, 17.5, 20.6), WHITE, 13, 1.4, 0.3)
    cut(rect(10.4, 13.5, 13.6, 24.5), WHITE, 13.2, 1.4, 0.3)


def two_jobs():
    """F09: a knife and a whisk in one go."""
    chef_knife((-14, -15), (15, 15), front=0, wide=7)
    whisk((15, -15), (-12, 12), front=5)


def chef_hat():
    """F10: the cook's toque."""
    disc(0, 0, 5, 11, 10, '#E6E9EE', bevel=1.4)
    disc(0, 0, 2, 11.5, 3, BLUE, bevel=0.8)
    for right, front, up, radius in ((-8, 0, 15, 7.6), (8, 0, 15, 7.6), (0, -3, 19, 9), (0, 5, 14, 7)):
        blob(right, front, up, radius, WHITE, high=0.9)


def tea_first():
    """F11: a cup of tea before anything."""
    FOOD['food-tea']()
    steam(-1, 20)


def shoe_shape(right, up, size=1.0):
    outline = [(-14, -6), (15, -6), (16.5, -2), (12, 2), (4, 3), (0, 12), (-12, 11), (-13, 2)]
    return [(right + x * size, up + z * size) for x, z in outline]


def work_shoes():
    """F12: a comfortable shoe."""
    cut(shoe_shape(0, 0), '#8A4A2C', 0, 11, 2.6)
    cut([(-15, -10), (15.5, -10), (17.5, -5.5), (-15, -5.5)], CREAM, 0, 12.5, 1)
    cut(rect(-11.5, 8.5, -1, 11.2), INK, 4.5, 3, 0.6)
    for right, up in ((0, 6.4), (2.6, 3.6)):
        bar((right - 4.5, up - 1), (right + 1.5, up + 1.6), 1, YELLOW, 6.4)


def healthy_pace():
    """F13: an apple."""
    for right in (-4.5, 4.5):
        blob(right, 0, 10, 10.5, RED, high=1.12)
    rod((0, 0, 19), (2, 0, 26), 1.4, DARKWOOD)
    leaf(8, 1, 24, 1.9, 0.5, '#5E9A32')


def modern_kitchen():
    """F14: a plate that comes out shining."""
    cut(circle(0, 0, 15), PORCELAIN, 0, 3, 1.2)
    cut(circle(0, 0, 11.4), '#6F8FA6', 1.8, 1, 0.3)
    cut(circle(0, 0, 9.8), PORCELAIN, 2.6, 1, 0.3)
    sparkle(12, 12, 8, 5, YELLOW)
    sparkle(-13, -9, 5.5, 5, '#3F9BE0')


# Skills, Mira's.

def observations():
    """D01: an open notebook and a pencil."""
    block(0, 0, 0.8, 34, 23, 1.6, '#8C3B32', bevel=0.8)
    for side in (-1, 1):
        block(side * 8, 0, 2.4, 15.4, 21, 2.2, CREAM, bevel=0.8)
        for front in (-6, -1.5, 3, 7.5):
            block(side * 8, front, 3.8, 11, 1.2, 0.3, '#6F8FA6', bevel=0.1)
    rod((-3, 10, 7), (14, -9, 7), 1.8, YELLOW)
    rod((-3, 10, 7), (-5.5, 13, 7), 1.2, DARKWOOD)
    rod((14, -9, 7), (16, -11.2, 7), 1.9, PINK)


def knows_wishes():
    """D02: a magnifying glass."""
    bar((6, -6), (17, -18), 3.4, DARKWOOD)
    cut(circle(-3, 4, 12.6), '#BFE0EA', 0, 1.6, 0.4)
    hoop(-3, 0.6, 4, 13, 2.4, BRASS, standing=True, metallic=0.6)
    cut(heart_shape(-3, 4, 1.7), PINK, 2, 1.4, 0.4)


def smile():
    """D03: a smiling face."""
    cut(circle(0, 0, 16), YELLOW, 0, 5, 2)
    for right in (-5.5, 5.5):
        cut(circle(right, 5, 2.4, 20, 3.2), INK, 3, 1.4, 0.4)
    cut(arc(0, 2, 10, 2.8, math.pi * 1.15, math.pi * 1.85), INK, 3, 1.4, 0.4)


def honest_talk():
    """D04: a word about the time."""
    speech(BLUE)
    clock_face(0, 3, 9.5, INK, 2.6)


def five_minutes():
    """D05: the sign on the door."""
    for side in (-1, 1):
        bar((0, 17), (side * 11, 6), 0.9, INK)
    disc(0, 0, 17.5, 2, 2, BRASS)
    cut(rect(-17, -12, 17, 7), RED, 0, 4, 2)
    cut(rect(-13, -4.6, 13, -0.4), CREAM, 2.6, 1, 0.3)


def counted():
    """D06: an abacus."""
    for left in (-17, 14):
        cut(rect(left, -15, left + 3, 15), DARKWOOD, 0, 6, 0.8)
    for bottom in (-15, 12):
        cut(rect(-17, bottom, 17, bottom + 3), DARKWOOD, 0, 6, 0.8)
    for up, places, color in ((7, (-11, -5.5, 8.5), RED), (0, (-8, 0, 5.5, 11), YELLOW), (-7, (-11, 2.5, 8), BLUE)):
        bar((-15, up), (15, up), 0.7, STEEL)
        for right in places:
            cut(circle(right, up, 2.6, 20, 3.4), color, 0, 5.4, 1.6)


def pennies():
    """D07: two piles of coins."""
    for right, front, count in ((-7, -2, 6), (10, 4, 3)):
        for i in range(count):
            disc(right + (i % 2) * 0.8, front, 2 + i * 3.6, 9, 3, '#E0A820' if i % 2 else YELLOW, bevel=0.8)
        disc(right + ((count - 1) % 2) * 0.8, front, 3.7 + (count - 1) * 3.6, 5.4, 0.8, '#FFE27A', bevel=0.2)


def radar():
    """D08: a radar screen with one blip."""
    cut(circle(0, 0, 17), INK, 0, 4, 1.4)
    cut(circle(0, 0, 14), '#2F6B35', 2.2, 1, 0.3)
    cut([(0, 0)] + [(14 * math.cos(a), 14 * math.sin(a)) for a in (0.35 + i * 0.16 for i in range(7))],
        '#9ED48A', 3, 0.8, 0.2)
    cut(arc(0, 0, 8, 1.4, 0, math.tau, count=40), '#9ED48A', 3, 0.8, 0.1)
    cut(circle(-6, -5, 2.6, 16), YELLOW, 4.4, 1.4, 0.4)


def screw_it_on():
    """D09: a spanner and a bolt."""
    bar((-10, -11), (7, 6), 3.4, STEEL, metallic=0.4)
    head = [(9 + 9 * math.cos(a), 8 + 9 * math.sin(a)) for a in (math.pi * (0.45 + i * 0.1) for i in range(17))]
    cut(head + [(9, 8)], STEEL, 0, 5, 1)
    cut(circle(-11, -12, 5.6), STEEL, 0, 5, 1.2)
    cut(circle(-11, -12, 2.2), INK, 2.8, 1, 0.3)
    cut(circle(10, -10, 7, 6), '#E2761E', 1, 6, 1)
    cut(circle(10, -10, 3, 20), DARKWOOD, 4.4, 1, 0.3)


def sticky_tape():
    """D10: a roll of tape with its end loose."""
    hoop(-2, 0, 2, 11.5, 4.8, '#8796A0', standing=True)
    cut([(5, -13), (19, -13), (17, -10.5), (19, -8), (5, -8)], '#8796A0', 2, 2, 0.4)
    hoop(-2, 1.5, 2, 6.8, 1.6, '#A9773C', standing=True)


def more_hands():
    """D11: a broom and a bucket."""
    bar((6, 20), (-7, -4), 1.7, WOOD, -2)
    cut([(-11, -2), (-3, -6), (0, -17), (-18, -11)], YELLOW, 0, 5, 1.2)
    cut([(-11.5, -2.8), (-2.5, -7), (-1.6, -9.4), (-12.8, -5)], RED, 2.8, 1.4, 0.4)
    cut([(2, 1), (5, -16), (15, -16), (18, 1)], BLUE, 2, 9, 2)
    cut(rect(1, 0, 19, 4), '#8FC0DC', 2, 10, 1)
    for a, b in (((2, 3), (6, 10)), ((6, 10), (14, 10)), ((14, 10), (18, 3))):
        bar(a, b, 0.8, INK, 4)


def pass_it_on():
    """D12: a list whose order changes."""
    cut(rect(-16, -17, 4, 17), CREAM, 0, 3, 1)
    for up, color in ((9, RED), (0, YELLOW), (-9, BLUE)):
        cut(rect(-13, up - 2.6, 1, up + 2.6), color, 2, 1.4, 0.5)
    arrow((12, -1), (12, 17), GREEN, 1)
    arrow((12, -3), (12, -18), INK, 1)


# Skills of both.

def family_book():
    """J01: the family's own cookbook."""
    standing_book('#A5521F', lambda: cut(heart_shape(2, -1, 2.3), CREAM, 2.8, 1.4, 0.4))


def family_dish():
    """J02: the pot everyone eats from."""
    pot(TOMATO)
    cut(heart_shape(0, 6, 1.7), PINK, 14.5, 2, 0.6)
    steam(0, 17)


def traditions():
    """J03: grandmother's rolling pin."""
    bar((-13, -9), (9, 7), 5.6, WOOD)
    for a, b in (((-19, -13.4), (-13, -9)), ((9, 7), (15, 11.4))):
        bar(a, b, 2.4, RED)
    cut(heart_shape(9, -9, 2.1), PINK, 5, 3, 0.8)


def future_kitchen():
    """J04: lightning."""
    cut([(-5.8, -23.5), (-2.4, -6.5), (-14.8, -5.6), (2, 21.5), (17.4, 21.5), (8.4, 6), (17, 4.8)], DARKWOOD, -3, 4, 1.4)
    cut([(-3, -19), (1, -4), (-11, -3), (3, 19), (13, 19), (4, 4), (13, 3)], YELLOW, 0, 6, 1.4)


def our_place():
    """J05: a chair kept for one of our own."""
    for right in (-13, 3):
        bar((right, -18), (right, 2), 2, DARKWOOD)
    bar((-13, 2), (-13, 17), 2, DARKWOOD)
    cut(rect(-16, -2, 6, 3), '#B9402C', 1, 10, 1.4)
    cut(rect(-15, 9, -5, 19), '#B9402C', 0, 4, 2)
    cut(heart_shape(10, 11, 2.2), PINK, 2, 3, 0.8)


# What a hero is doing.

def ready_bell():
    """Ready: a bell with its clapper."""
    half = [(15, -11), (10.5, -6), (9, 4), (6.5, 10), (2.5, 12.5)]
    edge = [(18, -12), (13.5, -7), (12, 4.5), (8.5, 12.5), (3, 15.5)]
    cut(edge + [(-x, z) for x, z in edge[::-1]], DARKWOOD, -3.5, 4, 1.4)
    cut(half + [(-x, z) for x, z in half[::-1]], YELLOW, 0, 7, 2)
    cut(rect(-17, -14, 17, -10), BRASS, 0, 9, 1.4)
    cut(circle(0, -17.5, 3.8, 20), DARKWOOD, 0, 5, 1.4)
    hoop(0, 0, 15.5, 3, 1.4, BRASS, standing=True)
    for side in (-1, 1):
        cut(arc(0, 0, 21, 2.6, math.pi / 2 - side * 1.0 - 0.3, math.pi / 2 - side * 1.0 + 0.3), '#A5521F', 0, 2, 0.6)


def footprint(right, up, lean, color):
    def turned(points):
        return [(right + x * math.cos(lean) - z * math.sin(lean), up + x * math.sin(lean) + z * math.cos(lean))
                for x, z in points]

    cut(turned(circle(0, 3, 5.4, 24, 7)), color, 0, 4, 1.6)
    cut(turned(circle(0, -9, 4.2, 20, 4)), color, 0, 4, 1.4)


def on_the_way():
    """Walking: two footsteps."""
    footprint(-9, -5, -0.3, '#A5521F')
    footprint(8, 8, -0.3, '#A5521F')


def carrying_tray():
    """Carrying: a covered dish on a tray."""
    disc(0, 0, 1, 18, 2, DARKWOOD, bevel=0.8)
    blob(0, 0, 3, 13.5, '#C9D6DC', high=0.85)
    disc(0, 0, 3.2, 14.6, 2, STEEL, bevel=0.6)
    disc(0, 0, 15.6, 2, 3, BRASS)
    blob(0, 0, 17.8, 3, BRASS)


def resting_mug():
    """A break: a mug with something hot."""
    disc(0, 0, 9, 10.5, 18, RED, bevel=2)
    disc(0, 0, 17.8, 8.8, 1, '#6B3D22', bevel=0.3)
    hoop(0, 0, 18, 9.6, 0.9, CREAM)
    hoop(12, 0, 9.5, 6, 1.9, RED, standing=True)
    steam(0, 22)


def hourglass():
    """Spent: the sand has run out."""
    for up in (-17, 17):
        cut(rect(-13, up - 2.5, 13, up + 2.5), DARKWOOD, 0, 9, 1)
    cut([(-9, 15), (-1.6, 0), (1.6, 0), (9, 15)], '#BFE0EA', 0, 5, 0.8)
    cut([(-10, -15), (10, -15), (1.6, 0), (-1.6, 0)], '#BFE0EA', 0, 5, 0.8)
    cut([(-8, -14.5), (8, -14.5), (0, -5)], '#D9781E', 2.8, 1.6, 0.4)


def chopping():
    """Chopping: a cleaver in a board."""
    block(0, 2, 2, 33, 20, 4, WOOD, bevel=1.6)
    for right, front in ((-9, 5), (-3, 7)):
        disc(right, front, 5.6, 4.6, 3, '#3F7A2A')
        disc(right, front, 6.6, 3.4, 1.6, CUCUMBER, bevel=0.3)
    cut([(-4, 6), (14, 6), (14, 19), (-4, 19)], STEEL, -1, 3, 0.6)
    cut(circle(10.5, 15.5, 1.6, 12), INK, 1, 1, 0.2)
    bar((13, 16.5), (23, 20), 2.6, DARKWOOD, -1)


def writing_board():
    """Writing the menu: chalk on a slate."""
    cut(rect(-18, -13, 14, 15), DARKWOOD, 0, 4, 1.2)
    cut(rect(-15, -10, 11, 12), '#2F5240', 2.4, 1, 0.3)
    for up, right in ((7, 4), (1, 7), (-5, -3)):
        bar((-11, up), (right, up), 1, CREAM, 3.6)
    bar((3, -10), (17, 2), 2.4, WHITE, 6)


def washing():
    """Washing up: a sponge and its foam."""
    cut(rect(-15, -13, 11, -5), YELLOW, 0, 14, 2.4)
    cut(rect(-15, -5, 11, -1), GREEN, 0, 14, 1.4)
    for right, up, radius in ((-7, 6, 6.6), (4, 10, 8), (13, 2, 5), (-13, 14, 3.6)):
        blob(right, 1, up, radius, '#D4ECF6')
        blob(right - radius * 0.3, 1 + radius * 0.8, up + radius * 0.35, radius * 0.2, WHITE)


def mixing():
    """Mixing: batter and whisk."""
    mixing_bowl('#FFE27A')
    whisk((17, 30), (0, 12), front=2)


def clearing():
    """Clearing a table: a cloth and a clean shine."""
    cut([(-17, -13), (9, -15), (13, 0), (3, 3), (-3, 9), (-15, 2)], BLUE, 0, 6, 1.6)
    cut([(-15, 2), (-3, 9), (-1, -1)], '#8FC0DC', 3.6, 2, 0.6)
    sparkle(10, 12, 9, 3, YELLOW)
    sparkle(18, -2, 4.6, 3, WHITE)


def assembling():
    """Assembling a dish: its layers going on."""
    for up, wide, high, color, bevel in ((3, 30, 6, '#B97226', 2.4), (7.5, 33, 3, GREEN, 1.2), (10.5, 29, 3, TOMATO, 1),
                                         (13.5, 31, 3, CHEESE, 0.6), (22, 28, 7, '#D08A38', 3)):
        block(0, 0, up, wide, 18, high, color, bevel=bevel)


def warning_word():
    """Warning a guest of a delay."""
    speech(YELLOW)
    cut([(-2.6, 0), (2.6, 0), (3.6, 13), (-3.6, 13)], INK, 3, 2, 0.6)
    cut(circle(0, -5, 3, 20), INK, 3, 2, 0.6)


# Sections of the night.

def crate():
    """Stock: a crate of vegetables."""
    for right, front, up, color, radius in ((-9, -2, 15, TOMATO, 7), (3, -4, 17, '#B98A4E', 7), (11, 0, 14, CARROT, 5.6),
                                            (-1, 4, 14, GREEN, 6.6)):
        blob(right, front, up, radius, color)
    leaf(12, 1, 21, 1.5, 0.6, '#5E9A32')
    block(0, 0, 7, 32, 20, 12, WOOD, bevel=1.2)
    for up in (4, 10):
        block(0, 10.3, up, 33, 1.2, 3.6, '#D9A066', bevel=0.5)


def shopping_bag():
    """Shop: a bag with its handles."""
    for a, b in (((-7, 6), (-5, 17)), ((-5, 17), (5, 17)), ((5, 17), (7, 6))):
        bar(a, b, 1.6, DARKWOOD, 1)
    cut([(-13, -17), (13, -17), (11, 8), (-11, 8)], '#2F7F8C', 0, 11, 1.4)
    cut(circle(0, -5, 6, 28), CREAM, 6, 1, 0.3)


def menu_card():
    """Menu: the card in its folder, with a fork and a spoon."""
    cut(rect(-14, -18, 14, 18), '#8C3B32', 0, 3, 1.2)
    cut(rect(-11, -15, 11, 15), CREAM, 2, 1, 0.4)
    bar((-4.5, -11), (-4.5, 3), 1.3, INK, 3.6)
    cut(rect(-8, 2, -1, 5), INK, 3.6, 1.2, 0.3)
    for right in (-7.2, -4.5, -1.8):
        bar((right, 4), (right, 11), 0.8, INK, 3.6)
    bar((5, -11), (5, 4), 1.3, INK, 3.6)
    cut(circle(5, 7, 3.4, 24, 5), INK, 3.6, 1.4, 0.4)


def person(right, front, up, color, hat):
    blob(right, front, up, 8.4, color, high=1.15)
    blob(right, front, up + 13.5, 6, '#E8B48C')
    blob(right, front - 0.6, up + 17.4, 5.6, hat, high=0.6)


def team():
    """Staff: two people side by side."""
    person(-8, -3, 9, BLUE, '#5A3418')
    person(8, 3, 6, '#C2503A', WHITE)


def wall_clock():
    """Shift: the clock."""
    clock_face(0, 0, 17, '#2F7F8C')


def builder():
    """Building: a hammer over bricks."""
    for up, lefts in ((-17, (-18, 0)), (-9, (-9,))):
        for left in lefts:
            cut(rect(left, up, left + 17, up + 7), '#B4523A', 0, 9, 1.2)
    bar((-9, 2), (9, 16), 2.4, WOOD, 3)
    cut([(2, 20), (8, 12), (19, 20), (13, 28)], INK, 3, 7, 1.2)


def flowers():
    """Decor: a jug of flowers."""
    for right, up in ((-9, 25), (1, 29), (10, 24)):
        rod((0, 0, 12), (right, 0, up), 0.9, GREEN)
    for right, up, color in ((-9, 25, PINK), (1, 29, YELLOW), (10, 24, '#D9431E')):
        for i in range(6):
            turn = i * math.tau / 6
            cut(circle(right + math.cos(turn) * 3.6, up + math.sin(turn) * 3.6, 2.9, 16), color, 1.4, 1.6, 0.6)
        cut(circle(right, up, 2.4, 16), CREAM, 2.8, 1.4, 0.5)
    leaf(-7, 2, 17, 1.5, -0.5, '#3E8A30')
    disc(0, 0, 7, 9.5, 14, BLUE, bevel=4)
    disc(0, 0, 14.5, 6, 3, BLUE, bevel=1)


def hero_star():
    """Heroes: a star."""
    # A brown edge holds the outline in grey: yellow is as light as the plate under an icon.
    cut(star_shape(0, 0, 22.5, 11.6), DARKWOOD, -3, 4, 1.4)
    cut(star_shape(0, 0, 19, 9), YELLOW, 0, 6, 1.6)
    cut(star_shape(0, 0, 10, 4.8), '#FFE27A', 3.6, 1.4, 0.4)


def guest_book():
    """Book: the guest book."""
    def guest():
        cut(circle(2, 4, 4.2, 24), CREAM, 2.8, 1.4, 0.4)
        cut([(-6, -10), (10, -10), (8, -3), (5, -1), (-1, -1), (-4, -3)], CREAM, 2.8, 1.4, 0.5)

    standing_book('#4F7B45', guest)


def flask():
    """Lab: a flask at work."""
    cut([(-15, -16), (15, -16), (16, -12), (5, 5), (5, 14), (-5, 14), (-5, 5), (-16, -12)], '#BFE0EA', 0, 6, 1.4)
    cut([(-12.6, -13), (12.6, -13), (7, -3), (-7, -3)], '#8E4FA8', 3.4, 1.4, 0.4)
    cut(rect(-7, 13, 7, 17), STEEL, 0, 7, 1)
    for right, up, radius in ((-2, -7, 2.2), (4, -10, 1.5)):
        cut(circle(right, up, radius, 16), '#E7C8F2', 4.6, 1, 0.3)
    for right, up, radius in ((3, 22, 3), (-4, 27, 2.2)):
        blob(right, 0, up, radius, '#8E4FA8')


SKILLS = {
    'F01': precise_hand, 'F02': by_eye, 'F03': old_pan, 'F04': fire_friend, 'F05': memories, 'F06': substitutes,
    'F07': DECOR['container'][0], 'F08': longer_preps, 'F09': two_jobs, 'F10': chef_hat, 'F11': tea_first,
    'F12': work_shoes, 'F13': healthy_pace, 'F14': modern_kitchen,
    'D01': observations, 'D02': knows_wishes, 'D03': smile, 'D04': honest_talk, 'D05': five_minutes, 'D06': counted,
    'D07': pennies, 'D08': radar, 'D09': screw_it_on, 'D10': sticky_tape, 'D11': more_hands, 'D12': pass_it_on,
    'J01': family_book, 'J02': family_dish, 'J03': traditions, 'J04': future_kitchen, 'J05': our_place,
}
# The hero states of content/heroes.ts and the operations of content/operations.ts.
STATUSES = {
    'ready': ready_bell, 'moving': on_the_way, 'carrying': carrying_tray, 'resting': resting_mug, 'spent': hourglass,
    'chop': chopping, 'board': writing_board, 'wash': washing, 'mix': mixing, 'clear': clearing,
    'assemble': assembling, 'warn': warning_word,
}
SECTIONS = {
    'stock': crate, 'shop': shopping_bag, 'menu': menu_card, 'staff': team, 'shift': wall_clock, 'build': builder,
    'decor': flowers, 'skills': hero_star, 'book': guest_book, 'lab': flask,
}
MARKS = {
    **{f'skill-{name}': build for name, build in SKILLS.items()},
    **{f'status-{name}': build for name, build in STATUSES.items()},
    **{f'section-{name}': build for name, build in SECTIONS.items()},
}
