"""The food sheet: each dish as it is served, and as it looks before that.

Plated food is in crockery, food that is not cooked yet lies on a wooden board or in a mixing bowl, and
cooked food that is not plated is still in its iron. `food-<dish>` is the served dish and
`food-<dish>-<n>` the same after n steps of its recipe, not counting the taking: `-0` is the raw tray
`-heating` the iron while it is not ready and `-burnt` what is left there. A family dish carries a heart.
Trays, pans and kettles lie along the grid of the room, each over the middle of the frame, so that the
iron stands on the middle of its burner.

Everything is measured in px of the 36×27 frame. `at(right, front, up)` places a point as the camera
sees it: to the right of the screen, towards the viewer and up from the table."""
import math
import random

from corner import IRON, surface
from render import PX, ball, box, cylinder, finish, material, ring
from stations import PORCELAIN, kettle

U = 0.94 / PX  # a little inside the frame, so tall food and handles fit
FACING = math.pi / 4  # the turn that lines a shape up with the screen
IRON_SIZE = 1.1  # how large the game draws iron beside its frame; FOOD.iron in BistroScene.ts is the same number

BOARD = lambda: surface('board', '#B07C44', '#D6A866', 9, 0.8, (1, 8, 8))
CRUST, CRUMB, TOASTED = '#9A5A22', '#F3D9A0', '#D08A38'
TOMATO, CHEESE, BASIL, WHITE = '#C9311F', '#FFC22E', '#2F7A2C', '#FFFDF2'
CUCUMBER, CARROT, POTATO, PASTA = '#CFE89C', '#EE7A1C', '#E9CB84', '#EFB833'


def at(right, front, up):
    half = math.sqrt(0.5)
    return (right + front) * half * U, (right - front) * half * U, up * U


def disc(right, front, up, radius, height, color, bevel=0.5, tilt=0.0, roughness=0.6):
    """A flat round thing; `tilt` leans it to the right."""
    return cylinder(at(right, front, up), radius * U, height * U, color, bevel=bevel * U,
                    roughness=roughness, rotation=(0, tilt, FACING))


def block(right, front, up, wide, deep, high, color, turn=0.0, bevel=0.5):
    return box(at(right, front, up), (wide * U, deep * U, high * U), color, bevel=bevel * U, turn=FACING + turn)


def blob(right, front, up, radius, color, wide=1.0, deep=1.0, high=1.0, turn=0.0):
    return ball(at(right, front, up), radius * U, color, scale=(wide, deep, high), rotation=(0, 0, FACING + turn))


def hoop(right, front, up, radius, thickness, color, standing=False, metallic=0.0):
    obj = ring(at(right, front, up), round(radius * U, 4), round(thickness * U, 4), color, 0.5, metallic)
    if standing:
        obj.rotation_euler = (math.pi / 2, 0, FACING)
    return obj


def rod(a, b, radius, color, metallic=0.0):
    """A round stick from one screen point to another."""
    from mathutils import Vector

    start, end = Vector(at(*a)), Vector(at(*b))
    way = end - start
    return cylinder(tuple((start + end) / 2), radius * U, way.length, color, bevel=radius * U * 0.6,
                    metallic=metallic, rotation=way.to_track_quat('Z', 'Y').to_euler())


def prism(points, up, height, color):
    """A slab of any outline; `points` are (right, front) pairs, anticlockwise as seen from above."""
    import bpy

    count = len(points)
    corners = [at(right, front, up) for right, front in points]
    corners += [(x, y, z + height * U) for x, y, z in corners]
    faces = [tuple(range(count - 1, -1, -1)), tuple(range(count, count * 2))]
    faces += [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)]
    mesh = bpy.data.meshes.new('prism')
    mesh.from_pydata(corners, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('prism', mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, color, 0.6, 0, 0.45 * U)


def arranged(build, turn=0.0, size=1.0):
    """Builds something, then turns and scales the whole of it about the middle of the frame."""
    import bpy
    from mathutils import Matrix

    before = set(bpy.data.objects)
    build()
    bpy.context.view_layer.update()
    whole = Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(size, 4)
    for obj in set(bpy.data.objects) - before:
        obj.matrix_world = whole @ obj.matrix_world


def on_grid(build):
    """What was laid out facing the viewer, turned onto the grid of the room and cut down to its frame."""
    return lambda: arranged(build, -FACING, 0.86)


def curls(up, spread, color, tall=(12, 15, 12), thick=1.15):
    """Wavy lines rising off something, larger than life to be seen across the room."""
    import bpy

    for i, high in enumerate(tall):
        line = bpy.data.curves.new('curl', 'CURVE')
        line.dimensions, line.bevel_depth, line.bevel_resolution, line.use_fill_caps = '3D', thick * U, 3, True
        path = line.splines.new('POLY')
        steps, dx = 24, (i - (len(tall) - 1) / 2) * spread
        path.points.add(steps)
        for n in range(steps + 1):
            t = n / steps
            path.points[n].co = (*at(dx + math.sin(t * math.tau) * 2.1, 0, up + t * high), 1)
        obj = bpy.data.objects.new('curl', line)
        obj.data.materials.append(material(color))
        bpy.context.collection.objects.link(obj)


# Crockery and kitchen things.

def plate(color=PORCELAIN, rim='#6F8FA6', radius=16.5):
    disc(0, 0, 0.9, radius, 1.8, color, bevel=0.8)
    hoop(0, 0, 1.8, radius - 1.8, 0.55, rim)


def deep_bowl(color, liquid, radius=15.5):
    disc(0, 0, 0.8, radius * 0.7, 1.6, color)
    disc(0, 0, 5.2, radius, 8, color, bevel=3.6)
    hoop(0, 0, 9.2, radius - 1.3, 1.2, color)
    disc(0, 0, 9.0, radius - 2, 0.8, liquid, bevel=0.2)


def board(handle=False):
    wood = BOARD()
    block(-1 if handle else 0, 0, 1.3, 29 if handle else 33, 20, 2.6, '#808080', bevel=1.6).data.materials[0] = wood
    if handle:
        block(14.5, 0, 1.3, 7, 4.5, 2.2, '#808080', bevel=1.4).data.materials[0] = wood


def mixing_bowl(batter):
    """A wide crock of batter with the whisk still in it."""
    disc(0, 0, 0.8, 10, 1.6, '#C7693F')
    disc(0, 0, 6, 14.5, 10.5, '#C7693F', bevel=4.5)
    hoop(0, 0, 11, 13.2, 1.3, '#E08A5C')
    disc(0, 0, 10.7, 12.4, 0.8, batter, bevel=0.2)
    rod((2, 1, 9), (13, -2, 18), 1.2, '#B98552')
    for lean in (-2.2, 0, 2.2):
        rod((2, 1, 11), (6 + lean, -0.3, 16), 0.45, '#8C979C', metallic=0.8)


def frying_pan():
    """Over the middle of the frame, its handle along the room's grid to the lower right."""
    iron = IRON()
    disc(0, 0, 2.6, 12.6, 5.2, '#808080', bevel=1.6).data.materials[0] = iron
    hoop(0, 0, 5.2, 11.6, 1.1, '#3A4246', metallic=0.6)
    disc(0, 0, 5.1, 10.6, 0.6, '#59656B', bevel=0.2)
    rod((8, 8, 4.5), (15, 15, 7.5), 1.7, '#23282B', metallic=0.4)


def pot(liquid):
    iron = IRON()
    disc(0, 0, 6.5, 13.5, 13, '#808080', bevel=2.4).data.materials[0] = iron
    for side in (-1, 1):
        hoop(side * 14, 0, 10, 2.8, 1.2, '#2B3134', standing=True, metallic=0.5)
    hoop(0, 0, 13, 12.4, 1.2, '#59656B', metallic=0.7)
    disc(0, 0, 12.9, 11.6, 0.8, liquid, bevel=0.2)


# What goes into dishes.

def heart():
    """The family book's mark, on a pick at the upper right."""
    rod((10, -2, 3), (12, -2.5, 11), 0.6, '#B98552')
    for size, front, color in ((1.3, -2.7, WHITE), (0.95, -1.7, '#C2104F')):
        outline = [(0, -3.6), (3.8, 0), (4.0, 2.0), (2.4, 3.3), (0.9, 2.9), (0, 1.8),
                   (-0.9, 2.9), (-2.4, 3.3), (-4.0, 2.0), (-3.8, 0)]
        flag(12, front, 13, [(x * size, z * size) for x, z in outline], color)


def flag(right, front, up, outline, color):
    """A flat shape that stands facing the viewer."""
    import bpy

    corners = [at(right + x, front, up + z) for x, z in outline]
    mesh = bpy.data.meshes.new('flag')
    mesh.from_pydata(corners, [], [tuple(range(len(corners)))])
    mesh.update()
    obj = bpy.data.objects.new('flag', mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, color, 0.7, 0, 0)


def leaf(right, front, up, size=1.0, turn=0.0, color=BASIL):
    blob(right, front, up, 3.4 * size, color, wide=1.35, deep=0.75, high=0.35, turn=turn)


def cubes(places, up, color, side=4.2):
    for i, (right, front) in enumerate(places):
        block(right, front, up, side, side, side * 0.85, color, turn=i * 0.7, bevel=0.9)


def rounds(places, up, color, rim, radius=3.8):
    for right, front in places:
        disc(right, front, up, radius, 1.8, rim)
        disc(right, front, up + 0.6, radius * 0.72, 1.4, color, bevel=0.3)


def nest(color, up, radius=9.5, count=26, center=0.0):
    """A mound of long pasta."""
    for i in range(count):
        high = i / count
        spread = radius * (0.55 - 0.4 * high)
        turn = i * 2.4
        hoop(center + math.cos(turn) * spread, math.sin(turn) * spread, up + high * 7,
             radius * (0.55 - 0.25 * high), 0.75, color)


def dry_pasta(right, front, up):
    for i in range(9):
        dx, dz = (i % 3 - 1) * 1.3, (i // 3) * 1.2
        rod((right - 7, front + dx + 1.5, up + dz), (right + 7, front + dx - 1.5, up + dz), 0.6, PASTA)


def mushroom(right, front, up, size=1.0):
    disc(right, front, up + 2 * size, 2 * size, 4 * size, '#F1E3C8', bevel=1)
    blob(right, front, up + 4.6 * size, 4.6 * size, '#8B5432', high=0.62)


def mushroom_slice(right, front, up):
    blob(right, front, up, 3.6, '#8B5432', wide=1.2, deep=0.9, high=0.3)
    blob(right, front + 0.3, up + 0.7, 2.8, '#F1E3C8', wide=1.2, deep=0.8, high=0.3)
    block(right, front + 2.6, up + 0.5, 2.2, 3.4, 1.4, '#F1E3C8')


def bread_slice(right, front, up, side=17.0, turn=0.25, face=CRUMB, thick=4.0, crust=CRUST):
    block(right, front, up, side, side, thick, crust, turn=turn, bevel=2)
    block(right, front, up + thick / 2, side - 2.6, side - 2.6, 0.8, face, turn=turn, bevel=1.4)
    return up + thick / 2 + 0.4


def grill_marks(right, front, up, length, turn=-0.55, color='#7C3F14'):
    for offset in (-4, 0, 4):
        block(right + offset * 0.9, front - offset * 0.5, up, 1.4, length - abs(offset) * 0.8, 0.5, color, turn=turn, bevel=0.2)


def jug(right, front, up, color=PORCELAIN):
    disc(right, front, up + 4.5, 3.8, 9, color, bevel=1.5)
    hoop(right + 4, front, up + 5, 2.4, 0.8, color, standing=True)
    disc(right, front, up + 9, 2.8, 0.6, WHITE, bevel=0.1)
    hoop(right, front, up + 6, 3.8, 0.7, '#4C6F8C')


# The dishes as they are served.

def tea():
    disc(0, 0, 0.9, 13, 1.8, PORCELAIN, bevel=0.8)
    hoop(0, 0, 1.8, 11, 0.6, '#6F8FA6')
    disc(-1, 0, 8.5, 8.2, 14, PORCELAIN, bevel=2.2)
    hoop(-1, 0, 11.5, 8.2, 0.9, '#3F6F9F')
    hoop(8.6, 0, 9, 4.2, 1.5, PORCELAIN, standing=True)
    disc(-1, 0, 15.6, 6.6, 0.5, '#8A3D10', bevel=0.1, roughness=0.3)


def toast():
    plate()
    top = bread_slice(0, 0, 4, 19)
    block(0, 0, top + 0.7, 14.5, 14.5, 1.6, CHEESE, turn=0.25, bevel=0.8)
    grill_marks(0, 0, top + 1.7, 13)


def fried_eggs():
    plate('#3F6182', '#BFD3E0')
    for right, front, turn in ((-6, 1.5, 0.3), (6, -1, -0.5)):
        blob(right, front, 2.6, 7.4, WHITE, wide=1.1, deep=1.0, high=0.22, turn=turn)
        blob(right + 3, front + 3, 2.5, 3.8, WHITE, high=0.3)
        blob(right, front, 4.4, 3.7, '#FF9E12', high=0.75)


def salad():
    disc(0, 0, 0.8, 10, 1.6, '#8A5128')
    disc(0, 0, 4.6, 16, 7.6, '#9C5F30', bevel=3.6)
    hoop(0, 0, 8.4, 14.8, 1.2, '#B97C45')
    random.seed(5)
    for i in range(16):
        turn, spread = i * 2.4, 11 * math.sqrt((i + 0.5) / 16)
        right, front, up = math.cos(turn) * spread, math.sin(turn) * spread * 0.85, 14 - spread * 0.45
        if i % 3 == 0:
            blob(right, front, up, 3.8, TOMATO, high=0.85)
        elif i % 3 == 1:
            rounds([(right, front)], up, CUCUMBER, '#2F6B2A', 4.2)
        else:
            leaf(right, front, up - 0.5, 1.2, turn, '#6DA332')


def pasta():
    plate()
    nest(PASTA, 3, 13)
    blob(0, 0, 11.5, 6.2, '#B9240F', high=0.55)
    for right, front in ((-4, 2), (3.5, 3), (4.5, -2)):
        blob(right, front, 11, 2.4, '#C9311F')
    leaf(1, -0.5, 15, 0.9, 0.5)


def soup():
    rod((5, -1, 9), (16.5, -4, 16), 1.3, '#C3CCD0', metallic=0.85)
    deep_bowl('#2F7F86', '#D9661A')
    rounds([(-6, -1), (4, 3)], 9.8, '#FFA438', '#E07414', 3.3)
    cubes([(1, -4), (-2, 4), (7, -1)], 9.8, POTATO, 3.4)
    for right, front in ((-2, -1), (-7, 3), (3, 0)):
        leaf(right, front, 10.4, 0.6, right, '#3F8A28')


def pancakes():
    plate()
    for i in range(5):
        shift = (0.5, -0.6, 0.3, -0.2, 0.4)[i]
        disc(shift, 0, 3 + i * 2.5, 11.5, 2.4, '#B06A24', bevel=1.1)
        disc(shift, 0, 3.9 + i * 2.5, 10, 1.2, '#EDBB62', bevel=0.4)
    disc(0, 0, 15.2, 7.5, 0.8, '#7A3608', bevel=0.3, roughness=0.3)
    for right, high in ((-7, 6), (6.5, 9)):
        block(right, 7.2, 14.2 - high / 2, 1.8, 1.8, high, '#7A3608', bevel=0.8)
    block(0.5, -0.5, 16.4, 5, 5, 3, '#FFE56A', turn=0.4)


def sandwich_half(points, up, toasted=True, thick=1.0):
    """A cut triangle: bread, tomato, cheese and bread again."""
    bread = TOASTED if toasted else '#EBCB8E'
    middle = [sum(values) / 3 for values in zip(*points)]
    wider = [(x + (x - middle[0]) * 0.08, y + (y - middle[1]) * 0.08) for x, y in points]
    prism(points, up, 3.6 * thick, bread)
    prism(wider, up + 3.6 * thick, 2.4 * thick, TOMATO)
    prism(wider, up + 6 * thick, 2.4 * thick, CHEESE)
    prism(points, up + 8.4 * thick, 3.6 * thick, bread)
    if toasted:
        for offset in (-2.2, 1.8):
            block(middle[0] + offset, middle[1] - offset * 0.4, up + 12 * thick + 0.1, 1.2, 7, 0.5, '#7C3F14', turn=-0.6, bevel=0.2)
    return middle


def hot_sandwich():
    plate()
    sandwich_half([(-15, -4), (-1, -4), (-3, 9)], 1.8)
    sandwich_half([(1, -8), (15, -3), (4, 6)], 1.8)


def caprese_slices(up, lean):
    for i, color in enumerate((TOMATO, WHITE, TOMATO, WHITE, TOMATO)):
        right = -10 + i * 5
        disc(right, -(i - 2) * 0.9, up + i * 0.12, 6.4, 2.6, color, bevel=1, tilt=lean)


def caprese():
    plate('#39464E', '#8FA3AE')
    caprese_slices(5.2, -0.5)
    leaf(-5, 2, 10, 1.15, 0.6)
    leaf(5, -1, 10, 1.15, -0.5)


def bruschetta_slices(up, bread=TOASTED, topped=True, places=((-7.5, 1), (7, -1))):
    for right, front in places:
        blob(right, front, up + 1.6, 6.2, CRUST, wide=1.0, deep=1.6, high=0.42, turn=-0.5)
        blob(right, front, up + 2.6, 5.2, bread, wide=1.0, deep=1.65, high=0.36, turn=-0.5)
        if not topped:
            continue
        cubes([(right - 2.4, front - 3.5), (right + 1.8, front - 1), (right - 1.5, front + 2.4),
               (right + 2, front + 4.5)], up + 5.4, TOMATO, 3.4)
        leaf(right, front - 0.5, up + 8, 0.7, right)


def bruschetta():
    plate()
    bruschetta_slices(1.4)


def mushroom_pasta():
    deep_bowl('#6B3F70', '#E8D29A', 16)
    nest('#FBE9B0', 8.4, 13, 16)
    mushroom(-6.5, 1, 9, 1.0)
    mushroom(6, 3, 8.5, 0.9)
    mushroom(1, -2, 9, 1.0)
    for right, front in ((-1, 3), (8, -1)):
        leaf(right, front, 13, 0.55, right, '#3F8A28')


def round_pizza(up, crust, sauce, cheese, right=0.0, radius=17.0):
    disc(right, 0, up + 1.1, radius, 2.2, crust, bevel=0.9)
    hoop(right, 0, up + 2.2, radius - 1.9, 1.9, crust)
    disc(right, 0, up + 2.5, radius - 3.4, 0.8, sauce, bevel=0.2)
    for x, y in ((-7, -2), (1, -6), (6.5, 1), (-2, 5), (0, -0.5)):
        blob(right + x * radius / 17, y * radius / 17, up + 3, 3.3, cheese, high=0.34)
    for x, y, turn in ((-3, -3, 0.5), (4, 5, -0.6), (6, -4, 1.4)):
        leaf(right + x * radius / 17, y * radius / 17, up + 4.2, 0.85, turn)


def pizza():
    """Cut, on a plate, whose rim shows around it."""
    plate()
    round_pizza(1.6, '#C07C30', '#B82C14', WHITE, 0, 13.6)
    for turn in (0.35, 1.4, 2.45):
        block(0, 0, 5.1, 0.9, 27, 0.7, '#5A1E0A', turn=turn, bevel=0.1)


def salad_cucumber_basil():
    plate()
    for i in range(7):
        turn = i * math.tau / 7 + 0.2
        disc(math.cos(turn) * 9.5, math.sin(turn) * 9.5, 3.4, 4.8, 2.4, TOMATO, bevel=1)
        disc(math.cos(turn) * 9.5, math.sin(turn) * 9.5, 4.8, 2.4, 0.5, '#E8674A', bevel=0.1)
    for i in range(6):
        turn = i * math.tau / 6
        leaf(math.cos(turn) * 4, math.sin(turn) * 3, 7.5 + i % 2 * 1.5, 1.45, turn)
    for right, front, up in ((-1.5, 0, 12), (2.5, -1, 14), (0, 1, 16)):
        leaf(right, front, up, 1.15, right * 0.7, '#3E9236')
    heart()


def soup_water_milk():
    # A handled crock gives the family soup a different outline from the spoon bowl.
    deep_bowl('#A9492C', '#FFF3D6', 13)
    for side in (-1, 1):
        hoop(side * 13, 0, 6, 3.4, 1.2, '#A9492C', standing=True)
    hoop(0, 0, 9.4, 11.3, 0.7, '#F2C9A8')
    for right, front in ((-6, -1), (1, 3), (5, -3)):
        rounds([(right, front)], 9.6, '#FFA438', '#E07414', 2.2)
    for right, front in ((-1, -3), (-5, 4), (6, 2), (0, 0)):
        leaf(right, front, 10, 0.5, right, '#3F8A28')
    heart()


def toast_cheese_mozzarella():
    plate()
    top = bread_slice(-0.5, 0, 4, 19)
    for right, front in ((-4.5, -2.5), (3.5, 2)):
        blob(right, front, top + 0.6, 6.8, WHITE, wide=1.05, high=0.35)
        disc(right + 1, front, top + 2.8, 1.5, 0.4, '#D99A45', bevel=0.1)
    for right, front, high in ((-7, 6.5, 6), (6, 6.5, 4.5)):
        block(right, front, top - high / 2 + 0.6, 3, 2.4, high, WHITE, bevel=1.1)
    heart()


def pancakes_milk_cream():
    plate()
    # Folded pancakes fan out around the cream, unlike the tall round stack.
    for points in ([(-14, -3), (-2, -8), (-4, 6)],
                   [(-3, -8), (12, -5), (4, 6)],
                   [(-8, 2), (7, 0), (2, 10)]):
        prism(points, 2.2, 2.4, '#C98A38')
    for radius, up in ((6.8, 5.5), (4.8, 8), (2.8, 10)):
        blob(-1, 0, up, radius, WHITE, high=0.62)
    blob(-1, 0, 12, 2, TOMATO)
    heart()


# Before they are served. On the board or in the mixing bowl they are raw.

def pale_toast(up, side):
    """Bread not toasted yet, under a slice of cheese that still has its corners."""
    top = bread_slice(0, 0, up, side, face='#FBEFCF', crust='#DDBB80')
    block(0, 0, top + 0.6, side * 0.58, side * 0.58, 1.6, '#FFDD78', turn=0.25 + FACING, bevel=0.3)


def raw_toast():
    board()
    pale_toast(4.6, 17)


def raw_mozzarella_toast():
    board()
    top = bread_slice(0, 0, 4.6, 18)
    for right, front in ((-3.6, -2), (3.6, 2)):
        disc(right, front, top + 1.4, 5.4, 2.8, WHITE, bevel=1)


def chopped_salad():
    board()
    cubes([(-11, -1), (-7, 3), (-6, -3), (-9, 1)], 4.6, TOMATO, 4.6)
    cubes([(-8, 0)], 8, TOMATO, 4.2)
    rounds([(4, -3), (9, 2), (11, -2), (3, 3)], 3.6, CUCUMBER, '#2F6B2A', 4.2)
    rounds([(7, 0)], 5.8, CUCUMBER, '#2F6B2A', 4.2)


def chopped_salad_basil():
    board()
    cubes([(-11, -1), (-7, 3), (-6, -3), (-9, 1), (-3, 1)], 4.6, TOMATO, 4.6)
    cubes([(-8, 0)], 8, TOMATO, 4.2)
    for right, front, turn in ((5, -2, 0.3), (10, 1, -0.6), (6, 3, 1.2), (11, -3, 0.9)):
        leaf(right, front, 4, 1.3, turn)
    leaf(8, 0, 6, 1.3, -0.2)
    heart()


def chopped_pasta():
    board()
    dry_pasta(-2, -5, 3.8)
    cubes([(3, 3), (8, 4), (11, 0), (7, -1), (-10, 3), (-5, 4)], 4.6, TOMATO)


def cooked_soup_base(milk=False):
    board()
    rounds([(-11, -2), (-7, 2), (-5, -3), (-10, 3)], 3.6, '#FFA438', '#E07414', 3.6)
    cubes([(3, 3), (8, 1), (4, -2), (10, -3)], 4.6, POTATO)
    if milk:
        jug(10.5, 2, 2.4)
        heart()
    else:
        cubes([(11, 3)], 4.6, POTATO)
        leaf(-1, 1, 3.6, 0.9, 0.4, '#3F8A28')


def chopped_soup():
    cooked_soup_base()


def chopped_milk_soup():
    cooked_soup_base(milk=True)


def chopped_sandwich():
    board()
    bread_slice(-9, -1, 4.2, 11, 0.3, thick=3.2)
    prism([(-1, -5), (8, -2), (-1, 3)], 2.6, 5, CHEESE)
    for right, front in ((8, 4), (11, -1), (4, 5)):
        disc(right, front, 3.6, 4.2, 1.8, TOMATO)
        disc(right, front, 4.7, 2, 0.5, '#E8674A', bevel=0.1)


def raw_sandwich():
    board()
    sandwich_half([(-13, -4), (1, -4), (-2, 8)], 2.6, toasted=False)
    sandwich_half([(2, -7), (15, -3), (5, 5)], 2.6, toasted=False)


def sliced_caprese():
    board()
    for i in range(3):
        disc(-11 + i * 3.6, 0, 4.4 + i * 0.1, 5.4, 2.2, TOMATO, bevel=0.9, tilt=-0.45)
        disc(3.5 + i * 3.6, 0, 4.4 + i * 0.1, 5.4, 2.2, WHITE, bevel=0.9, tilt=-0.45)
    leaf(0, 5.5, 3.6, 0.9, 0.3)


def chopped_bruschetta():
    board()
    blob(-7, -2, 6, 5, TOASTED, wide=2.1, deep=1.0, high=0.75, turn=0.25)
    cubes([(4, 3), (8, 4), (11, 1), (7, 0)], 4.4, TOMATO, 3.6)
    for right, front in ((9, -4), (4, -3)):
        leaf(right, front, 3.6, 1.1, right)


def raw_bruschetta():
    board()
    bruschetta_slices(2.4, '#F6E2B4')


def sliced_mushrooms():
    board()
    dry_pasta(-1, -5, 3.8)
    for right, front in ((-10, 2), (-3, 3), (4, 2), (10, -1)):
        mushroom_slice(right, front, 3.6)
    jug(10.5, 3, 2.4, '#D8C9A8')


def pancake_batter():
    mixing_bowl('#F2D27A')


def cream_batter():
    mixing_bowl('#FFF2C8')
    jug(-13, 6, 0)
    heart()


def raw_pizza():
    board(handle=True)
    round_pizza(2.4, '#F5DFAE', '#D8492C', WHITE, -2, 13.5)


# Cooked, and still in the iron.

def still_kettle():
    arranged(kettle, size=1 / IRON_SIZE)


def steaming_kettle():
    arranged(lambda: kettle(steam=True), size=1 / IRON_SIZE)


EGGS_IN_PAN = ((-4.6, 2.2), (4.6, -1.8))


def heating_eggs():
    """The white is still clear: the iron shows through it, and only the yolks stand out."""
    frying_pan()
    for right, front in EGGS_IN_PAN:
        blob(right, front, 5.5, 5.4, '#7F8E91', wide=1.1, high=0.12)
        blob(right - 1.6, front - 2.4, 6, 1.5, '#C5D0D0', wide=1.5, high=0.25)
        blob(right, front, 6.8, 2.7, '#FFB02E', high=0.75)


def heated_eggs():
    frying_pan()
    for right, front in EGGS_IN_PAN:
        # Browned lace round a thick white.
        blob(right, front, 5.5, 6.1, '#C98A45', wide=1.1, high=0.14)
        blob(right, front, 5.9, 5.6, WHITE, wide=1.1, high=0.26)
        blob(right, front, 7.4, 3.0, '#FF9E12', high=0.75)


def heating_toast():
    frying_pan()
    pale_toast(7.2, 13.6)


def heated_toast():
    frying_pan()
    top = bread_slice(0, 0, 7.2, 13.6, face=TOASTED)
    block(0, 0, top + 0.4, 13, 13, 1.4, CHEESE, turn=0.25, bevel=0.6)
    # The cheese has run over the front edge.
    for right, front, high in ((-2.6, 7.6, 3), (4.8, 5.7, 2.2)):
        block(right, front, top + 0.6 - high / 2, 3, 1, high, CHEESE, turn=0.25, bevel=0.45)
    grill_marks(0, 0, top + 1.3, 11)


def heated_mozzarella_toast():
    frying_pan()
    top = bread_slice(0, 0, 7.4, 14)
    blob(0, 0, top + 0.5, 6.4, WHITE, high=0.34)
    disc(1, 0, top + 2.7, 1.5, 0.4, '#D99A45', bevel=0.1)
    heart()


def heated_pasta():
    pot('#E8C986')
    for right, front in ((-4, -2), (2, 2), (5, -3), (-4, 4)):
        hoop(right, front, 13.6, 3.2, 0.8, PASTA)
    cubes([(-7, 2), (0, 3), (-2, -3)], 14, TOMATO, 3.2)


def heated_mushroom_pasta():
    pot('#E8D29A')
    for right, front in ((-4, -2), (3, 2), (5, -3)):
        hoop(right, front, 13.6, 3.2, 0.8, '#FBE9B0')
    mushroom(-5.5, 1, 10, 0.85)
    mushroom(4.5, 1, 10, 0.8)
    mushroom(-0.5, -4, 10, 0.85)


def heated_soup():
    pot('#D9661A')
    rounds([(-5, -1), (4, 2)], 13.8, '#FFA438', '#E07414', 3)
    cubes([(1, -3), (-2, 3)], 13.8, POTATO, 3)


def heated_milk_soup():
    pot('#FFF3D6')
    rounds([(-5, -1), (4, 2), (1, -3)], 13.8, '#FFA438', '#E07414', 2.2)
    heart()


def heated_pancakes():
    frying_pan()
    for i in range(3):
        disc((0.6, -0.5, 0.2)[i], 0, 6.6 + i * 2.6, 9.6, 2.2, '#B06A24', bevel=1)
        disc((0.6, -0.5, 0.2)[i], 0, 7.4 + i * 2.6, 8.2, 1.1, '#EDBB62', bevel=0.4)


def heated_cream_pancakes():
    heated_pancakes()
    heart()


def heated_sandwich():
    frying_pan()
    sandwich_half([(-10.4, -3), (-0.4, -3), (-2.4, 7)], 5.4, thick=0.7)
    sandwich_half([(0.6, -5), (10.6, -1), (2.6, 6)], 5.4, thick=0.7)


def heated_bruschetta():
    frying_pan()
    bruschetta_slices(4.2, places=((-4.8, 0.5), (4.8, -0.5)))


def lid():
    """A glass lid on the pan: its steel rim, two ribs and a knob, with the food seen through."""
    hoop(0, 0, 10.5, 11.4, 1.5, '#E6ECEA', metallic=0.85)
    for end in (-11.4, 11.4):
        rod((end, 0, 10.5), (0, 0, 16), 1.3, '#E6ECEA', metallic=0.85)
    blob(0, 0, 17, 3.2, '#23282B', high=0.8)


def baked_pizza():
    """Baked in the covered pan."""
    frying_pan()
    round_pizza(4.6, '#C07C30', '#B82C14', WHITE, 0, 10.2)
    lid()


# Pale, uncooked food in the same iron before it is ready.
def heating_pasta(mushrooms=False):
    pot('#E4D7B4')
    dry_pasta(0, 0, 14)
    if mushrooms:
        mushroom_slice(-5, 3, 14)
        mushroom_slice(5, -2, 14)
    else:
        cubes([(-5, 3), (5, -2)], 14, TOMATO, 3.2)


def heating_soup(milk=False):
    pot('#F5E9D1' if milk else '#E8C58D')
    rounds([(-5, -1), (4, 2)], 13.8, CARROT, '#E07414', 3)
    cubes([(1, -3), (-2, 3)], 13.8, POTATO, 3)
    if milk:
        heart()


def heating_pancakes(cream=False):
    frying_pan()
    disc(0, 0, 5.8, 9.8, 1.2, '#F6E6BD', bevel=0.4)
    if cream:
        heart()


def heating_sandwich():
    frying_pan()
    sandwich_half([(-10.4, -3), (-0.4, -3), (-2.4, 7)], 5.4, toasted=False, thick=0.7)
    sandwich_half([(0.6, -5), (10.6, -1), (2.6, 6)], 5.4, toasted=False, thick=0.7)


def heating_bruschetta():
    frying_pan()
    bruschetta_slices(4.2, '#F6E2B4', places=((-4.8, 0.5), (4.8, -0.5)))


def heating_pizza():
    frying_pan()
    round_pizza(4.6, '#F5DFAE', '#D8492C', WHITE, 0, 10.2)
    lid()


def heating_mozzarella_toast():
    frying_pan()
    top = bread_slice(0, 0, 7.4, 14, face='#FBEFCF', crust='#DDBB80')
    disc(0, 0, top + 1, 5.8, 2, WHITE)
    heart()


# Just taken: everything of the recipe, raw, on one tray, which is turned onto the grid with its load
# (`RAW` below). Tea's load is its kettle from the start.

def serving_tray():
    """A light wooden tray with a raised rim: not the board of cut food or the dark tray of the oven."""
    block(0, 0, 0.8, 30, 19, 1.6, '#808080', bevel=0.8).data.materials[0] = BOARD()
    for front in (-9, 9):
        block(0, front, 2.4, 30, 1.8, 2.6, '#8A5A34', bevel=0.7)
    for right in (-14.4, 14.4):
        block(right, 0, 2.4, 1.8, 19, 2.6, '#8A5A34', bevel=0.7)


def egg(right, front, color='#F4E2C4'):
    blob(right, front, 5.4, 3.5, color, high=1.22)


def butter_pat(right, front):
    block(right, front, 4, 8, 5.5, 4.4, '#FFE56A', turn=0.3, bevel=0.9)


def cheese_wedge(right, front):
    prism([(right - 5, front - 3), (right + 5, front - 1), (right - 4, front + 4)], 1.8, 5.5, CHEESE)


def loaf(right, front, long=1.9):
    blob(right, front, 5, 4.2, CRUST, wide=long, deep=1.0, high=0.85, turn=0.2)
    for offset in (-3.5, 0.5, 4.5):
        block(right + offset, front, 8.4, 1.3, 4.6, 0.7, CRUMB, turn=-0.5, bevel=0.2)


def tomato(right, front, radius=4.4):
    blob(right, front, 1.8 + radius * 0.85, radius, TOMATO, high=0.88)
    leaf(right, front, 1.8 + radius * 1.8, 0.45, right, '#3F8A28')


def cucumber(right, front):
    rod((right - 7, front + 1, 4.4), (right + 7, front - 1, 4.4), 2.7, '#3F7A2C')


def oil_bottle(right, front):
    disc(right, front, 8, 3.1, 12.4, '#A8A52C', bevel=1.2, roughness=0.15)
    disc(right, front, 15.6, 1.3, 3, '#A8A52C', bevel=0.4)
    disc(right, front, 17.6, 1.7, 1.6, '#6B4A2A', bevel=0.3)


def flour_sack(right, front):
    disc(right, front, 6, 4.6, 8.4, '#E6D4B9', bevel=3, roughness=0.95)
    disc(right, front, 11.6, 2.2, 2.6, '#E6D4B9', bevel=0.6, roughness=0.95)


def basil_bunch(right, front):
    for dx, df, turn in ((-2.5, 0, 0.3), (2, 1, -0.7), (0, -2, 1.4), (0, 1.5, 0.9)):
        leaf(right + dx, front + df, 3.4 + abs(turn), 1.05, turn)


def mozzarella_ball(right, front, radius=4.2):
    blob(right, front, 1.8 + radius * 0.8, radius, WHITE, high=0.82)


def carrot(right, front):
    rod((right - 7, front, 4), (right + 1, front, 4), 1.6, CARROT)
    rod((right - 1, front, 4), (right + 6, front, 4), 2.4, CARROT)
    leaf(right + 8, front, 4, 0.9, 0.2, '#3F8A28')


def raw_eggs():
    serving_tray()
    egg(-8, 2)
    egg(-2, -3, '#E9C9A0')
    butter_pat(8, 1)


def raw_toast_tray():
    serving_tray()
    loaf(-6, 2.5)
    butter_pat(8, 3.5)
    cheese_wedge(5, -4)


def raw_salad():
    serving_tray()
    tomato(-9, -1)
    cucumber(1, -3.5)
    oil_bottle(9, 2)


def raw_pasta():
    serving_tray()
    dry_pasta(-3, 2.5, 3.2)
    tomato(-7, -4, 3.8)
    oil_bottle(9, 1)


def raw_soup(milk=False):
    serving_tray()
    carrot(-5, -4)
    blob(-7, 3, 5, 4, POTATO, wide=1.2, high=0.8)
    jug(9, 3, 1.6)
    if not milk:
        disc(3, -1, 6, 3.4, 8.6, '#C98A38', bevel=1.2, roughness=0.2)


def raw_milk_soup():
    raw_soup(milk=True)


def raw_batter(cream=False):
    serving_tray()
    flour_sack(-8, 2)
    egg(0, -4)
    jug(8, 3, 1.6)
    if cream:
        blob(3, -4, 4.4, 3.4, WHITE, high=0.7)
    else:
        butter_pat(5, -4)


def raw_cream_batter():
    raw_batter(cream=True)


def raw_hot_sandwich():
    serving_tray()
    loaf(-5, 3)
    cheese_wedge(-6, -4)
    tomato(8, -1)


def raw_caprese():
    serving_tray()
    mozzarella_ball(-9, 0)
    tomato(0, -3)
    oil_bottle(10, 2)
    basil_bunch(-1, 4)


def raw_bruschetta_tray():
    serving_tray()
    loaf(-6, 3)
    tomato(-4, -4, 3.8)
    oil_bottle(10, 1)
    basil_bunch(4, -3)


def raw_mushroom_pasta():
    serving_tray()
    dry_pasta(-3, -4, 3.2)
    mushroom(-8, 3, 1.8)
    mushroom(-1, 4, 1.8, 0.85)
    jug(9, 2, 1.6, '#D8C9A8')


def raw_pizza_tray():
    serving_tray()
    flour_sack(-9, 2)
    mozzarella_ball(1, 2)
    tomato(9, 0)
    basil_bunch(-1, -5)


def raw_cucumber_basil():
    serving_tray()
    tomato(-9, -1)
    basil_bunch(1, -3)
    basil_bunch(3, 3)


def raw_mozzarella_toast_tray():
    serving_tray()
    loaf(-6, 2.5)
    butter_pat(7, 4)
    mozzarella_ball(5, -3)


# Burnt in the iron: the food goes black and smokes, the iron stays as it was.

def burnt(model, smoke):
    """`smoke` is how high over the table it starts."""
    def build():
        import bpy

        before = set(bpy.context.collection.objects)
        model()
        char = material('#2A1A10', 0.9, 0)
        for obj in set(bpy.context.collection.objects) - before:
            if obj.type != 'MESH':
                continue
            for i, used in enumerate(obj.data.materials):
                shader = used.node_tree.nodes.get('Principled BSDF')
                color = shader.inputs['Base Color']
                if color.is_linked or shader.inputs['Metallic'].default_value > 0.3:
                    continue
                # What was bright stays a little lighter, so that the food can still be told.
                r, g, b = color.default_value[:3]
                light = 0.3 * r + 0.6 * g + 0.1 * b
                obj.data.materials[i] = material('#5A4232' if light > 0.45 else '#1B100A', 0.9, 0) if light > 0.05 else char
        if smoke is not None:
            curls(smoke, 8, '#A8A29E', tall=(10, 12), thick=1.3)
    return build


# Each dish: what it looks like served, then after each earlier step of its recipe.
DISHES = {
    'tea': (tea, steaming_kettle),
    'toast': (toast, on_grid(raw_toast), heated_toast),
    'fried-eggs': (fried_eggs, heated_eggs),
    'salad': (salad, on_grid(chopped_salad)),
    'pasta': (pasta, on_grid(chopped_pasta), heated_pasta),
    'soup': (soup, on_grid(chopped_soup), heated_soup),
    'pancakes': (pancakes, pancake_batter, heated_pancakes),
    'hot-sandwich': (hot_sandwich, on_grid(chopped_sandwich), on_grid(raw_sandwich), heated_sandwich),
    'caprese': (caprese, on_grid(sliced_caprese)),
    'bruschetta': (bruschetta, on_grid(chopped_bruschetta), on_grid(raw_bruschetta), heated_bruschetta),
    'mushroom-pasta': (mushroom_pasta, on_grid(sliced_mushrooms), heated_mushroom_pasta),
    'pizza': (pizza, on_grid(raw_pizza), baked_pizza),
    'salad-cucumber-basil': (salad_cucumber_basil, on_grid(chopped_salad_basil)),
    'soup-water-milk': (soup_water_milk, on_grid(chopped_milk_soup), heated_milk_soup),
    'toast-cheese-mozzarella': (toast_cheese_mozzarella, on_grid(raw_mozzarella_toast), heated_mozzarella_toast),
    'pancakes-milk-cream': (pancakes_milk_cream, cream_batter, heated_cream_pancakes),
}
# What each dish is when it is taken: its raw tray, for tea the filled kettle.
RAW = {'toast': raw_toast_tray, 'fried-eggs': raw_eggs, 'salad': raw_salad, 'pasta': raw_pasta, 'soup': raw_soup,
       'pancakes': raw_batter, 'hot-sandwich': raw_hot_sandwich, 'caprese': raw_caprese, 'bruschetta': raw_bruschetta_tray,
       'mushroom-pasta': raw_mushroom_pasta, 'pizza': raw_pizza_tray, 'salad-cucumber-basil': raw_cucumber_basil,
       'soup-water-milk': raw_milk_soup, 'toast-cheese-mozzarella': raw_mozzarella_toast_tray,
       'pancakes-milk-cream': raw_cream_batter}
FAMILY = ('salad-cucumber-basil', 'soup-water-milk', 'toast-cheese-mozzarella', 'pancakes-milk-cream')
# In the iron and not ready; the kettle needs no separate model.
HEATING = {'toast': heating_toast, 'fried-eggs': heating_eggs, 'pasta': heating_pasta,
           'soup': heating_soup, 'pancakes': heating_pancakes, 'hot-sandwich': heating_sandwich,
           'bruschetta': heating_bruschetta, 'mushroom-pasta': lambda: heating_pasta(True),
           'pizza': heating_pizza, 'soup-water-milk': lambda: heating_soup(True),
           'toast-cheese-mozzarella': heating_mozzarella_toast,
           'pancakes-milk-cream': lambda: heating_pancakes(True)}
# Each dish that burns (as in content/dishes.ts) and where its smoke starts.
BURNT = {'toast': 9, 'fried-eggs': 6, 'pasta': 8, 'soup': 8, 'pancakes': 8, 'hot-sandwich': 8, 'bruschetta': 8,
         'mushroom-pasta': 8, 'pizza': 8, 'soup-water-milk': 8, 'toast-cheese-mozzarella': 8, 'pancakes-milk-cream': 8}


def taken(dish):
    def build():
        on_grid(RAW[dish])()
        if dish in FAMILY:
            heart()
    return build


FOOD = {f'food-{dish}{f"-{step}" if step else ""}': model
        for dish, models in DISHES.items() for step, model in enumerate(models)}
FOOD |= {'food-tea-0': still_kettle} | {f'food-{dish}-0': taken(dish) for dish in RAW}
FOOD |= {f'food-{dish}-heating': model for dish, model in HEATING.items()}
# The last picture before the served one is the one in the iron.
FOOD |= {f'food-{dish}-burnt': burnt(DISHES[dish][-1], smoke) for dish, smoke in BURNT.items()}
