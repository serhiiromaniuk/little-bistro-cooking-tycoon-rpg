"""The district seen through the bistro's cutaway. Coordinates here are the game grid, y towards the viewer."""
import math
import random

import bpy

from corner import BEAM, GREEN, IRON, paint, photo, slab, stones, surface
from render import ball, box, cylinder, finish, material, shape

SIZE = (1400, 800)
# Centred on (480, 270) in the room's 960 x 540 frame.
ORIGIN = (620, 235)
LEAVES = ('#456544', '#59794A', '#70904E', '#83A057', '#9DB46B')
FLOWERS = ('#E8D7AD', '#D5886F', '#B59ABB', '#E6B363')
# Screen units for one unit of height.
UP = 32 * math.sqrt(2) * math.cos(math.radians(30))
# The trees whose tops sway in the game, as `crown-1` and on, far ones first: those in sight that no patch takes
# away. The one at the bakery's door grows into the eaves, so it stands still.
SWAYING = ((-1.4, 3.2), (5.1, -1.8), (-1.8, 6), (-3, 12), (0, 14), (4, 15), (11, 13))
# The leaves of every tree built, by where it stands.
CROWNS = {}


def block(x, y, z, w, d, h, made, bevel=0.02):
    return slab((x, -y, z), (w, d, h), made, bevel)


def foliage(x, y, z, r, color, scale=(1, 1, 1)):
    """The larger clumps have uneven, rounded edges. Give their smaller leaves a stroke of light."""
    obj = shape('crown', lambda: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3), (r,) * 3)
    obj.location, obj.scale = (x, -y, z), scale
    obj.rotation_euler.z = random.random() * 6
    for vertex in obj.data.vertices:
        vertex.co *= random.uniform(0.92, 1.08)
    return finish(obj, color, 0.9, 0, 0)


def bush(x, y, r, flowers=False):
    for i in range(7):
        a = i * math.pi / 3
        dx, dy = math.cos(a) * r * 0.52, math.sin(a) * r * 0.52
        z = -0.12 if i < 6 else r * 0.36
        foliage(x + dx, y + dy, z, r * 0.64, random.choice(LEAVES[1:]), (1, 0.9, 1.1))
        if flowers:
            ball((x + dx, -y - dy, z + r * 0.68), r * 0.16, random.choice(FLOWERS))


def tree(x, y, height, pear=False):
    trunk = surface('bark', '#4E4031', '#997459', 12, 0.9, (1, 1, 0.18), 0.7)
    leaves = CROWNS[x, y] = []
    paint(cylinder((x, -y, height * 0.25 - 0.24), height * 0.054, height * 0.55, '#725036'), trunk)
    for i in range(5):
        a = i * math.tau / 5
        dx, dy = math.cos(a), math.sin(a)
        branch = cylinder((x + dx * height * 0.085, -y + dy * height * 0.085, height * 0.47 - 0.24),
                          height * 0.03, height * 0.35, '#725036', rotation=(0, 0.57, a))
        paint(branch, trunk)
        cx, cy = x + dx * height * 0.18, y - dy * height * 0.18
        cz = height * random.uniform(0.6, 0.73) - 0.24
        leaves.append(foliage(cx, cy, cz, height * 0.24, LEAVES[i % 3 + 1], (1, 1, 1.15)))
        for j in range(6):
            t = j * math.tau / 6
            ox, oy = math.cos(t) * height * 0.17, math.sin(t) * height * 0.17
            leaves.append(foliage(cx + ox, cy + oy, cz + height * 0.11, height * 0.105, random.choice(LEAVES[2:])))
            if pear and j in (1, 4):
                px, py, pz = cx + ox * 1.35, -cy - oy * 1.35, cz - 0.08
                ball((px, py, pz), 0.09, '#DBAC46')
                ball((px, py, pz + 0.08), 0.06, '#E0B74F', scale=(1, 1, 1.5))
    leaves.append(foliage(x, y, height * 0.82 - 0.24, height * 0.25, LEAVES[3]))


def garden(hall=False):
    earth = surface('loam', '#473A2E', '#7D5E42', 18, 0.95, bump=0.7)
    for row, (x, y, length) in enumerate(((1.5, 9.05, 2.25), (4.1, 9.05, 2.25), (2.8, 10.4, 3.6))):
        block(x, y, -0.12, length, 0.94, 0.24, earth)
        for side in (-1, 1):
            block(x, y + side * 0.48, -0.1, length + 0.12, 0.08, 0.3, BEAM())
            block(x + side * length / 2, y, -0.1, 0.08, 0.94, 0.3, BEAM())
            for end in (-1, 1):
                block(x + side * length / 2, y + end * 0.46, -0.08, 0.13, 0.13, 0.38, BEAM())
        for i in range(round(length / 0.34)):
            for side in (-1, 1):
                px = x - length / 2 + 0.2 + i * 0.34
                py = y + side * 0.21
                for leaf in range(9):
                    a = leaf * math.tau / 9
                    ball((px + 0.085 * math.cos(a), -py + 0.085 * math.sin(a), 0.07), 0.076,
                         random.choice(LEAVES[row:row + 3]), scale=(0.72, 1, 2.1), rotation=(0, 0.76, a))
                if row == 1:
                    for j in range(3):
                        ball((px + j * 0.055, -py, 0.21 + j * 0.05), 0.045, '#9E86AC')
    before = set(bpy.context.collection.objects)
    tree(6.7, 9.6, 2.1, pear=True)
    if hall:
        for obj in set(bpy.context.collection.objects) - before:
            obj.hide_render = True
    for x, y in ((0, 9), (5.55, 9.7), (6.4, 10.6), (9.4, 9.5), (10.25, 9.6), (11.2, 10.1)):
        bush(x, y, 0.42, True)
    for i in range(9):
        block(0.65 + i * 0.54, 11.25, -0.03, 0.43, 0.12, 0.44, BEAM(), 0.025)
    block(2.8, 11.15, 0.1, 4.85, 0.09, 0.09, BEAM())
    for i in range(8):
        block(10.6 + 0.4 * math.sin(i), 8.5 + i * 0.58, -0.22, 0.72, 0.48, 0.1, random.choice(PAVERS), 0.05)


def roof(x, y, width, depth, height, color, chimney=False):
    """A pair of tiled pitches, with the front row projecting over the gutter."""
    plaster = surface('street-plaster', '#B39773', '#DEC7A7', 5, 1, bump=0.35)
    pitch = 0.53
    length = (depth / 2 + 0.25) / math.cos(pitch)
    high = height + length * math.sin(pitch)
    # Close both gables right up to the undersides of the roof.
    half = depth / 2
    profile = [(-half, -0.25), (half, -0.25), (half, height), (0, high), (-half, height)]
    mesh = bpy.data.meshes.new('gable')
    mesh.from_pydata([(x + end * width / 2, -y + dy, z) for end in (-1, 1) for dy, z in profile],
                     [], [(4, 3, 2, 1, 0), (5, 6, 7, 8, 9)] +
                     [(i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)])
    mesh.materials.append(plaster)
    bpy.context.collection.objects.link(bpy.data.objects.new('house', mesh))
    # Timber boarding below the little attic window.
    for i in range(12):
        block(x + width / 2, y + ((i + 0.5) / 12 - 0.5) * depth, height / 2 - 0.12,
              0.09, depth / 12 - 0.012, height + 0.24, GREEN(), 0.012)
    block(x + width / 2, y, height - 0.05, 0.1, depth, 0.12, BEAM())
    block(x + width / 2, y, height / 2, 0.1, 0.14, height + 0.4, BEAM())
    block(x + width / 2, y, height + 0.45, 0.1, 0.74, 0.7, BEAM())
    box((x + width / 2 + 0.06, -y, height + 0.45), (0.03, 0.6, 0.55), '#455A59')
    block(x + width / 2, y, height + 0.45, 0.21, 0.05, 0.7, BEAM())
    for side in (-1, 1):
        block(x + side * (width / 2 - 0.09), y, height / 2 - 0.2, 0.18, depth + 0.08, height + 0.1, BEAM())
    for u in (x - width / 4, x + width / 4):
        front = y + depth / 2
        block(u, front, height - 0.87, 0.9, 0.1, 1.12, BEAM())
        box((u, -front - 0.07, height - 0.87), (0.76, 0.03, 0.98), '#38545B')
        for side in (-1, 1):
            block(u + side * 0.64, front, height - 0.87, 0.36, 0.12, 1.08, GREEN())
        block(u, front + 0.1, height - 0.87, 0.05, 0.04, 1, BEAM())
        block(u, front + 0.1, height - 0.76, 0.8, 0.04, 0.05, BEAM())
        block(u, front + 0.12, height - 1.43, 1.16, 0.3, 0.11, BEAM())
        if chimney:
            for i in range(7):
                foliage(u - 0.43 + i * 0.14, front + 0.12, height - 1.34, 0.12, random.choice(LEAVES))
                ball((u - 0.43 + i * 0.14, -front - 0.15, height - 1.22), 0.055, random.choice(FLOWERS))
    block(x, y + half + 0.22, height - 0.09, width + 0.36, 0.14, 0.15, IRON(), 0.04)
    block(x - width / 2 + 0.15, y + half + 0.14, height / 2, 0.11, 0.13, height, IRON(), 0.04)
    tiles = [surface('tile' + a, a, b, 9, 0.88, bump=0.6) for a, b in color]
    for side in (-1, 1):
        under = block(x, y + side * length * math.cos(pitch) / 2, (height + high) / 2,
                      width + 0.34, length, 0.15, BEAM())
        under.rotation_euler.x = pitch * side
        rows, cols = round(length / 0.32), round(width / 0.38)
        for row in range(rows):
            for col in range(cols):
                u = x + (col + 0.5 - cols / 2) * (width + 0.34) / cols
                t = (row + 0.5) * length / rows
                tile = block(u, y + side * t * math.cos(pitch), high - t * math.sin(pitch) + 0.1,
                             (width + 0.34) / cols - 0.01, length / rows + 0.035, 0.11, random.choice(tiles), 0.045)
                tile.rotation_euler.x = side * (pitch + 0.09)
    for i in range(cols):
        block(x + (i + 0.5 - cols / 2) * (width + 0.34) / cols, y, high + 0.15,
              (width + 0.34) / cols - 0.01, 0.39, 0.23, tiles[0], 0.09)
    if chimney:
        u = x + width * 0.22
        brick = photo('bakery-brick', 'red_brick_03', '#FFE6D0', 1.5, 0.62, 1.0, 0.8)
        block(u, y + 0.5, high + 0.25, 0.75, 0.85, 1.35, brick)
        block(u, y + 0.5, high + 0.94, 0.97, 1.02, 0.14, PAVERS[0])
        for dx in (-0.18, 0.18):
            cylinder((u + dx, -y - 0.5, high + 1.19), 0.14, 0.42, '#9C5E41')
            cylinder((u + dx, -y - 0.5, high + 1.41), 0.17, 0.09, '#744436')


def lane(terrace=False):
    """The open apron at the door leads to the narrow way round the deck."""
    grout = surface('grout', '#716957', '#9D8F79', 18, 0.9, bump=0.4)
    block(13.2, -6, -0.25, 2.4, 17, 0.12, grout)
    block(14, 12.5, -0.25, 4.1, 20, 0.12, grout)
    for row in range(-45, 65):
        y = (row + 0.5) * 0.36
        for col in range(5 if y < 2.5 else 9):
            x = 12.23 + (col + 0.5 * (row % 2)) * 0.44
            h = random.uniform(0.105, 0.145)
            paver = random.choice(PAVERS)
            if not terrace or not (x < 14.2 and 2.7 < y < 7.4):
                block(x, y, -0.19 + h / 2, 0.426, 0.343, h, paver, 0.04)
        if y < 2.5:
            continue
        block(16.13, y, -0.104, 0.21, 0.35, 0.2, PAVERS[0], 0.027)
        if row % 8 == 0:
            block(15.75, y, -0.052, 0.32, 0.35, 0.02, IRON())
            for i in range(5):
                box((15.75, -y + (i - 2) * 0.064, -0.035), (0.29, 0.024, 0.02), '#343533', bevel=0.004)
    # A quiet stretch of paving behind the entrance and its sign.
    for i in range(16):
        if not terrace or not 2.7 < i * 0.5 + 0.25 < 7.4:
            block(12.04, i * 0.5 + 0.25, -0.1, 0.17, 0.48, 0.18, PAVERS[1], 0.026)
    if terrace:
        # Continue the way along the outside of the deck, joining the existing cobbles.
        for row in range(13, 22):
            y = (row + 0.5) * 0.36
            for col in range(3):
                x = 16.25 + col * 0.44 + 0.22 * (row % 2)
                block(x, y, -0.12, 0.426, 0.343, 0.14, PAVERS[(row + col) % 4], 0.04)


def stream():
    crossing = 0.9
    water = surface('water', '#407679', '#83B9AF', 1.8, 0.48, (1, 0.42, 1), 0.45)
    block(16.35, -5.75, -0.46, 3.8, 16.5, 0.12, water)
    for _ in range(85):
        x, y = random.uniform(14.8, 17.9), random.uniform(-14, 2.35)
        ball((x, -y, -0.4), random.uniform(0.03, 0.11), '#ADD2BC', scale=(1, 0.24, 0.09))
    stones((14.45, -2.5, -0.58), (14.78, 14, 0.02), 0.38)
    stones((17.95, -2.5, -0.58), (18.3, 14, 0.02), 0.38)
    for i in range(31):
        y = i * 0.54 - 13.73
        for x in (14.62, 18.12):
            block(x, y, 0.06, 0.45, 0.52, 0.12, random.choice(PAVERS), 0.028)
        if abs(y - crossing) > 1.3:
            bush(18.63, y, 0.43, i % 3 == 0)
    for i in range(14):
        x = 14.42 + i * 0.29
        z = 0.13 + 0.39 * math.sin(math.pi * (i + 0.5) / 14)
        plank = block(x, crossing, z, 0.28, 1.9, 0.14, BEAM())
        plank.rotation_euler.y = -0.33 * math.cos(math.pi * (i + 0.5) / 14)
        for side in (-1, 1):
            if i in (0, 4, 9, 13):
                block(x, crossing + side * 0.87, z + 0.3, 0.12, 0.12, 0.75, BEAM())
            rail = block(x, crossing + side * 0.87, z + 0.6, 0.31, 0.11, 0.09, GREEN())
            rail.rotation_euler.y = plank.rotation_euler.y
    for i in range(8):
        x = 14.8 + i * 0.45
        block(x, 2.5, -0.12, 0.44, 0.36, 0.34, PAVERS[0])
        if i > 3:
            bush(x, 2.9, 0.4, True)
    for i in range(10):
        x = 14.8 + i * 0.31
        for j in range(4):
            box((x, -2.22, -0.14), (0.045, 0.05, 0.58), LEAVES[2], bevel=0.01).rotation_euler.y = (j - 1.5) * 0.28


# Street lamps (T61), by their cell: clear of both patches, the visitors' ways and the room.
LAMPS = ((10.45, -0.9), (14.4, -0.9), (4.45, 11.75))
LAMP_UP = 1.32
# The house windows in sight that are lit after 17:00 (`roof`): those of the fronts by their place and the
# height of their eaves, then the little attic windows of the gables. The one the shutter closes stays dark.
LIT_FRONTS = ((6.75, -2.15, 1.65), (9.45, -2.15, 1.65), (11.725, -3.35, 1.5), (13.275, -3.35, 1.5))
LIT_GABLES = ((-2.5, 1.6, 2.1), (-2.75, 8.5, 1.8))


def lamps():
    """Iron posts with a lantern of pale glass. They take nothing from `random`, so the district stays as it was."""
    for x, y in LAMPS:
        cylinder((x, -y, -0.15), 0.11, 0.2, '#3C4244')
        cylinder((x, -y, (LAMP_UP - 0.2) / 2), 0.038, LAMP_UP + 0.1, '#3C4244')
        box((x, -y, LAMP_UP + 0.15), (0.17, 0.17, 0.28), '#B9C3BC')
        for dx in (-0.095, 0.095):
            for dy in (-0.095, 0.095):
                box((x + dx, -y + dy, LAMP_UP + 0.15), (0.028, 0.028, 0.3), '#3C4244', bevel=0.004)
        box((x, -y, LAMP_UP), (0.25, 0.25, 0.05), '#3C4244')
        box((x, -y, LAMP_UP + 0.32), (0.29, 0.29, 0.06), '#3C4244')
        ball((x, -y, LAMP_UP + 0.39), 0.07, '#3C4244')


def district(hall=False, terrace=False):
    global PAVERS
    random.seed(23)
    PAVERS = [surface('paving' + a, a, b, 11, 0.9, bump=0.55) for a, b in (
        ('#90816E', '#CABCA6'), ('#A2947C', '#DAC9AE'), ('#8E857A', '#B6AE9D'), ('#9C896D', '#CEB296'))]
    lawn = surface('lawn', '#74874C', '#A7B875', 2.2, 1, bump=0.6)
    block(-5.3, 4, -0.42, 39.6, 61, 0.36, lawn)
    block(27, 4, -0.42, 18, 61, 0.36, lawn)
    block(16.3, 18.25, -0.435, 4.2, 31.5, 0.36, lawn)
    block(16.3, -22, -0.435, 4.2, 16, 0.36, lawn)
    # Leave room at the entrance (12, 3.5) for the raised lintel and lettering.
    lane(terrace)
    garden(hall)
    stream()
    red = (('#854838', '#C3795D'), ('#8F4938', '#D38465'), ('#7E4338', '#B56850'))
    slate = (('#465459', '#7D9295'), ('#52636F', '#839698'), ('#3F505F', '#728089'))
    for x, y, w, h, color, bakery in (
            (2.7, -4.4, 4.6, 1.5, slate, False), (8.1, -4.4, 5.4, 1.65, red, True),
            (12.5, -5.6, 3.1, 1.5, slate, False), (-5, 1.6, 5, 2.1, red, False),
            (-6, 8.5, 6.5, 1.8, slate, False), (24, -2, 6, 2.5, red, False)):
        roof(x, y, w, 4.5, h, color, bakery)
    for x, y, h in ((-1.4, 3.2, 2.6), (-1.8, 6, 3.2), (5.1, -1.8, 2.5), (10.7, -2.4, 2.1),
                    (15.5, -6, 3.3), (20.8, -5, 3.5), (21, 0.9, 3.8), (19.7, 7.2, 2.5)):
        tree(x, y, h)
    for x, y in ((-1, 1), (-1, 4.8), (-0.8, 7.9), (0.7, -0.8), (3.2, -1), (8.5, -1.25),
                 (11.4, -0.8), (17, 4), (17, 5), (17.2, 8.5), (17, 9.3), (16.8, 11)):
        before = set(bpy.context.collection.objects)
        bush(x, y, 0.6, True)
        if terrace and (x, y) in ((17, 4), (17, 5)):
            for obj in set(bpy.context.collection.objects) - before:
                obj.hide_render = True
    # Scattered clover and flowers along the banks, and worn grass by the paths.
    for _ in range(180):
        x, y = random.uniform(-4, 12), random.uniform(8.2, 16)
        for j in range(4):
            ball((x + random.uniform(-0.12, 0.12), -y + random.uniform(-0.12, 0.12), -0.22), 0.065,
                 random.choice(LEAVES[2:]), scale=(1, 0.65, 1.25))
        if random.random() < 0.4:
            ball((x, -y, -0.14), 0.048, random.choice(FLOWERS))
    for x, y, h in ((-3, 12, 2.7), (0, 14, 2.4), (4, 15, 3.4), (11, 13, 2.8), (20, 10, 3.1),
                    (5, -9, 3.2), (0, -7, 3.5), (22, 6, 3.8), (-5, -4, 3.6)):
        tree(x, y, h)
    lamps()


# The washing line, from the gable of the slate house to a post on the lawn.
LINE_Y, LINE_X, LINE_UP = 8.6, (-2.7, -0.98), 1.42


def laundry_line():
    x0, x1 = LINE_X
    built = [cylinder((x1, -LINE_Y, LINE_UP / 2 - 0.2), 0.045, LINE_UP + 0.24, '#725036'),
             block(x1, LINE_Y, LINE_UP - 0.04, 0.09, 0.34, 0.07, BEAM()), block(x0, LINE_Y, LINE_UP, 0.12, 0.09, 0.09, IRON())]
    rope = cylinder(((x0 + x1) / 2, -LINE_Y, LINE_UP), 0.013, x1 - x0, '#E4DAC2', rotation=(0, math.pi / 2, 0))
    return [*built, rope]


def cloth(x, width, height, colors, phase, sleeves=0.0):
    """One piece pegged along its top. A slow wave runs down it and is widest at the hem."""
    cols, rows = 10, 12
    points = []
    for row in range(rows + 1):
        low = row / rows
        for col in range(cols + 1):
            u = col / cols
            wave = math.sin(phase - 2.6 * low + 1.9 * u + 3 * x)
            points.append((x + (u - 0.5) * width, -LINE_Y - 0.13 * low * wave - 0.02, LINE_UP - low * height + 0.012 * low * wave))
    # A shirt is narrow below its sleeves.
    side = round(sleeves * cols)
    faces = [(row, col) for row in range(rows) for col in range(cols) if row < rows * 0.36 or side <= col < cols - side]
    mesh = bpy.data.meshes.new('cloth')
    corner = lambda row, col: row * (cols + 1) + col
    mesh.from_pydata(points, [], [(corner(r, c), corner(r + 1, c), corner(r + 1, c + 1), corner(r, c + 1)) for r, c in faces])
    for color in colors:
        mesh.materials.append(material(color, 0.9))
    for polygon, (row, _) in zip(mesh.polygons, faces):
        polygon.material_index = row // 2 % len(colors)
        polygon.use_smooth = True
    obj = bpy.data.objects.new('cloth', mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def laundry(share):
    """The three pieces at this share of their wave."""
    phase = share * math.tau
    return [cloth(-2.27, 0.62, 0.74, ('#EFE6D2',), phase), cloth(-1.66, 0.5, 0.62, ('#8DA6B4',), phase, 0.2),
            cloth(-1.22, 0.29, 0.52, ('#EADFC8', '#C4705C'), phase)]


def puff(seed):
    """A lump of smoke; pack.py makes it soft and thin."""
    pick = random.Random(seed)
    return [ball((pick.uniform(-0.2, 0.2), pick.uniform(-0.2, 0.2), pick.uniform(-0.16, 0.16)), pick.uniform(0.17, 0.27), '#E4DFD5')
            for _ in range(8)]


def glint():
    """A streak of light along the stream."""
    return [ball((0, 0, 0), 0.2, '#F2F7EA', scale=(0.16, 1, 0.05)), ball((0.1, 0.17, 0), 0.1, '#F2F7EA', scale=(0.2, 1, 0.05))]


def cloud():
    """Only its outline counts: pack.py turns it into a soft shadow."""
    pick = random.Random(5)
    return [ball((2.3 * math.cos(a) * pick.uniform(0.4, 1), 1.5 * math.sin(a) * pick.uniform(0.4, 1), 0), pick.uniform(0.75, 1.1), '#808080', scale=(1, 1, 0.05))
            for a in (i * math.tau / 11 for i in range(11))]


def screen(point):
    """Where a point of the built world lies in the lane's picture."""
    return ORIGIN[0] + 32 * (point.x + point.y), ORIGIN[1] + 16 * (point.x - point.y) - UP * point.z


def cat(sitting=False):
    """A small ginger cat on the coping, walking or settled with its tail curled."""
    before = set(bpy.context.collection.objects)
    x, y, z = 14.6, 2.0, 0.05
    body = ball((x, -y, z + (0.29 if sitting else 0.23)), 0.25, '#BD7950', scale=(0.72, 0.85 if sitting else 1.35, 1.1 if sitting else 0.72))
    ball((x, -y - 0.23, z + 0.40), 0.15, '#D59A6A')
    for dx in (-0.10, 0.10):
        ball((x + dx, -y - 0.25, z + 0.54), 0.075, '#BD7950', scale=(0.7, 0.65, 1.4))
        ball((x + dx * 0.55, -y - 0.365, z + 0.42), 0.023, '#3F332C')
    for dx in (-0.12, 0.12):
        for dy in (-0.13, 0.13):
            ball((x + dx, -y + dy, z + 0.08), 0.085, '#C78B5F', scale=(0.7, 0.8, 1))
    for i in range(5):
        ball((x + 0.12 + i * 0.035, -y + 0.24 + i * 0.05, z + 0.15 + i * 0.055), 0.055 - i * 0.004, '#A86746')
    return list(set(bpy.context.collection.objects) - before)


def sparrows():
    """A pair of brown sparrows perched on the stone coping."""
    before = set(bpy.context.collection.objects)
    for x, y in ((14.6, 0.0), (14.6, 0.48)):
        ball((x, -y, 0.22), 0.13, '#82634C', scale=(0.8, 1.3, 0.8))
        ball((x, -y - 0.12, 0.30), 0.09, '#A57F5B')
        ball((x + 0.05, -y - 0.18, 0.31), 0.018, '#302A26')
        ball((x, -y - 0.22, 0.28), 0.035, '#D1AE77', scale=(0.7, 1.3, 0.6))
        ball((x, -y + 0.16, 0.20), 0.07, '#69503D', scale=(0.5, 1.8, 0.4))
    return list(set(bpy.context.collection.objects) - before)



def passer(cyclist=False):
    """A neighbour and a cyclist sized for the distant paving, with readable silhouettes."""
    from mathutils import Vector
    before = set(bpy.context.collection.objects)
    x, y, z = 13.2, 0.0, -0.18
    def link(a, b, radius, color):
        a, b = Vector(a), Vector(b)
        obj = cylinder((a + b) / 2, radius, (b - a).length, color)
        obj.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    if cyclist:
        for dy in (-0.48, 0.48):
            bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.035, location=(x, -y + dy, z + 0.31), rotation=(0, math.pi / 2, 0))
            finish(bpy.context.object, '#34434A', 0.8, 0, 0)
            ball((x, -y + dy, z + 0.31), 0.055, '#B9B1A0')
        for a, b in [((x, -y-.48, z+.31), (x, -y, z+.37)), ((x, -y, z+.37), (x, -y+.48, z+.31)), ((x, -y+.48, z+.31), (x, -y+.18, z+.70)), ((x, -y+.18, z+.70), (x, -y, z+.37)), ((x, -y-.48, z+.31), (x, -y-.18, z+.68)), ((x, -y-.18, z+.68), (x, -y+.18, z+.70))]:
            link(a, b, 0.035, '#A65336')
        link((x, -y+.18, z+.7), (x, -y+.28, z+.86), .035, '#35454B')
        link((x, -y, z+.78), (x, -y-.18, z+.42), .08, '#4A5863')
        ball((x, -y-.05, z+.91), .23, '#608A80', scale=(.75, 1, 1.1))
        link((x, -y+.04, z+.98), (x, -y+.28, z+.86), .065, '#608A80')
        ball((x, -y-.08, z+1.20), .16, '#D9AB85')
        ball((x, -y-.08, z+1.31), .17, '#BCA36C', scale=(1, 1, .38))
    else:
        for dy in (-.12, .12):
            link((x, -y+dy, z+.12), (x, -y+dy, z+.48), .075, '#66574D')
            ball((x, -y+dy+.04, z+.09), .10, '#493E38', scale=(.8, 1.3, .55))
        ball((x, -y, z+.66), .26, '#9A716D', scale=(.8, 1, 1.25))
        ball((x, -y, z+1.08), .16, '#DAB08B')
        ball((x, -y-.02, z+1.19), .16, '#766353', scale=(1, 1, .55))
        link((x+.18, -y, z+.82), (x+.26, -y+.04, z+.46), .065, '#9A716D')
        ball((x+.26, -y+.04, z+.37), .19, '#B28A55', scale=(.85, 1, .65))
        for dy in (-.14, .14):
            link((x+.26, -y+dy, z+.39), (x+.26, -y, z+.62), .025, '#76583C')
    return list(set(bpy.context.collection.objects) - before)

def shutter(opening=0):
    """One neighbour's shutters swing apart over the already open window."""
    before = set(bpy.context.collection.objects)
    u, front, height = 1.55, -2.15, 1.5
    # Each leaf pivots about its outside edge; its narrowing reveals the glass below.
    for side in (-1, 1):
        width = 0.38 * (1 - opening)
        center = u + side * (0.39 - width / 2)
        block(center, front + 0.16, height - 0.87, width, 0.10, 0.96, GREEN(), 0.012)
        for z in (-0.28, 0.28):
            block(center, front + 0.22, height - 0.87 + z, width, 0.035, 0.045, BEAM(), 0.008)
    return list(set(bpy.context.collection.objects) - before)


def lit_window(u, front, height):
    """A pane just before the window's glass and behind its bars; pack.py gives it its light."""
    return [box((u, -front - 0.087, height - 0.87), (0.76, 0.004, 0.98), '#FFC86A', bevel=0)]


def lit_attic(end, y, height):
    """The same for the little window in the gable at `end`."""
    return [box((end + 0.077, -y, height + 0.45), (0.004, 0.6, 0.55), '#FFC86A', bevel=0)]


def lit_lantern(x, y):
    """The two panes of a lantern that face the camera, between its iron corners."""
    return [box((x + 0.087, -y, LAMP_UP + 0.155), (0.004, 0.17, 0.25), '#FFC86A', bevel=0),
            box((x, -y - 0.087, LAMP_UP + 0.155), (0.17, 0.004, 0.25), '#FFC86A', bevel=0)]


def halo():
    """Only its size counts: pack.py turns it into a warm glow."""
    return [ball((0, 0, 0), 1.0, '#FFC86A', scale=(1, 1, 0.02))]


def raindrop():
    """A short streak; the game leans it the way it falls."""
    return [cylinder((0, 0, 0), 0.024, 0.5, '#DCE8EE', bevel=0)]


def ripple():
    """A ring flat on the water or the stones."""
    bpy.ops.mesh.primitive_torus_add(major_radius=0.24, minor_radius=0.022)
    return [finish(bpy.context.object, '#E4EEEC', 0.6, 0, 0)]


def moving_parts(waves):
    """
    Builds the district once with all that moves in it. Yields the name of each frame of the `street` sheet, the
    objects seen in it, whether the rest of the district cuts away what it covers of them or is not there, and
    what only adds to the shadow of this frame, the lawn that catches it first.
    """
    district()
    lawn = [obj for obj in bpy.data.objects if obj.type == 'MESH' and obj.data.materials and obj.data.materials[0].name == 'lawn']
    line = laundry_line()
    washing = [laundry(i / waves) for i in range(waves)]
    yield from ((f'crown-{i + 1}', CROWNS[at], True, []) for i, at in enumerate(SWAYING))
    yield 'laundry-line', line, False, lawn[:1] + washing[0]
    yield from ((f'laundry-{i + 1}', pieces, False, []) for i, pieces in enumerate(washing))
    yield from ((f'smoke-{i + 1}', puff(i), False, []) for i in range(3))
    yield 'glint', glint(), False, []
    yield 'cloud', cloud(), False, []
    yield 'cat-walk', cat(), False, []
    yield 'cat-sit', cat(True), False, []
    yield 'sparrows', sparrows(), False, []
    yield 'cyclist', passer(True), False, []
    yield 'neighbour', passer(), False, []
    yield 'shutter-closed', shutter(), False, []
    yield 'shutter-half', shutter(0.55), False, []
    windows = [(lit_window, at) for at in LIT_FRONTS] + [(lit_attic, at) for at in LIT_GABLES]
    yield from ((f'lit-{i + 1}', pane(*at), True, []) for i, (pane, at) in enumerate(windows))
    yield from ((f'lamp-lit-{i + 1}', lit_lantern(*at), True, []) for i, at in enumerate(LAMPS))
    yield 'halo', halo(), False, []
    yield 'raindrop', raindrop(), False, []
    yield 'ripple', ripple(), False, []
