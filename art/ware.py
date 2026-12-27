"""The ware sheet: stacks for every count of plates and cups, what guests leave on a table, and washing up.

Clean ware stands straight and empty. Dirty ware is crooked, smeared and has something lying on it, so the
two differ in grey as well. Measures are px of the frame, as in food.py. The foot of a frame is the point
the ware stands on, and the game puts it on the furniture (BistroScene)."""
import math
import random

from food import FACING, U, at, blob, disc, hoop, rod
from render import ball, cylinder
from stations import PORCELAIN

BLUE, SAUCE, CRUST, TEA = '#5B7F9C', '#7A4319', '#4E2A10', '#6B3410'
FOAM, SUDS, CURL, LINEN = '#F4FBFF', '#CFE6F0', '#55702B', '#3E7F9E'
PITCH = 3.1  # from one plate of a stack to the next


def smear(right, front, up, wide, deep, color=SAUCE, turn=0.0):
    return blob(right, front, up, 1, color, wide, deep, 0.45, turn)


def one_plate(up, radius, dx=0.0, dy=0.0, tilt=0.0):
    disc(dx, dy, up + 0.5, radius * 0.62, 1.0, '#C9CFCC')
    disc(dx, dy, up + 1.7, radius, 1.5, PORCELAIN, bevel=0.6, tilt=tilt)


def leftovers(up, radius, dx=0.0, dy=0.0):
    """Sauce, a crust and the fork on the top plate."""
    r = radius
    smear(dx - 0.28 * r, dy - 0.15 * r, up, 0.42 * r, 0.3 * r, turn=0.5)
    smear(dx + 0.1 * r, dy + 0.38 * r, up, 0.36 * r, 0.2 * r, turn=-0.3)
    smear(dx + 0.38 * r, dy - 0.3 * r, up, 0.2 * r, 0.24 * r, CRUST)
    rod((dx - 0.2 * r, dy + 0.7 * r, up + 0.5), (dx + 0.95 * r, dy - 0.05 * r, up + 1.2), 0.6, '#7F8C92', metallic=0.6)


def plates(count, dirty):
    chance = random.Random(count * 7)
    dx = dy = 0.0
    for i in range(count):
        if dirty and i:
            dx, dy = chance.uniform(-1.6, 1.6), chance.uniform(-1.6, 1.6)
        one_plate(i * PITCH, 9.4, dx, dy, chance.uniform(-0.09, 0.09) if dirty else 0)
        if dirty:
            # A run of sauce over the rim keeps every plate of the stack visibly dirty.
            smear(dx + (-6.2 if i % 2 else 5.2), dy + 6.6, i * PITCH + 1.7, 1.7, 1.5)
    top = count * PITCH - PITCH + 2.5
    if dirty:
        leftovers(top, 9.4, dx, dy)
    else:
        hoop(0, 0, top, 7.6, 0.45, BLUE)


def cup(right, front, up, dirty, radius=5.4, height=8.0):
    disc(right, front, up + height / 2, radius, height, PORCELAIN, bevel=1.4)
    hoop(right, front, up + height * 0.62, radius, 0.5, BLUE)
    hoop(right + radius + 0.6, front, up + height * 0.52, height * 0.28, 0.95, PORCELAIN, standing=True)
    # The hollow, its far wall lighter than the bottom.
    disc(right, front, up + height + 0.05, radius * 0.82, 0.5, TEA if dirty else '#C3CCCB', bevel=0.1)
    disc(right, front + radius * 0.3, up + height + 0.25, radius * 0.54, 0.3, '#3F1E08' if dirty else '#97A4A5', bevel=0.1)
    if dirty:
        # One wide run of tea down the side, from the rim.
        for dx, drop, wide in ((-0.5, 0.75, 1.5), (-0.2, 0.42, 1.5)):
            depth = math.sqrt(1 - dx * dx)
            ball(at(right + dx * radius, front + depth * radius, up + height * (1.02 - drop / 2)), U, TEA,
                 scale=(wide, wide, height * drop / 2))


def lying_cup(right, front, radius=5.0, height=8.0, up=0.0):
    """A cup on its side, its mouth to the left and towards the viewer."""
    from mathutils import Vector

    a, b = Vector(at(right - height * 0.45, front + 2.5, up + radius)), Vector(at(right + height * 0.45, front - 2.5, up + radius))
    turn = (b - a).to_track_quat('Z', 'Y').to_euler()
    cylinder(tuple((a + b) / 2), radius * U, (b - a).length, PORCELAIN, bevel=1.2 * U, rotation=turn)
    cylinder(tuple(a), radius * 0.78 * U, 0.6 * U, TEA, bevel=0.1 * U, rotation=turn)
    hoop(right + 1, front, up + radius * 2 + 0.6, 2.1, 0.9, PORCELAIN, standing=True)
    smear(right - height * 0.45 - 3, front + 4, up + 0.3, 3.2, 2, TEA)


def cups(count, dirty):
    if not dirty:
        for i in range(count):
            cup(0, 0, i * 7.2, False)
        return
    if count > 1:
        lying_cup(-5.5, 5)
        cup(4, -3.5, 0, True)
    else:
        cup(0, 0, 0, True)


def curls(up, spread):
    """Three wavy lines rising off something left standing, larger than life to be seen across the room."""
    import bpy

    from render import material

    for i, dx in enumerate((-spread, 0, spread)):
        line = bpy.data.curves.new('curl', 'CURVE')
        line.dimensions, line.bevel_depth, line.bevel_resolution, line.use_fill_caps = '3D', 1.15 * U, 3, True
        path = line.splines.new('POLY')
        steps, tall = 24, 15 if i == 1 else 12
        path.points.add(steps)
        for n in range(steps + 1):
            t = n / steps
            path.points[n].co = (*at(dx + math.sin(t * math.tau) * 2.1, 0, up + t * tall), 1)
        obj = bpy.data.objects.new('curl', line)
        obj.data.materials.append(material(CURL))
        bpy.context.collection.objects.link(obj)


def left_plate():
    one_plate(0, 14.5)
    hoop(0, 0, 2.5, 12.2, 0.5, BLUE)
    leftovers(2.6, 13)
    for right, front in ((-9, 3), (3, -8), (8, 6), (-3, 9)):
        blob(right, front, 3, 0.8, '#C98F45')
    curls(6, 7.5)


def left_cup():
    # Tipped over in its saucer, so that the curls are not the steam of a fresh tea.
    one_plate(0, 12.5)
    hoop(0, 0, 2.5, 10.4, 0.5, BLUE)
    smear(-5, 5, 2.5, 5, 3, TEA)
    lying_cup(2, -0.5, 6, 9.5, 2)
    curls(15, 6)


def foam(seed):
    chance = random.Random(seed)
    for _ in range(46):
        turn, far = chance.uniform(0, math.tau), math.sqrt(chance.random())
        size = chance.uniform(1.6, 3.6)
        blob(math.cos(turn) * far * 11, math.sin(turn) * far * 11, 1 + (1 - far) * 5 * chance.random(), size,
             chance.choice((FOAM, FOAM, SUDS)))
    # Loose bubbles over it.
    for right, up, size in ((-9, 13, 1.5), (-4, 17, 1.1), (10, 15, 1.7)):
        blob(right, 0, up, size, SUDS)


def washing(kind):
    foam(3 if kind == 'plate' else 4)
    if kind == 'cup':
        cup(1, 2, 5.5, False, 5.8, 8.5)
        blob(-3, 7, 8, 2.4, FOAM)
        blob(3.5, 7.5, 6.5, 2.0, SUDS)
        return
    # A plate held up out of the foam, its face to the viewer.
    from mathutils import Vector

    middle, face = Vector(at(1, 1, 10)), Vector(at(0.25, 1, 0.75)) - Vector(at(0, 0, 0))
    face.normalize()
    turn = face.to_track_quat('Z', 'Y').to_euler()
    cylinder(tuple(middle), 9 * U, 1.5 * U, PORCELAIN, bevel=0.6 * U, rotation=turn)
    cylinder(tuple(middle + face * 0.8 * U), 6 * U, 0.4 * U, '#D7DEDC', bevel=0.1 * U, rotation=turn)
    blob(-5, 7, 5, 3.2, FOAM)
    blob(2, 8, 4.5, 2.8, SUDS)
    blob(6, 6, 6, 2.4, FOAM)
    blob(4, 6, 13, 2, FOAM)


def wiping():
    """A crumpled striped cloth and the suds it leaves behind."""
    import bpy
    from render import finish

    columns, rows = 29, 21
    corners, faces, stripes = [], [], []
    for j in range(rows):
        for i in range(columns):
            u, v = i / (columns - 1) * 2 - 1, j / (rows - 1) * 2 - 1
            lift = 1.3 + 1.5 * math.sin(u * 4.2 + v * 1.6) + 1.1 * math.sin(v * 5 - u) + 2.4 * math.exp(-3 * (u * u + v * v))
            corners.append(at(u * 11 + v * 2.2, v * 9 - u * 2.5, max(0.3, lift)))
    for j in range(rows - 1):
        for i in range(columns - 1):
            n = j * columns + i
            faces.append((n, n + columns, n + columns + 1, n + 1))
            stripes.append(1 if i in (4, 5, 6, 21, 22, 23) else 0)
    mesh = bpy.data.meshes.new('cloth')
    mesh.from_pydata(corners, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('cloth', mesh)
    bpy.context.collection.objects.link(obj)
    from render import material

    finish(obj, LINEN, 0.9, 0, 0)
    mesh.materials.append(material('#F2EBDD', 0.9))
    for polygon, stripe in zip(mesh.polygons, stripes):
        polygon.material_index = stripe
    solid = obj.modifiers.new('thick', 'SOLIDIFY')
    solid.thickness = 0.8 * U
    for right, front, size in ((-13.5, 3, 1.3), (-12, -3, 1.0), (12, 6, 1.2)):
        blob(right, front, 0.7, size, FOAM)


def icon(kind, dirty):
    if kind == 'cup':
        cup(-1, 0, 0, dirty, 6.4, 10)
        return
    one_plate(0, 10)
    if dirty:
        leftovers(2.6, 10)
        smear(0, -4, 2.6, 5, 3)
    else:
        hoop(0, 0, 2.5, 7.2, 0.7, BLUE)


# The most of each there can be at one place (WARE_SUPPLY in src/core/state.ts).
MOST = dict(plate=6, cup=2)
# Frame size, foot, and the radii of the shadow under it.
STACK, LEFT, WASH, WIPE, ICON = ((32, 32), (16, 24), (10.5, 5.2)), ((40, 44), (20, 33), (15, 7.5)), ((40, 38), (20, 27), None), \
    ((34, 24), (17, 15), (12, 5)), ((22, 18), (11, 12), None)

WARE = {}
for state in ('clean', 'dirty'):
    for kind, build in (('plate', plates), ('cup', cups)):
        for n in range(1, MOST[kind] + 1):
            WARE[f'{state}-{kind}s-{n}'] = (lambda build=build, n=n, dirty=state == 'dirty': build(n, dirty), *STACK)
        WARE[f'{state}-{kind}-icon'] = (lambda kind=kind, dirty=state == 'dirty': icon(kind, dirty), *ICON)
WARE['dirty-plate'], WARE['dirty-cup'] = (left_plate, *LEFT), (left_cup, *LEFT)
for kind in MOST:
    WARE[f'work-wash-{kind}'] = (lambda kind=kind: washing(kind), *WASH)
WARE['work-clear'] = (wiping, *WIPE)
