"""The icons of the page: every ingredient, item and dish, one square picture each, and the marks of art/marks.py.

A dish is the served plate of the food sheet. An item is its own model from the decor sheet or the room.
The ingredients are modelled here with the shapes and units of art/food.py. The camera in game.py frames
whatever a model builds, so sizes only matter against each other within one icon."""
import math

from corner import paint
from decor import BRASS, DECOR, VIVID, facing, knife, lit
from food import (BASIL, CARROT, CHEESE, CRUMB, CRUST, CUCUMBER, FOOD, PASTA, POTATO, TOMATO, U, WHITE, at, blob, block,
                  bread_slice, deep_bowl, disc, flag, hoop, jug, leaf, mushroom, prism, rod)
from marks import MARKS
from render import PX, ball, box, finish
from stations import PORCELAIN, STATIONS

GLASS, WATER, PAPER, LEAF = '#BFE0EA', '#3E93C8', '#E9D3A6', '#3F8A28'


def bottle(liquid, cap, label, glass=GLASS):
    """A full bottle with a paper label."""
    disc(0, 0, 11, 8, 22, liquid, bevel=3, roughness=0.3)
    disc(0, 0, 23.5, 5.4, 5, glass, bevel=2, roughness=0.3)
    disc(0, 0, 27.5, 3.4, 5, glass, bevel=0.6, roughness=0.3)
    disc(0, 0, 31, 4.2, 3, cap, bevel=0.8)
    disc(0, 0, 11, 8.25, 9, label, bevel=0.3)


def tea():
    """A tin of loose tea and a sprig beside it."""
    disc(0, 0, 11, 9.5, 22, '#A83B2E', bevel=1.2)
    disc(0, 0, 22.6, 10, 3, BRASS, bevel=1)
    disc(0, 0, 24.6, 3, 2, BRASS, bevel=0.8)
    disc(0, 0, 11, 9.8, 10, PAPER, bevel=0.3)
    leaf(-1.5, 10.5, 11, 1.3, 0.5, LEAF)
    for right, front, turn in ((10, 6, 0.4), (14, 3, -0.6), (12, 9, 1.4)):
        leaf(right, front, 1.5, 1.2, turn, '#2F5E2A')


def water():
    """A glass pitcher of water."""
    disc(0, 0, 9, 9.5, 18, WATER, bevel=3, roughness=0.15)
    disc(0, 0, 20.5, 9, 7, GLASS, bevel=1, roughness=0.15)
    hoop(0, 0, 24, 8.8, 1.1, WHITE)
    hoop(0, 0, 18, 9.4, 0.5, WHITE)
    hoop(10.5, 0, 13, 6.5, 1.5, GLASS, standing=True)
    prism([(-12, 0), (-6, -3), (-6, 3)], 22, 2.4, GLASS)
    # A drop says water and not paint.
    flag(0, 9.8, 8, [(0, 7), (-2, 3), (-3.4, 0), (-3, -2.4), (-1.4, -3.8), (1.4, -3.8), (3, -2.4), (3.4, 0), (2, 3)], WHITE)


def bread():
    """A loaf with its cut slice in front."""
    blob(2, -3, 9, 11, CRUST, wide=1.5, deep=0.95, high=0.85, turn=0.15)
    for offset in (-8, 0, 8):
        block(2 + offset, -3.4, 18, 2.2, 11, 1.6, CRUMB, turn=-0.5, bevel=0.6)
    bread_slice(-9, 9, 2, 12, 0.1, thick=4)


def cheese():
    """A wedge with its holes."""
    prism([(-15, -6), (14, -8), (6, 9)], 0, 13, CHEESE)
    for right, front, up, radius in ((-7, -2, 13, 2.8), (3, -3, 13, 2.0), (4, 3, 13, 1.6)):
        disc(right, front, up, radius, 0.8, '#D9921A', bevel=0.2)
    for right, front, up, radius in ((-7, 1.2, 6, 2.4), (-1, 4.8, 8, 1.8), (2, 6.6, 3.5, 1.5), (9, 4.2, 7, 2.2)):
        blob(right, front, up, radius, '#D9921A')


def eggs():
    for right, front, color in ((-7, -2, '#D9A066'), (7, -1, '#F2DEC0'), (0, 7, '#C98A50')):
        blob(right, front, 8.5, 7, color, high=1.28)


def butter():
    block(0, 0, 0.6, 30, 20, 1.2, PAPER, turn=0.15)
    block(-3, -1, 6, 20, 13, 9.6, '#FFE27A', bevel=1.6)
    block(11.5, 2, 5.5, 4, 13, 9, '#FFE27A', turn=-0.45, bevel=1)
    block(-3, -1, 6.3, 7, 13.4, 10, '#6F8FA6', bevel=1.6)


def tomato(right=0.0, front=0.0, size=1.0):
    blob(right, front, 10 * size, 12 * size, TOMATO, high=0.84)
    for i in range(5):
        turn = i * math.tau / 5
        leaf(right + math.cos(turn) * 4 * size, front + math.sin(turn) * 4 * size, 20 * size, 1.1 * size, turn, '#2F6B2A')
    rod((right, front, 19 * size), (right + size, front, 25 * size), 1.2 * size, '#2F6B2A')


def cucumber():
    rod((-13, -4, 5), (11, -4, 17), 5.6, '#3F7A2A')
    for right, front in ((-13, -4), (11, -4)):
        blob(right, front, 5 if right < 0 else 17, 5.6, '#3F7A2A')
    for right, front, up in ((3, 6, 1), (12, 7, 1)):
        disc(right, front, up, 5.6, 2, '#3F7A2A')
        disc(right, front, up + 0.8, 4.4, 1.4, CUCUMBER, bevel=0.3)
        for i in range(3):
            turn = i * math.tau / 3
            blob(right + math.cos(turn) * 1.6, front + math.sin(turn) * 1.6, up + 1.6, 0.7, '#9DBE55')


def oil():
    """A bottle of sunflower oil."""
    bottle('#F0B41E', '#7A5434', PAPER, '#E8D27A')
    for i in range(8):
        turn = i * math.tau / 8
        blob(math.cos(turn) * 2.6, 8.6, 11 + math.sin(turn) * 2.6, 1.7, '#E07414')
    blob(0, 9, 11, 1.9, '#5A3418')


def pasta():
    """A bundle of spaghetti tied with a band."""
    for i in range(23):
        spread, depth = (i % 8 - 3.5) * 1.5, (i // 8 - 1) * 1.6
        rod((-9 + spread * 0.8, depth, 1 + spread * 0.2), (9 + spread * 1.2, depth, 29 - spread * 0.5), 0.8, PASTA)
    hoop(0, 0, 14, 6.4, 2.2, '#B9402C')


def carrot():
    import bpy
    from mathutils import Vector

    tip, neck = Vector(at(-13, 2, 2)), Vector(at(7, 0, 17))
    way = neck - tip
    bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=1.2 * U, radius2=6.4 * U, depth=way.length)
    root = bpy.context.object
    root.location, root.rotation_euler = (tip + neck) / 2, way.to_track_quat('Z', 'Y').to_euler()
    finish(root, CARROT, 0.6, 0, 1.2 * U)
    blob(7, 0, 17, 6.2, CARROT)
    for end in ((11, -1, 28), (16, 0, 24), (6, 1, 27)):
        rod((8, 0, 19), end, 1.1, LEAF)
        leaf(end[0], end[1], end[2], 1.1, end[0], '#5E9A32')


def potato():
    for right, front, up, turn in ((-7, -2, 7, 0.5), (8, -1, 6.5, -0.4), (1, 7, 6, 0.2)):
        blob(right, front, up, 8, '#B98A4E', wide=1.25, deep=0.95, high=0.85, turn=turn)
        for dx, dz in ((-3, 3), (2, 5), (4, -1)):
            blob(right + dx, front + 6.6, up + dz * 0.6, 0.9, '#7A5430')


def broth():
    """A jar of golden stock under a cloth, with what it was boiled with."""
    disc(0, 0, 10, 10.5, 20, '#D9861A', bevel=3, roughness=0.25)
    disc(0, 0, 21.5, 9, 4, '#E8C27A', bevel=1, roughness=0.25)
    disc(0, 0, 25, 11, 4, '#B9402C', bevel=1.6)
    hoop(0, 0, 23.4, 10, 0.7, PAPER)
    disc(0, 0, 10, 10.75, 10, PAPER, bevel=0.3)
    disc(0, 11, 10, 3, 0.8, CARROT)
    leaf(1, 11, 12, 1.1, 0.6, LEAF)


def flour():
    """An open paper sack and an ear of wheat."""
    block(0, 0, 11, 19, 14, 22, '#D9BC8A', bevel=4)
    block(0, 0, 22.5, 20.5, 15.5, 4, '#C7A570', bevel=1.4)
    blob(0, 0, 24, 7.5, WHITE, wide=1.1, high=0.45)
    block(0, 7.3, 10, 12, 0.8, 9, PAPER)
    rod((-3, 8, 6), (2, 8, 14), 0.6, '#B98522')
    for i, (right, up) in enumerate(((0.5, 10), (2.5, 11), (1.5, 12.5), (3.2, 13.6), (2.6, 15.2))):
        blob(right, 8.4, up, 1.5, '#E0A820', high=1.4, turn=i)


def milk():
    bottle('#FBFAF2', '#3F6F9F', '#8FC0DC', '#F4F6F2')
    blob(0, 8.6, 11, 2.6, WHITE, high=1.3)


def mozzarella():
    deep_bowl('#3F6F9F', '#CFE6F0', 15)
    for right, front, up in ((-6, -2, 11), (6, -1, 11), (0, 5, 11.5)):
        blob(right, front, up, 6.2, WHITE, high=0.9)
    leaf(1, -4, 15, 1.1, 0.4)


def pointed_leaf(right, front, up, length, lean, color):
    """A leaf that faces the viewer, from its stalk at this point to a tip; `lean` turns it from upright."""
    def turned(points):
        return [(x * math.cos(lean) + z * math.sin(lean), z * math.cos(lean) - x * math.sin(lean)) for x, z in points]

    half = [(0.2, 0), (0.36, 0.18), (0.4, 0.42), (0.3, 0.68), (0.14, 0.86)]
    outline = [(0, 0), *half, (0, 1), *((-x, z) for x, z in reversed(half))]
    flag(right, front, up, turned([(x * length, z * length) for x, z in outline]), color)
    flag(right, front + 0.4, up, turned([(-0.4, 1), (0.4, 1), (0, length * 0.82)]), '#8CC25A')


def basil():
    rod((0, 0, 0), (0, 0, 17), 1.1, '#4E8A2C')
    for i, (up, length, lean, color) in enumerate(((15, 17, -0.15, '#3E8A30'), (8, 16, -1.25, BASIL), (8, 16, 1.2, BASIL),
                                                  (3, 14, -2.0, '#3E8A30'), (3, 14, 1.9, '#3E8A30'), (12, 12, 0.6, '#55A03A'))):
        pointed_leaf(0, i * 0.5, up, length, lean, color)


def mushrooms():
    mushroom(-7, -1, 0, 2.0)
    mushroom(9, -2, 0, 1.6)
    mushroom(3, 7, 0, 1.3)


def cream():
    """A small jug filled up, with a whipped crown."""
    jug(0, 0, 0)
    for radius, up in ((3.2, 10.2), (2.2, 12), (1.2, 13.4)):
        blob(0, 0, up, radius, '#FFF3CE', high=0.75)


def garland():
    """A short length of the garland: the whole one is too thin to read at this size."""
    colors = ('#FF5A3C', '#FFC22E', '#57B84E', '#3F9BE0', '#FF7AB0')
    points = [(-24 + i * 4, 0, 18 - 9 * math.sin(math.pi * i / 12)) for i in range(13)]
    for a, b in zip(points, points[1:]):
        rod(a, b, 0.8, '#35454B')
    for color, (right, _, up) in zip(colors, points[2::2]):
        disc(right, 0.5, up - 2, 2, 3, BRASS, bevel=0.5)
        bulb = blob(right, 0.5, up - 8, 4.2, color, high=1.35)
        bulb.data.materials[0] = lit(color, 0.7, 0.55)


def recipe_book(color, emblem):
    """A closed book seen from the front: the decor sheet's standing one reads as a box this small."""
    def cover(px):
        box(px(2.5, -2.5, -4), px(32, 42, 8), '#F4EBD6', bevel=1 / PX)
        box(px(4, -4, -9), px(33, 43, 2), color, bevel=1 / PX)
        box(px(0, 0, 1), px(33, 43, 3), color, bevel=1.5 / PX)
        box(px(-13, 0, 3), px(2, 43, 1), BRASS, bevel=0.3 / PX, metallic=0.6)
        box(px(8, -25, 0), px(4, 12, 1), '#C2104F', bevel=0.3 / PX)
        emblem(px)

    return facing(cover)


def round_mark(px, right, up, wide, high, color, toward=4.0):
    ball(px(right, up, toward), 1 / PX, color, scale=(wide, high, 2))


def breakfast_emblem(px):
    round_mark(px, 2, 4, 11, 9.5, WHITE)
    round_mark(px, 7, 0, 6, 5.5, WHITE)
    round_mark(px, 2, 4.5, 4.5, 4.5, '#FF9E12', 6)


def italian_emblem(px):
    round_mark(px, 2, 2, 10, 9, TOMATO)
    for right, up, wide, high in ((-2.5, 11, 5.5, 2.8), (6.5, 11.5, 5.5, 2.8), (2, 13, 2.2, 4)):
        round_mark(px, right, up, wide, high, LEAF, 6)


def chalkboard():
    """The shop's board with a few chalk lines, so it does not read as an empty frame."""
    DECOR['chalkboard'][0]()
    import bpy
    turned = bpy.data.objects['facing']
    for up, wide, left in ((17, 30, -19), (6, 40, -21), (-5, 24, -19), (-16, 35, -20)):
        chalk = box(((left + wide / 2) / PX, up / PX, 3 / PX), (wide / PX, 3 / PX, 0.5 / PX), '#F4F1E8', bevel=1 / PX)
        chalk.parent = turned


def pro_knife():
    """The knife of the decor sheet, stood on the slant to fill a square."""
    import bpy
    from mathutils import Matrix, Vector

    knife()
    bpy.context.view_layer.update()
    # About the line of sight of the camera, so only the picture turns.
    sight = Vector((-1, 1, -math.sqrt(2 / 3))).normalized()
    turn = Matrix.Rotation(math.radians(40), 4, sight)
    for obj in [obj for obj in bpy.data.objects if not obj.parent]:
        obj.matrix_world = turn @ obj.matrix_world


INGREDIENTS = {
    'tea': tea, 'water': water, 'bread': bread, 'cheese': cheese, 'eggs': eggs, 'butter': butter, 'tomato': tomato,
    'cucumber': cucumber, 'oil': oil, 'pasta': pasta, 'carrot': carrot, 'potato': potato, 'broth': broth, 'flour': flour,
    'milk': milk, 'mozzarella': mozzarella, 'basil': basil, 'mushrooms': mushrooms, 'cream': cream,
}
# The item's ID in the game: its model. The rest share their name with a piece of the decor sheet.
ITEMS = {
    'breakfast-book': recipe_book('#5B7F9C', breakfast_emblem),
    'italian-book': recipe_book('#4F7B45', italian_emblem),
    **{name: DECOR[name][0] for name in (
        'auto-stop-list', 'comfy-chairs', 'plant', 'ficus', 'lamp', 'family-photos',
        'painting', 'record-player', 'sideboard', 'dishwasher', 'e-queue')},
    'containers': DECOR['container'][0],
    'chalkboard': chalkboard,
    'garland': garland,
    'pro-knife': pro_knife,
    'second-burner': STATIONS['stove2'][0],
}
# Each keeps the light of the sheet its model is from: the furniture's, or the food's, which is the default here.
ROOM_LIT = tuple(f'item-{name}' for name, build in ITEMS.items()
                 if name == 'second-burner' or (name in DECOR and name not in VIVID and build is DECOR[name][0]))

# frame: builder
ICONS = {
    **{f'ingredient-{name}': build for name, build in INGREDIENTS.items()},
    **{f'item-{name}': build for name, build in ITEMS.items()},
    **{f'dish-{name.removeprefix("food-")}': build for name, build in FOOD.items() if not name[-1].isdigit() and not name.endswith(('-burnt', '-heating'))},
    **MARKS,
}
