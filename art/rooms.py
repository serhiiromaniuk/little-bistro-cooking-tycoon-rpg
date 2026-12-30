"""The floors, walls and fixed furnishing behind the stations, in the game's own projection.

The kitchen keeps the plaster and brick of the style target. The hall's boards and plaster (`TINTED`) are left pale
and the game multiplies the player's colours into them, and into nothing else."""
import json
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

from corner import (BEAM, GREEN, GREEN_DARK, IRON, PLASTER, STONES, bottle, glow, jar, lamp_glass, paint, photo, plant, slab,
                    stones, surface)
from render import ball, box, cylinder, linear, ring

# What stands on the kitchen's floor, one to a cell. The game keeps everybody off these cells (core/paths.ts).
PROPS = json.loads((Path(__file__).resolve().parents[1] / 'src' / 'content' / 'props.json').read_text())
WALL = 1.58  # 62 px
RAIL = 0.52  # the dado rail between the two shades of the hall's wall; `paintRoom` splits its colours here
TINTED = ('hall-plaster', 'hall-board')  # material names, for the mask
JARS = ('#C94532', '#E6D4B9', '#D9A441', '#6E8F4A', '#B4502F', '#3E8E98')
PORCELAIN, BRASS = '#F4F1E8', '#C79A45'


class Face:
    """A wall seen from the room: `u` runs along it from the corner, `out` into the room."""

    def __init__(self, back):
        self.back = back

    def at(self, u, out, z):
        return (u, -out, z) if self.back else (out, -u, z)

    def size(self, du, dout, dz):
        return (du, dout, dz) if self.back else (dout, du, dz)

    def slab(self, at, size, made, bevel=0.012):
        return slab(self.at(*at), self.size(*size), made, bevel)

    def box(self, at, size, color, **kw):
        return box(self.at(*at), self.size(*size), color, **kw)

    @property
    def flat(self):
        """Turns a cylinder's round end to the room."""
        return (math.pi / 2, 0, 0) if self.back else (0, math.pi / 2, 0)

    @property
    def along(self):
        return (0, math.pi / 2, 0) if self.back else (math.pi / 2, 0, 0)

    def disc(self, at, radius, depth, color, **kw):
        return cylinder(self.at(*at), radius, depth, color, rotation=self.flat, **kw)


BACK, LEFT = Face(True), Face(False)


def brick():
    return photo('brick', 'red_brick_03', '#FFE6D0', 1.5, 0.62, 1.0, 0.8)


def lamp(face, u, z, energy=24, base=0.0):
    """A brass wall lamp. Its warm light is baked into the wall."""
    face.disc((u, base + 0.03, z), 0.07, 0.03, '#B78A4A', metallic=0.8)
    face.slab((u, base + 0.09, z), (0.03, 0.14, 0.03), IRON(), 0.006)
    paint(ball(face.at(u, base + 0.16, z + 0.1), 0.09, '#FFE59A'), lamp_glass())
    cylinder(face.at(u, base + 0.16, z + 0.015), 0.055, 0.03, '#B78A4A', metallic=0.8)
    glow(*face.at(u, base + 0.27, z + 0.12), energy)


def mottled(made, pale='#FFFDF6', deep='#D9CBB2'):
    """Broad patches of trowelled tone over a wall's own grain. The game multiplies its colour into them."""
    nodes, link = made.node_tree.nodes, made.node_tree.links.new
    base = nodes['Principled BSDF'].inputs['Base Color']
    place, noise, ramp, over = (nodes.new(t) for t in ('ShaderNodeNewGeometry', 'ShaderNodeTexNoise', 'ShaderNodeValToRGB', 'ShaderNodeMix'))
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 2.3, 5
    link(place.outputs['Position'], noise.inputs['Vector'])
    link(noise.outputs['Fac'], ramp.inputs['Fac'])
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0.4, linear(deep)
    stops[1].position, stops[1].color = 0.62, linear(pale)
    over.data_type, over.blend_type = 'RGBA', 'MULTIPLY'
    over.inputs['Factor'].default_value = 1
    link(base.links[0].from_socket, over.inputs[6])
    link(ramp.outputs['Color'], over.inputs[7])
    link(over.outputs[2], base)
    return made


def shelves(face, u0, u1, z0, levels, step=0.34):
    """An open green wall cupboard filled with jars, bottles and plates."""
    height, mid, width = step * levels, (u0 + u1) / 2, u1 - u0
    face.slab((mid, 0.02, z0 + height / 2), (width, 0.03, height), GREEN_DARK(), 0.006)
    for u in (u0 + 0.025, u1 - 0.025):
        face.slab((u, 0.11, z0 + height / 2), (0.05, 0.2, height), GREEN(), 0.01)
    for level in range(levels + 1):
        top = level == levels
        face.slab((mid, 0.12 + 0.02 * top, z0 + step * level), (width + 0.06 + 0.06 * top, 0.23 + 0.05 * top, 0.045 + 0.02 * top),
                  GREEN(), 0.012)
    for level in range(levels):
        z, room = z0 + step * level + 0.024, width - 0.16
        if level % 2 == 0:
            count = round(room / 0.155)
            for i in range(count + 1):
                x, y, _ = face.at(u0 + 0.08 + room * i / count, 0.13, 0)
                jar(x, y, z, JARS[(i + level * 2) % len(JARS)], 0.058, 0.15)
        else:
            plates = max(1, round(room * 0.55 / 0.22))
            for i in range(plates):
                u = u0 + 0.15 + i * 0.2
                face.disc((u, 0.08, z + 0.125), 0.115, 0.018, PORCELAIN, bevel=0.006)
                rim = ring(face.at(u, 0.095, z + 0.125), 0.08, 0.008, '#4C6F8C', metallic=0)
                rim.rotation_euler = face.flat
            u = u0 + 0.15 + plates * 0.2
            while u < u1 - 0.06:
                x, y, _ = face.at(u, 0.12, 0)
                cylinder((x, y, z + 0.08), 0.045, 0.16, random.choice(('#35502C', '#5A2A20', '#37636A')), bevel=0.02)
                cylinder((x, y, z + 0.195), 0.018, 0.08, '#35502C')
                u += 0.12


def pans(face, u, z):
    face.slab((u, 0.04, z), (0.66, 0.04, 0.05), IRON(), 0.01)
    for du, r, body in ((-0.22, 0.1, '#3A4246'), (0.02, 0.13, '#3A4246'), (0.25, 0.095, '#B4623A')):
        face.disc((u + du, 0.05, z - 0.3), r, 0.045, body, metallic=0.7)
        face.disc((u + du, 0.075, z - 0.3), r * 0.76, 0.012, '#4B555A' if body[1] == '3' else '#C98058', metallic=0.7)
        face.box((u + du, 0.05, z - 0.3 + r + 0.075), (0.03, 0.02, 0.16), '#23282B', bevel=0.006, metallic=0.6)


def clock(face, u, z):
    face.disc((u, 0.04, z), 0.22, 0.05, '#6B4026')
    face.disc((u, 0.07, z), 0.18, 0.02, '#FFF8EB')
    face.box((u, 0.09, z + 0.05), (0.02, 0.012, 0.11), '#23282B', bevel=0.003)
    face.box((u - 0.045, 0.09, z), (0.1, 0.012, 0.02), '#23282B', bevel=0.003)


def window(face, u, width, z0, z1):
    mid, height = (z0 + z1) / 2, z1 - z0
    face.slab((u, 0.025, mid), (width + 0.12, 0.05, height + 0.12), BEAM(), 0.012)
    face.box((u, 0.055, mid), (width, 0.012, height), '#2C525C', bevel=0.003)
    for i in (-1, 0, 1):
        face.slab((u + i * width / 4, 0.065, mid), (0.028, 0.02, height), BEAM(), 0.004)
    face.slab((u, 0.065, mid + height * 0.16), (width, 0.02, 0.028), BEAM(), 0.004)
    face.slab((u, 0.08, z0 - 0.06), (width + 0.2, 0.15, 0.045), BEAM(), 0.01)
    for side in (-1, 1):
        for i in range(3):
            cylinder(face.at(u + side * (width / 2 - 0.02 + i * 0.05), 0.1, mid + 0.01), 0.036, height + 0.06, '#E0A03C', bevel=0.012)
        band = ring(face.at(u + side * (width / 2 + 0.03), 0.1, mid - height * 0.14), 0.075, 0.017, '#8A2F22', metallic=0)
        band.scale = (1, 0.6, 1) if face.back else (0.6, 1, 1)
    cylinder(face.at(u, 0.1, z1 + 0.05), 0.022, width + 0.36, BRASS, metallic=0.9, rotation=face.along)


def walls(kitchen_depth):
    # Kitchen: warm plaster on both walls, brick behind the cookers and round the window.
    LEFT.slab((kitchen_depth / 2, -0.11, WALL / 2 - 0.1), (kitchen_depth, 0.22, WALL + 0.2), PLASTER())
    BACK.slab((3.0, -0.11, WALL / 2 - 0.1), (6.0, 0.22, WALL + 0.2), PLASTER())
    BACK.slab((4.52, 0.012, WALL / 2), (2.96, 0.03, WALL), brick(), 0.004)
    # Hall: pale plaster above boarding, tinted by the game.
    pale = mottled(photo('hall-plaster', 'painted_plaster_wall', '#FFF8E4', 1.95, 0.55, 1.0, 0.3, True))
    BACK.slab((9.0, -0.11, WALL / 2 - 0.1), (6.0, 0.22, WALL + 0.2), pale)
    boards = photo('hall-plaster-boards', 'kitchen_wood', '#FFF8E4', 4.6, 0.9, 0.8, 0.3, True)
    for i in range(30):
        BACK.slab((6.1 + i * 0.2, 0.012, RAIL / 2), (0.19, 0.03, RAIL), boards, 0.006)
    BACK.slab((9.0, 0.035, RAIL), (5.9, 0.07, 0.055), BEAM(), 0.01)
    # Caps, skirting and posts of timber; stone where a wall is cut.
    BACK.slab((5.98, -0.11, WALL + 0.03), (12.5, 0.32, 0.07), BEAM(), 0.015)
    LEFT.slab((kitchen_depth / 2, -0.11, WALL + 0.028), (kitchen_depth + 0.2, 0.32, 0.07), BEAM(), 0.015)
    BACK.slab((6.0, 0.02, 0.06), (12.0, 0.05, 0.14), BEAM(), 0.01)
    LEFT.slab((kitchen_depth / 2, 0.02, 0.06), (kitchen_depth, 0.05, 0.14), BEAM(), 0.01)
    for u in (0.05, 3.02, 6.0):
        BACK.slab((u, 0.03, WALL / 2), (0.12, 0.07, WALL), BEAM())
    stones((11.86, -0.1, -0.2), (12.1, 0.24, WALL), 0.17)
    stones((-0.24, -kitchen_depth - 0.1, -0.2), (0.1, -kitchen_depth + 0.14, WALL), 0.17)
    sign_bracket()


def sign_bracket():
    """A post on the right end of the back wall and its iron arm, level on the screen, with the two chains the
    bistro's name hangs on. Up there the name stands behind nobody and nobody walks under it. `NAME_AT` in
    src/scene/BistroScene.ts hangs the name to the chains."""
    start = Vector((11.98, 0.07, 3.75))
    along = Vector((-1, -1, 0)).normalized()
    slab((start.x, start.y, (WALL + start.z) / 2), (0.1, 0.1, start.z - WALL), BEAM(), 0.012)
    ball((start.x, start.y, start.z + 0.07), 0.065, BRASS, roughness=0.3)
    paint(cylinder(tuple(start + along), 0.028, 2.0, '#23282B', rotation=(0, math.pi / 2, math.pi / 4)), IRON())
    ball(tuple(start + along * 2.02), 0.05, BRASS, roughness=0.3)
    # A curved stay from the post up to the arm.
    for i in range(17):
        t = i / 16
        paint(ball(tuple(start + along * 0.5 * t + Vector((0, 0, -0.5 * (1 - t) ** 1.6))), 0.024, '#23282B'), IRON())
    for far in (0.4, 1.7):
        for i in range(7):
            link = ring(tuple(start + along * far + Vector((0, 0, -0.04 - i * 0.045))), 0.026, 0.009, '#3B4448')
            link.rotation_euler = (math.pi / 2, 0, math.pi / 4 + (i % 2) * math.pi / 2)


def basket(x, y, r=0.2):
    cylinder((x, y, r * 0.7), r, r * 1.4, '#9C6B34', bevel=0.05)
    for i in range(3):
        ring((x, y, r * (0.3 + i * 0.42)), r, 0.018, '#B98A4A', metallic=0)
    for _ in range(14):
        ball((x + random.uniform(-.6, .6) * r, y + random.uniform(-.6, .6) * r, r * 1.45 + random.uniform(0, 0.05)), 0.058,
             random.choice(('#C94532', '#D9822B', '#7FA746', '#D9A441')))


def sack(x, y, r=0.18):
    cloth = surface('sack', '#A88B5E', '#D2B787', 30, 1.0, bump=0.8)
    paint(ball((x, y, r), r, '#C6AA78', scale=(1, 1, 1.2)), cloth)
    paint(ball((x, y, r * 2.15), r * 0.42, '#C6AA78', scale=(1, 1, 0.8)), cloth)
    ring((x, y, r * 1.95), r * 0.36, 0.014, '#7A5A34', metallic=0)


def crate(x, y, z, colors, w=0.42, d=0.34):
    for side in (-1, 1):
        for level in range(2):
            slab((x, y + side * d / 2, z + 0.055 + level * 0.1), (w, 0.022, 0.08), BEAM(), 0.004)
            slab((x + side * w / 2, y, z + 0.055 + level * 0.1), (0.022, d, 0.08), BEAM(), 0.004)
    slab((x, y, z + 0.07), (w - 0.03, d - 0.03, 0.12), BEAM(), 0.004)
    for i in range(5):
        for j in range(4):
            ball((x + (i - 2) * w * 0.19, y + (j - 1.5) * d * 0.23, z + 0.17 + random.uniform(0, 0.03)), 0.05, random.choice(colors))


def kitchen_dressing():
    """Fixed things on the kitchen's walls. What stands on the floor is in `props`."""
    # The corner: cupboards on both walls.
    shelves(BACK, 0.2, 0.98, 0.82, 2)
    pans(LEFT, 0.95, 1.36)
    # Over the board.
    shelves(BACK, 2.05, 2.9, 0.82, 2)
    # The hearth wall: a stone breast on brick, a timber mantel with copper, warm light under it.
    stones((3.1, -0.08, 0.0), (3.3, 0.0, 1.17), 0.17)
    stones((4.76, -0.08, 0.0), (4.96, 0.0, 1.17), 0.17)
    BACK.slab((4.03, 0.14, 1.2), (2.02, 0.28, 0.08), BEAM(), 0.018)
    for u, r, h, color in ((3.3, 0.09, 0.13, '#B4623A'), (3.98, 0.1, 0.12, '#3A4246'), (4.72, 0.08, 0.14, '#B4623A')):
        cylinder((u, -0.14, 1.24 + h / 2), r, h, color, bevel=0.03, metallic=0.75)
        ball((u, -0.14, 1.25 + h), 0.02, '#23282B')
    for u, color in ((3.52, '#D9A441'), (3.68, '#A8432F'), (4.28, '#E6D4B9'), (4.45, '#6E8F4A')):
        jar(u, -0.14, 1.24, color, 0.06, 0.15)
    glow(4.0, -0.3, 1.0, 14)
    window(BACK, 5.45, 0.62, 0.55, 1.32)
    # Above the sink, then a stone pier with a lamp, the clock over the worktop, and a second shelf.
    shelves(LEFT, 1.98, 2.92, 1.02, 1, 0.36)
    stones((0.0, -3.79, 0.0), (0.14, -3.45, WALL - 0.02), 0.16)
    lamp(LEFT, 3.62, 1.08, base=0.13)
    clock(LEFT, 4.45, 1.18)
    LEFT.slab((5.45, 0.09, 1.02), (0.9, 0.18, 0.045), GREEN(), 0.012)
    for i in range(5):
        jar(0.1, -5.1 - i * 0.17, 1.04, JARS[i], 0.06, 0.15)
    herbs(6.08)
    lamp(LEFT, 6.35, 1.12)


TOMATOES, GREENS = ('#C94532', '#D9622B'), ('#7FA746', '#5E8C38')


def planter(x, y):
    """The front corner: a stone plinth with a plant and two crates of vegetables against the wall."""
    stones((x - 0.48, y - 0.38, 0.0), (x - 0.08, y + 0.02, 0.5), 0.16)
    slab((x - 0.26, y - 0.18, 0.525), (0.46, 0.46, 0.05), BEAM(), 0.014)
    plant(x - 0.26, y - 0.18, 0.55, '#E2533B')
    crate(x - 0.2, y + 0.26, 0.0, TOMATOES)
    crate(x - 0.23, y + 0.29, 0.2, GREENS, 0.36, 0.3)


def greens(x, y):
    crate(x - 0.08, y + 0.06, 0.0, GREENS, 0.5, 0.36)
    for dx, dy in ((0.28, -0.2), (0.16, -0.31)):
        ball((x + dx, y + dy, 0.08), 0.085, '#7FA746', scale=(1, 1, 0.85))


def broom(x, y):
    """A broom against the back wall and the dustpan's pail beside it."""
    lean, top = 0.3, (x + 0.12, y + 0.43, 0.98)
    stick = (top[0], top[1] - math.sin(lean) * 0.46, top[2] - math.cos(lean) * 0.46)
    cylinder(stick, 0.022, 0.92, '#B98A4A', rotation=(-lean, 0, 0))
    head = (x + 0.12, top[1] - math.sin(lean) * 0.9, 0.1)
    box((head[0], head[1] + 0.02, head[2] + 0.06), (0.26, 0.08, 0.055), '#8A2F22', bevel=0.012)
    for i in range(34):
        dx = random.uniform(-0.13, 0.13)
        box((head[0] + dx, head[1] + random.uniform(-0.03, 0.03), 0.07), (0.016, 0.016, 0.15), random.choice(('#D9A441', '#C9933A', '#E0B862')),
            bevel=0.003)
    cylinder((x - 0.22, y + 0.2, 0.13), 0.14, 0.26, '#8C979B', bevel=0.02, metallic=0.7, roughness=0.4)
    ring((x - 0.22, y + 0.2, 0.262), 0.14, 0.012, '#5C6A6C')


def sacks(x, y):
    sack(x - 0.1, y + 0.12, 0.2)
    sack(x + 0.2, y - 0.1, 0.16)
    for dx, dy, r in ((-0.14, -0.22, 0.065), (0.0, -0.3, 0.055)):
        ball((x + dx, y + dy, r * 0.8), r, '#D9A441', scale=(1, 1, 0.85))


def crates(x, y):
    crate(x, y + 0.04, 0.0, TOMATOES, 0.54, 0.44)
    crate(x - 0.06, y + 0.08, 0.21, ('#E0A03C', '#D9822B'), 0.4, 0.32)


def potatoes(x, y):
    basket(x + 0.04, y + 0.06, 0.2)
    sack(x - 0.24, y - 0.16, 0.12)


PROP_KINDS = {build.__name__: build for build in (planter, greens, broom, sacks, crates, potatoes)}


def props():
    for prop in PROPS:
        before = set(bpy.data.objects)
        x, y = prop['x'] + 0.5, -prop['y'] - 0.5
        PROP_KINDS[prop['kind']](x, y)
        # Nothing may reach over into a cell somebody stands on.
        bpy.context.view_layer.update()
        for obj in set(bpy.data.objects) - before:
            if obj.type != 'MESH':
                continue
            for corner in obj.bound_box:
                point = obj.matrix_world @ Vector(corner)
                if abs(point.x - x) > 0.52 or abs(point.y - y) > 0.52:
                    raise ValueError(f"{prop['kind']} leaves its cell at {point.x:.2f}, {point.y:.2f}")


def herbs(u):
    for du, pale in ((-0.1, False), (0.02, True), (0.13, False)):
        LEFT.box((u + du, 0.03, 1.3), (0.01, 0.015, 0.2), '#7A5A34', bevel=0.002)
        for _ in range(12):
            ball(LEFT.at(u + du + random.uniform(-.035, .035), 0.05, 1.2 - random.uniform(0, 0.24)), 0.028,
                 '#EDE3CC' if pale else random.choice(('#4F6B2E', '#6F8A3C')), scale=(1, 0.8, 1.2))


def hall_dressing():
    """Between the player's own decor spots (`decorSpots` in src/content/decor.ts)."""
    lamp(BACK, 6.98, 0.98, 48)
    window(BACK, 8.5, 0.9, 0.66, 1.26)
    lamp(BACK, 9.4, 0.98, 48)
    glow(11.4, -0.4, 1.1, 20)


def runner(x, y, length, along_x):
    """A red woven runner with pale stripes along it and a fringe at both ends."""
    weave = surface('rug', '#7E2A20', '#B04A34', 40, 0.95, bump=0.6)
    line = surface('rug-line', '#C79A55', '#E8C27E', 40, 0.95)
    place = lambda along, across, z: (x + along, y + across, z) if along_x else (x + across, y + along, z)
    size = lambda along, across, high: (along, across, high) if along_x else (across, along, high)
    slab(place(0, 0, 0.004), size(length, 0.72, 0.012), weave, 0.004)
    for across in (-0.27, -0.19, 0.19, 0.27):
        slab(place(0, across, 0.011), size(length, 0.04, 0.006), line, 0.002)
    for i in range(12):
        for end in (-1, 1):
            box(place(end * (length / 2 + 0.05), -0.34 + i * 0.062, 0.005), size(0.1, 0.018, 0.008), '#E6D4B9', bevel=0.003)


def drain(x, y):
    """An iron grate set into the tiles, in a stone rim."""
    slab((x, y, 0.001), (0.46, 0.46, 0.006), surface('drain-rim', '#8E897A', '#ABA593', 18, 0.8), 0.003)
    slab((x, y, 0.004), (0.34, 0.34, 0.006), IRON(), 0.003)
    for i in range(5):
        box((x, y - 0.12 + i * 0.06, 0.008), (0.27, 0.022, 0.003), '#14181A', bevel=0.001)


def wear(cells):
    """Hairline cracks across some tiles and chips knocked off their corners."""
    for x, y in cells:
        px, py, turn = x + random.uniform(0.15, 0.4), -y - random.uniform(0.2, 0.8), random.uniform(-0.7, 0.7)
        for _ in range(5):
            length = random.uniform(0.08, 0.15)
            box((px + math.cos(turn) * length / 2, py + math.sin(turn) * length / 2, 0.0004), (length, 0.009, 0.001), '#8F8B7C',
                bevel=0, turn=turn)
            px, py = px + math.cos(turn) * length, py + math.sin(turn) * length
            turn += random.uniform(-0.8, 0.8)
        for _ in range(2):
            corner = (x + random.choice((0.05, 0.95)), -y - random.choice((0.05, 0.95)), 0.0004)
            box(corner, (0.065, 0.045, 0.001), '#A5A091', bevel=0, turn=random.uniform(0, 3))


def floor(depth):
    random.seed(11)
    marble = lambda name, tint, gain: mottled(photo(name, 'marble_01', tint, gain, 0.3, 0.22, 0.10, True), '#FFFFFF', '#DCD4C2')
    slab((3.0, -4.0, -0.14), (6.0, 8.0, 0.24), photo('foundation', 'marble_01', '#B9A58C', 2.0, 0.4, 0.5, 0.2, True), 0.008)
    # A checker of two shades, each tile a little its own, with a few warmer ones laid in as repairs.
    pale = [marble(f'floor-{i}', tint, 2.55) for i, tint in enumerate(('#F2F6E8', '#F4F1E2', '#E9F0E4'))]
    shade = [marble(f'floor-shade-{i}', tint, 2.35) for i, tint in enumerate(('#E4EBDC', '#E7E4D3', '#D9E3D6'))]
    repair = marble('floor-repair', '#E8D9BC', 2.3)
    for x in range(6):
        for y in range(8):
            made = repair if (x, y) in ((1, 6), (4, 2), (2, 3)) else random.choice(pale if (x + y) % 2 else shade)
            slab((x + 0.5, -y - 0.5, -0.02), (0.972, 0.972, 0.04), made, 0.01)
    wear(((1, 3), (3, 5), (4, 6), (2, 1), (1, 7), (5, 3), (3, 2)))
    drain(3.5, -4.5)
    # The hall: boards along grid x, pale until the game tints them, on the same stone base.
    slab((9.0, -depth / 2, -0.15), (6.0, depth, 0.22), photo('foundation', 'marble_01', '#B9A58C', 2.0, 0.4, 0.5, 0.2, True), 0.01)
    slab((9.0, -depth / 2, -0.035), (5.98, depth - 0.02, 0.03), photo('gap', 'wood_table_001', '#7A6248', 5.0, 0.7, 1.0, 0.1, True), 0.004)
    boards = [photo(f'hall-board{i}', 'wood_table_001', tint, gain, 0.6 + i * 0.07, 1.0, 0.25, True) for i, (tint, gain) in enumerate(
        (('#FFFAF0', 34), ('#F6EEDF', 31), ('#FFFDF6', 37)))]
    for row in range(depth * 3):
        x = 6.0 - random.uniform(0, 1.2)
        while x < 12:
            length = random.uniform(1.3, 2.3)
            a, b = max(x, 6.0), min(x + length, 12.0)
            if b - a > 0.02:
                slab(((a + b) / 2, -(row + 0.5) / 3, -0.02), (b - a - 0.012, 1 / 3 - 0.012, 0.04), random.choice(boards), 0.005)
            x += length
    slab((6.0, -4.0, -0.012), (0.09, 8.0, 0.034), BEAM(), 0.006)


def ground(depth):
    """A narrow earthen footing beneath the cutaway, following both hall sizes."""
    soil = photo('ground', 'marble_01', '#8C8061', 1.35, 0.5, 0.5, 0.3, True)
    slab((2.99, -4.0, -0.22), (6.02, 8.02, 0.08), soil, 0.005)
    slab((9.01, -depth / 2, -0.22), (6.02, depth + 0.02, 0.08), soil, 0.005)


def exterior_foundation(depth):
    """Stone facing on the exposed front and right edges of the cutaway."""
    state = random.getstate()
    random.seed(61)
    for start, end, y in ((0, 6, -8), (6, 12, -depth)):
        stones((start, y - 0.12, -0.23), (end, y, -0.035), 0.22)
    stones((12, -depth, -0.23), (12.12, 0, -0.035), 0.22)
    random.setstate(state)


def doorway():
    """The threshold of the door to the lane and the short low walls beside it. The door itself stands on the room
    as a picture of its own (art/stations.py)."""
    state = random.getstate()
    random.seed(12)
    middle, post = 5.0, 0.55
    slab((11.93, -middle, 0.006), (0.2, post * 2 - 0.14, 0.014), STONES[3](), 0.004)
    weave = surface('mat', '#8A6A44', '#B99462', 40, 1.0, bump=0.6)
    slab((11.58, -middle, 0.006), (0.44, 0.72, 0.012), weave, 0.004)
    for x in (11.47, 11.69):
        slab((x, -middle, 0.013), (0.03, 0.72, 0.003), GREEN(), 0.001)
    for side in (-1, 1):
        a, b = sorted((middle + side * (post + 0.07), middle + side * (post + 0.62)))
        stones((11.84, -b, -0.02), (12.04, -a, 0.34), 0.16)
        slab((11.94, -(a + b) / 2, 0.365), (0.26, b - a + 0.04, 0.05), BEAM(), 0.012)
    random.setstate(state)


def room(depth):
    ground(depth)
    floor(depth)
    exterior_foundation(depth)
    walls(8)
    # Before the cookers, and along the run of the left wall, where the cook stands.
    runner(3.5, -1.5, 1.9, True)
    runner(1.5, -4.5, 2.6, False)
    kitchen_dressing()
    props()
    hall_dressing()
    if depth > 8:
        # The new part of the hall stands beside the kitchen's front edge: a low kerb closes it.
        stones((5.86, -depth, -0.2), (6.0, -8.02, 0.13), 0.16)
        slab((5.93, -(depth + 8) / 2, 0.15), (0.2, depth - 8, 0.05), BEAM(), 0.012)
    doorway()


def flowers(x, y, z, length, along_x):
    """A planter box on the rail."""
    slab((x, y, z + 0.06), (length, 0.14, 0.12) if along_x else (0.14, length, 0.12), GREEN(), 0.012)
    for _ in range(round(length * 60)):
        a, b = random.uniform(-.5, .5) * length, random.uniform(-.07, .07)
        dx, dy = (a, b) if along_x else (b, a)
        ball((x + dx, y + dy, z + 0.14 + random.uniform(0, 0.09)), 0.04, random.choice(('#3F6A2C', '#5E8C38', '#7FA746')),
             scale=(1, 0.7, 0.6), rotation=(random.random(), random.random(), random.random() * 3))
    for _ in range(round(length * 18)):
        a, b = random.uniform(-.48, .48) * length, random.uniform(-.07, .07)
        dx, dy = (a, b) if along_x else (b, a)
        ball((x + dx, y + dy, z + 0.22 + random.uniform(0, 0.04)), 0.03, random.choice(('#E2533B', '#E9D0E8', '#FFE59A')))


def lantern(x, y, z, lit):
    slab((x, y, z + 0.012), (0.13, 0.13, 0.025), IRON(), 0.006)
    glass = box((x, y, z + 0.09), (0.075, 0.075, 0.12), '#5C6A6C', bevel=0.01)
    if lit:
        paint(glass, lamp_glass())
        glow(x - 0.15, y + (0.15 if y < -5 else -0.15), z + 0.09, 2.5)
    slab((x, y, z + 0.17), (0.14, 0.14, 0.03), IRON(), 0.012)
    ball((x, y, z + 0.2), 0.02, '#23282B')


def terrace(closed):
    """The deck beyond the hall's right wall: grid x 12..15, y 3..8. All that stands is on the rail line."""
    tone = ('#A8A094', 5.5) if closed else ('#E2AE74', 8.0)
    woods = [photo(f'deck{i}', 'wood_table_001', tone[0], tone[1] * gain, 0.7 + i * 0.06, 0.5 if closed else 1.0, 0.3, True)
             for i, gain in enumerate((1.0, 0.92, 1.07))]
    slab((13.5, -5.5, -0.13), (2.96, 4.96, 0.12), photo('floor-base', 'marble_01', '#DDE0D2', 2.3, 0.3, 0.3, 0.1, True), 0.01)
    for i in range(15):
        joint = 12 + random.uniform(0.8, 2.2)
        for a, b in ((12.0, joint), (joint, 15.0)):
            slab(((a + b) / 2, -3 - (i + 0.5) / 3, -0.04), (b - a - 0.012, 1 / 3 - 0.015, 0.08), random.choice(woods), 0.008)
    corners = [(12.08, -3.08), (14.92, -3.08), (14.92, -7.92), (12.08, -7.92)]
    # The way in from the lane: a gap in the outer rail between two low posts (`WAY` in src/scene/street.ts).
    gate = (-3.35, -4.3)
    for y in gate:
        stones((14.85, y - 0.07, -0.05), (14.99, y + 0.07, 0.38), 0.14)
        slab((14.92, y, 0.4), (0.18, 0.18, 0.045), BEAM(), 0.012)
    rails = [(corners[0], corners[1]), (corners[1], (14.92, gate[0])), ((14.92, gate[1]), corners[2]), (corners[2], corners[3])]
    for (x0, y0), (x1, y1) in rails:
        count = round(max(abs(x1 - x0), abs(y1 - y0))) * 3
        for i in range(1, count):
            slab((x0 + (x1 - x0) * i / count, y0 + (y1 - y0) * i / count, 0.17), (0.04, 0.04, 0.32), GREEN(), 0.008)
        for z, depth in ((0.07, 0.04), (0.34, 0.09)):
            slab(((x0 + x1) / 2, (y0 + y1) / 2, z), (max(abs(x1 - x0), depth), max(abs(y1 - y0), depth), 0.045),
                 BEAM() if z > 0.2 else GREEN(), 0.01)
    for x, y in corners:
        stones((x - 0.1, y - 0.1, -0.05), (x + 0.1, y + 0.1, 0.4), 0.14)
        slab((x, y, 0.42), (0.26, 0.26, 0.05), BEAM(), 0.012)
        lantern(x, y, 0.445, not closed)
    flowers(13.5, -3.08, 0.36, 1.5, True)
    flowers(14.92, -5.0, 0.36, 1.1, False)
    flowers(14.92, -6.5, 0.36, 1.1, False)
    if closed:
        for x, y, r in ((12.7, -3.9, 0.3), (13.8, -5.0, 0.34), (12.9, -6.4, 0.26), (14.0, -7.2, 0.3)):
            for dx, dy, k in ((0, 0, 1), (0.22, 0.1, 0.6)):
                ball((x + dx, y + dy, 0.0), r * k, '#7F9DB4', scale=(1, 0.8, 0.012))
        # A striped barrier along the hall's edge, clear of the door.
        for y in (-3.6, -4.3, -5.7, -7.4):
            for dy in (-0.09, 0.09):
                box((12.08, y + dy * 0.5, 0.16), (0.04, 0.04, 0.34), '#6B4A2F', bevel=0.008)
        for i in range(20):
            y = -3.4 - (i + 0.5) * 0.21
            if not -5.65 < y < -4.35:
                box((12.08, y, 0.33), (0.05, 0.208, 0.11), '#B0392F' if i % 2 else '#F2E8D5', bevel=0.004)


# name: builder, frame size, pixel of the grid's origin in the frame (1x)
ROOMS = {
    'room': (lambda: room(8), (960, 540), (400, 105)),
    'room-large': (lambda: room(11), (960, 540), (400, 105)),
    'terrace': (lambda: terrace(False), (256, 160), (-128, -216)),
    'terrace-closed': (lambda: terrace(True), (256, 160), (-128, -216)),
}
