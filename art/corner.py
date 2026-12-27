"""Style target: one kitchen corner in full detail. `blender -b -P art/corner.py [-- percent]` writes art/out/corner.png."""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

from render import OUT, ball, box, cylinder, lev, linear, material, ring

random.seed(7)


def surface(name, dark, light, scale, roughness, stretch=(1, 1, 1), bump=0.0, metallic=0.0):
    """A material mottled between two colours by noise; stretched noise reads as wood grain."""
    found = bpy.data.materials.get(name)
    if found:
        return found
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    nodes, link = made.node_tree.nodes, made.node_tree.links.new
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    place, mapping, noise, ramp = (nodes.new(t) for t in (
        'ShaderNodeNewGeometry', 'ShaderNodeMapping', 'ShaderNodeTexNoise', 'ShaderNodeValToRGB'))
    mapping.inputs['Scale'].default_value = stretch
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = scale, 6
    noise.inputs['Roughness'].default_value = 0.65
    link(place.outputs['Position'], mapping.inputs['Vector'])
    link(mapping.outputs['Vector'], noise.inputs['Vector'])
    link(noise.outputs['Fac'], ramp.inputs['Fac'])
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0.36, linear(dark)
    stops[1].position, stops[1].color = 0.66, linear(light)
    link(ramp.outputs['Color'], shader.inputs['Base Color'])
    if bump:
        relief = nodes.new('ShaderNodeBump')
        relief.inputs['Strength'].default_value, relief.inputs['Distance'].default_value = bump, 0.03
        link(noise.outputs['Fac'], relief.inputs['Height'])
        link(relief.outputs['Normal'], shader.inputs['Normal'])
    return made


def paint(obj, made):
    obj.data.materials[0] = made
    return obj


RED_X = lambda: surface('red-x', '#76281A', '#B4502F', 3, 0.28, (0.7, 7, 7), 0.15)
RED_Y = lambda: surface('red-y', '#76281A', '#B4502F', 3, 0.28, (7, 0.7, 7), 0.15)
GREEN = lambda: surface('green', '#4F5C2E', '#8A9452', 2.5, 0.5, (5, 5, 0.8), 0.35)
GREEN_DARK = lambda: surface('green-dark', '#333E1E', '#5B6636', 2.5, 0.55, (5, 5, 0.8), 0.35)
BOARDS = lambda: surface('boards', '#8A5730', '#C08A55', 2, 0.35, (6, 0.6, 6), 0.1)
PLASTER = lambda: surface('plaster', '#E2C886', '#F3E0A6', 1.6, 0.85, bump=0.2)
STEEL = lambda: surface('steel', '#6E7880', '#AEB8BD', 2, 0.25, (1, 1, 9), metallic=0.85)
IRON = lambda: surface('iron', '#23282B', '#454E52', 9, 0.4, bump=0.2, metallic=0.6)
STONES = [lambda c=c, i=i: surface(f'stone{i}', c[0], c[1], 9, 0.8, bump=0.7) for i, c in enumerate(
    (('#7E6B58', '#B09A80'), ('#97826A', '#C9B496'), ('#6C5D4F', '#9A866F'), ('#A08A6E', '#D2BF9F')))]


def slab(at, size, made, bevel=0.02, turn=0.0):
    return paint(box(at, size, '#808080', bevel=bevel, turn=turn), made)


def stones(low, high, size=0.2):
    """Fills a block with rounded stones laid in courses over dark mortar."""
    (x0, y0, z0), (x1, y1, z1) = low, high
    slab(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0 - 0.06, y1 - y0 - 0.06, z1 - z0 - 0.02),
         surface('mortar', '#4A3F34', '#66584A', 12, 0.95), 0.005)
    courses = max(1, round((z1 - z0) / (size * 0.72)))
    step = (z1 - z0) / courses
    # Only the two faces the camera sees get stones.
    for axis, a0, a1, fixed in ((0, x0, x1, y0), (1, y0, y1, x1)):
        for row in range(courses):
            a = a0
            while a < a1 - 0.01:
                width = min(size * random.uniform(0.7, 1.45), a1 - a)
                if a1 - a - width < size * 0.45:
                    width = a1 - a
                mid, z = a + width / 2, z0 + step * (row + 0.5)
                at = (mid, fixed + 0.035, z) if axis == 0 else (fixed - 0.035, mid, z)
                dims = (width - 0.022, 0.1, step - 0.022) if axis == 0 else (0.1, width - 0.022, step - 0.022)
                slab(at, dims, random.choice(STONES)(), 0.035)
                a += width


def top(x0, x1, y0, y1, z):
    """A red hardwood worktop made of planks along its longer side, with a darker lip."""
    along_x = x1 - x0 >= y1 - y0
    slab(((x0 + x1) / 2, (y0 + y1) / 2, z - 0.035), (x1 - x0, y1 - y0, 0.07),
         surface('lip', '#4E1C12', '#73301F', 3, 0.3), 0.018)
    planks = 4
    for i in range(planks):
        if along_x:
            w = (y1 - y0 - 0.08) / planks
            slab(((x0 + x1) / 2, y0 + 0.04 + w * (i + 0.5), z + 0.008), (x1 - x0 - 0.08, w - 0.008, 0.02), RED_X(), 0.006)
        else:
            w = (x1 - x0 - 0.08) / planks
            slab((x0 + 0.04 + w * (i + 0.5), (y0 + y1) / 2, z + 0.008), (w - 0.008, y1 - y0 - 0.08, 0.02), RED_Y(), 0.006)


def door(face, mid, z, width, height, brace=True):
    """A framed green door on a face that looks along -Y (face='y', at y=mid[1]) or +X (face='x')."""
    def part(u, v, w, h, depth, made):
        if face == 'y':
            slab((mid[0] + u, mid[1] - depth, z + v), (w, 0.03, h), made, 0.008)
        else:
            slab((mid[0] + depth, mid[1] + u, z + v), (0.03, w, h), made, 0.008)

    part(0, 0, width, height, 0.0, GREEN_DARK())
    rail = min(width, height) * 0.14
    for side in (-1, 1):
        part(side * (width - rail) / 2, 0, rail, height, 0.028, GREEN())
        part(0, side * (height - rail) / 2, width - rail * 2, rail, 0.028, GREEN())
    if brace:
        lean = math.atan2(height - rail * 2, width - rail * 2)
        length = math.hypot(height - rail * 2, width - rail * 2)
        if face == 'y':
            obj = slab((mid[0], mid[1] - 0.022, z), (length, 0.022, rail * 0.75), GREEN(), 0.006)
            obj.rotation_euler.y = -lean
        else:
            obj = slab((mid[0] + 0.022, mid[1], z), (0.022, length, rail * 0.75), GREEN(), 0.006)
            obj.rotation_euler.x = lean
    knob = (mid[0] + width * 0.36, mid[1] - 0.07, z) if face == 'y' else (mid[0] + 0.07, mid[1] + width * 0.36, z)
    ball(knob, 0.028, '#C79A45', roughness=0.25)


def turned_leg(x, y, height):
    for z, r, h in ((0.03, 0.07, 0.06), (0.11, 0.045, 0.1), (height * 0.5, 0.075, height * 0.42),
                    (height * 0.8, 0.045, height * 0.18), (height - 0.05, 0.07, 0.1)):
        paint(cylinder((x, y, z), r, h, '#808080', bevel=min(0.035, r * 0.6)), GREEN())


def jar(x, y, z, color, r=0.075, h=0.19):
    cylinder((x, y, z + h / 2), r, h, color, bevel=0.035, roughness=0.12)
    cylinder((x, y, z + h + 0.02), r * 0.7, 0.045, '#B78A4A', roughness=0.35, metallic=0.5)


def bottle(x, y, z, color):
    cylinder((x, y, z + 0.14), 0.065, 0.28, color, bevel=0.035, roughness=0.08)
    cylinder((x, y, z + 0.33), 0.024, 0.13, color, roughness=0.08)
    cylinder((x, y, z + 0.405), 0.028, 0.035, '#B78A4A', metallic=0.5)


def bowl(x, y, z, soup):
    cylinder((x, y, z + 0.008), 0.17, 0.016, '#F4F1E8', bevel=0.007, roughness=0.15)
    cylinder((x, y, z + 0.05), 0.105, 0.075, '#F4F1E8', bevel=0.035, roughness=0.15)
    cylinder((x, y, z + 0.09), 0.082, 0.006, soup, bevel=0.002, roughness=0.25)
    ball((x + 0.02, y - 0.015, z + 0.096), 0.02, '#5F8A34', scale=(1.3, 1, 0.4))


def plant(x, y, z, flower):
    cylinder((x, y, z + 0.09), 0.085, 0.18, '#3E8E98', bevel=0.04, roughness=0.15)
    for _ in range(38):
        dx, dy, dz = random.uniform(-.13, .13), random.uniform(-.13, .13), random.uniform(0.2, 0.42)
        ball((x + dx, y + dy, z + dz), 0.045, random.choice(('#3F6A2C', '#5E8C38', '#7FA746')), scale=(1, 0.6, 0.45),
             rotation=(random.random(), random.random(), random.random() * 3))
    for _ in range(9):
        ball((x + random.uniform(-.11, .11), y + random.uniform(-.11, .11), z + random.uniform(0.36, 0.48)), 0.032, flower)


def pan(x, y, z, r, facing_wall=True):
    rot = (math.pi / 2, 0, 0) if facing_wall else (0, 0, 0)
    paint(cylinder((x, y, z), r, 0.05, '#808080', rotation=rot), IRON())
    inner = (x, y - 0.03, z) if facing_wall else (x, y, z + 0.03)
    cylinder(inner, r * 0.76, 0.012, '#4B555A', roughness=0.3, metallic=0.7, rotation=rot)
    if facing_wall:
        slab((x, y, z + r + 0.11), (0.05, 0.03, 0.24), IRON(), 0.012)


def sconce(x, y, z):
    cylinder((x + 0.04, y, z), 0.09, 0.04, '#B78A4A', metallic=0.8, roughness=0.3, rotation=(0, math.pi / 2, 0))
    slab((x + 0.11, y, z + 0.02), (0.16, 0.04, 0.04), IRON(), 0.01)
    glass = material('#FFE59A', 0.2)
    shader = glass.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = linear('#FFC45C')
    shader.inputs['Emission Strength'].default_value = 5
    ball((x + 0.19, y, z + 0.14), 0.11, '#FFE59A', roughness=0.2)
    light = bpy.data.lights.new('glow', 'POINT')
    light.energy, light.color, light.shadow_soft_size = 14, (1, 0.62, 0.25), 0.15
    lamp = bpy.data.objects.new('glow', light)
    bpy.context.collection.objects.link(lamp)
    lamp.location = (x + 0.38, y, z + 0.14)


def room():
    slab((3, 3, -0.16), (6.04, 6.04, 0.2), surface('grout', '#8F9686', '#A5AB9B', 5, 0.8), 0.01)
    for i in range(6):
        for j in range(6):
            tile = ('#D3D9C9', '#E9ECDF') if (i + j) % 2 else ('#C6D0BE', '#E0E6D5')
            slab((i + 0.5, j + 0.5, -0.05), (0.975, 0.975, 0.1), surface(f'tile{(i + j) % 2}', *tile, 2.2, 0.16), 0.012)
    # Left wall: plaster with a timber rail. Right wall: plaster, then brick.
    slab((-0.13, 3.0, 1.4), (0.26, 6.0, 3.1), PLASTER(), 0.015)
    slab((2.0, 6.13, 1.4), (4.0, 0.26, 3.1), PLASTER(), 0.015)
    slab((5.0, 6.16, 1.4), (2.0, 0.22, 3.1), surface('brick-mortar', '#8C7A64', '#A8957C', 9, 0.95), 0.01)
    bricks = [surface(f'brick{i}', *c, 11, 0.85, bump=0.6) for i, c in enumerate(
        (('#7C4C34', '#A86E4B'), ('#946142', '#BE8A62'), ('#6E4A38', '#94684D')))]
    for row in range(22):
        x = 4.0 - (row % 2) * 0.17
        while x < 6.0:
            a, b = max(x, 4.0), min(x + 0.34, 6.0)
            if b - a > 0.05:
                slab(((a + b) / 2, 6.02, -0.08 + row * 0.14), (b - a - 0.022, 0.08, 0.118), random.choice(bricks), 0.014)
            x += 0.34
    beam = surface('beam', '#4E2F1C', '#7A4B2C', 3, 0.55, (6, 6, 0.8), 0.3)
    slab((4.0, 5.99, 1.45), (0.14, 0.1, 3.0), beam)
    slab((0.02, 3.0, 0.07), (0.05, 6.0, 0.16), beam, 0.012)


def larder():
    """The tall cold cupboard on the left wall."""
    slab((0.22, 0.95, 1.1), (0.44, 1.35, 2.2), GREEN_DARK(), 0.03)
    for y in (0.62, 1.28):
        door('x', (0.45, y), 1.45, 0.62, 1.3, brace=False)
        door('x', (0.45, y), 0.43, 0.62, 0.7)
    for y in (0.9, 1.0):
        cylinder((0.54, y, 1.3), 0.018, 0.5, '#C3CCD0', metallic=0.9, roughness=0.2)
    slab((0.25, 0.95, 2.24), (0.55, 1.46, 0.11), GREEN(), 0.035)
    jar(0.25, 0.55, 2.3, '#C9702F', 0.12, 0.28)
    plant(0.25, 1.3, 2.3, '#E2533B')


def hearth():
    """A stone niche with the cooker inside and pots on it."""
    stones((0.0, 2.05, 0.0), (0.62, 2.45, 1.95))
    stones((0.0, 3.85, 0.0), (0.62, 4.25, 1.95))
    stones((0.0, 2.05, 1.95), (0.7, 4.25, 2.35))
    slab((0.34, 3.15, 2.4), (0.76, 2.3, 0.1), surface('mantel', '#4E2F1C', '#7A4B2C', 3, 0.45, (6, 0.8, 6), 0.3), 0.025)
    slab((0.06, 3.15, 1.3), (0.1, 1.4, 1.3), surface('soot', '#3A312A', '#5C4F43', 4, 0.9, bump=0.4), 0.01)
    slab((0.34, 3.15, 0.42), (0.62, 1.38, 0.84), STEEL(), 0.03)
    for y in (2.82, 3.48):
        slab((0.66, y, 0.36), (0.03, 0.56, 0.42), IRON(), 0.012)
        slab((0.69, y, 0.6), (0.03, 0.46, 0.04), STEEL(), 0.012)
    for y in (2.65, 2.95, 3.35, 3.65):
        cylinder((0.68, y, 0.74), 0.05, 0.06, '#C79A45', metallic=0.8, roughness=0.3, rotation=(0, math.pi / 2, 0))
    slab((0.36, 3.15, 0.87), (0.66, 1.42, 0.06), IRON(), 0.015)
    paint(cylinder((0.36, 2.82, 1.06), 0.24, 0.32, '#808080', bevel=0.09), IRON())
    ring((0.36, 2.82, 1.22), 0.2, 0.025, '#454E52')
    cylinder((0.36, 3.5, 1.02), 0.19, 0.22, '#B4623A', bevel=0.05, metallic=0.85, roughness=0.25)
    ball((0.36, 3.5, 1.17), 0.03, '#23282B')
    for y in (2.45, 2.75, 3.6, 3.9):
        jar(0.45, y, 2.45, random.choice(('#D9A441', '#A8432F', '#6E8F4A', '#E6D4B9')))
    cylinder((0.3, 3.18, 2.75), 0.27, 0.05, '#6B4026', rotation=(0, math.pi / 2, 0))
    cylinder((0.33, 3.18, 2.75), 0.22, 0.02, '#FFF8EB', rotation=(0, math.pi / 2, 0))
    slab((0.35, 3.18, 2.81), (0.012, 0.022, 0.14), IRON(), 0.004)
    slab((0.35, 3.23, 2.75), (0.012, 0.11, 0.022), IRON(), 0.004)


def run_of_counters():
    """Cupboards along the right wall with a sink, a shelf of jars and hanging pans."""
    slab((2.15, 5.66, 0.09), (3.45, 0.5, 0.18), GREEN_DARK(), 0.01)
    slab((2.15, 5.61, 0.5), (3.5, 0.66, 0.66), GREEN(), 0.02)
    for x in (0.84, 1.5):
        door('y', (x, 5.27), 0.5, 0.6, 0.56)
    for x in (2.2, 2.9):
        for z in (0.67, 0.38):
            door('y', (x, 5.27), z, 0.64, 0.25, brace=False)
    door('y', (3.57, 5.27), 0.5, 0.6, 0.56)
    stones((3.9, 5.28, 0.0), (4.3, 5.95, 0.83), 0.19)
    top(0.3, 4.36, 5.18, 5.98, 0.9)
    # The sink: white ceramic set into the top, with a brass tap and a towel over the front.
    for x, y, w, d in ((1.5, 5.3, 0.86, 0.1), (1.5, 5.85, 0.86, 0.1), (1.12, 5.57, 0.1, 0.48), (1.88, 5.57, 0.1, 0.48)):
        box((x, y, 0.95), (w, d, 0.2), '#F4F1E8', bevel=0.04, roughness=0.12)
    box((1.5, 5.57, 0.925), (0.68, 0.46, 0.012), '#AABDBD', roughness=0.1)
    box((1.5, 5.24, 0.83), (0.86, 0.06, 0.34), '#F4F1E8', bevel=0.025, roughness=0.12)
    cylinder((1.5, 5.9, 1.2), 0.035, 0.34, '#C79A45', metallic=0.9, roughness=0.22)
    cylinder((1.5, 5.75, 1.37), 0.03, 0.32, '#C79A45', metallic=0.9, roughness=0.22, rotation=(math.pi / 2, 0, 0))
    for x, color in ((1.34, '#FFF8EB'), (1.45, '#B0392F'), (1.56, '#FFF8EB')):
        box((x, 5.19, 0.75), (0.1, 0.025, 0.38), color, bevel=0.01, roughness=0.9)
    # Things standing on the top.
    for i, color in enumerate(('#D9822B', '#8A3B2A', '#6E8F4A')):
        jar(2.35 + i * 0.22, 5.8, 0.92, color, 0.085, 0.24)
    box((3.25, 5.52, 0.945), (0.56, 0.38, 0.035), '#C99B66', bevel=0.012)
    for x, y in ((3.12, 5.5), (3.24, 5.57), (3.33, 5.47), (3.4, 5.58)):
        ball((x, y, 1.0), 0.068, random.choice(('#C94532', '#D9622B')), roughness=0.3)
    plant(4.05, 5.68, 0.92, '#E9D0E8')
    bottle(0.55, 5.75, 0.92, '#35502C')
    bottle(0.76, 5.82, 0.92, '#5A2A20')
    # Shelf unit with an arched cornice.
    for x in (0.4, 1.6, 2.8):
        slab((x, 5.82, 2.0), (0.09, 0.3, 1.12), GREEN(), 0.015)
    slab((1.6, 5.95, 2.0), (2.4, 0.05, 1.12), GREEN_DARK(), 0.008)
    for z in (1.5, 2.02, 2.55):
        slab((1.6, 5.8, z), (2.5, 0.36, 0.06), GREEN(), 0.015)
    slab((1.6, 5.78, 2.66), (2.62, 0.42, 0.09), GREEN(), 0.035)
    for i in range(6):
        cylinder((0.59 + i * 0.175, 5.83, 1.75), 0.2, 0.025, '#F4F1E8', roughness=0.15, rotation=(math.pi / 2, 0, 0.45))
    for i in range(5):
        jar(1.78 + i * 0.21, 5.78, 1.53, ('#C94532', '#D9A441', '#6E8F4A', '#3E8E98', '#E6D4B9')[i])
        jar(0.56 + i * 0.22, 5.78, 2.05, ('#E6D4B9', '#8A5A34', '#B4502F', '#D9A441', '#5E8C38')[i])
    for i in range(4):
        bottle(1.82 + i * 0.25, 5.8, 2.05, ('#35502C', '#5A2A20', '#37636A', '#6B4A22')[i])
    slab((3.4, 5.96, 1.85), (0.95, 0.05, 0.08), IRON(), 0.012)
    pan(3.12, 5.9, 1.45, 0.17)
    pan(3.55, 5.9, 1.4, 0.22)


def window():
    slab((5.05, 5.98, 1.75), (1.15, 0.06, 1.75), surface('frame', '#4E2F1C', '#7A4B2C', 3, 0.4, (6, 6, 0.8)), 0.02)
    box((5.05, 5.94, 1.75), (0.95, 0.02, 1.55), '#2C525C', bevel=0.004, roughness=0.06)
    for x in (4.73, 5.05, 5.37):
        slab((x, 5.92, 1.75), (0.035, 0.03, 1.55), surface('frame', '', '', 1, 1), 0.006)
    slab((5.05, 5.92, 1.95), (0.95, 0.03, 0.035), surface('frame', '', '', 1, 1), 0.006)
    for side in (-1, 1):
        for i in range(3):
            cylinder((5.05 + side * (0.54 + i * 0.075), 5.85, 1.72), 0.055, 1.8, '#E0A03C', bevel=0.02, roughness=0.8)
        ring((5.05 + side * 0.615, 5.85, 1.45), 0.12, 0.025, '#8A2F22', roughness=0.7, metallic=0)
    cylinder((5.05, 5.84, 2.66), 0.035, 1.55, '#C79A45', metallic=0.9, roughness=0.25, rotation=(0, math.pi / 2, 0))


def island():
    for x0 in (1.75, 3.85):
        stones((x0, 2.4, 0.0), (x0 + 0.45, 3.45, 0.83), 0.19)
    slab((3.03, 2.94, 0.55), (1.6, 0.86, 0.56), GREEN(), 0.02)
    for x in (2.6, 3.45):
        door('y', (x, 2.5), 0.55, 0.76, 0.48)
    slab((3.03, 2.94, 0.14), (1.64, 0.9, 0.06), GREEN(), 0.015)
    for x in (2.5, 2.78, 3.4):
        jar(x, 2.7, 0.17, '#E6D4B9', 0.09, 0.02)
        bottle(x + 0.12, 2.95, 0.17, '#35502C')
    top(1.66, 4.4, 2.3, 3.55, 0.9)
    slab((2.55, 2.92, 0.94), (0.82, 0.68, 0.04), STEEL(), 0.012)
    for x, y in ((2.36, 2.76), (2.76, 3.08)):
        ring((x, y, 0.975), 0.13, 0.022, '#23282B')
    paint(cylinder((2.36, 2.76, 1.03), 0.2, 0.07, '#808080', bevel=0.03), IRON())
    cylinder((2.36, 2.76, 1.07), 0.16, 0.012, '#D9A441', roughness=0.3)
    for x, y in ((2.32, 2.73), (2.42, 2.8)):
        ball((x, y, 1.08), 0.045, '#FFF8EB', scale=(1, 1, 0.3))
        ball((x, y, 1.095), 0.02, '#FFBF38')
    slab((2.06, 2.55, 1.045), (0.36, 0.04, 0.03), IRON(), 0.012, turn=math.radians(35))
    bowl(3.3, 2.6, 0.92, '#D9822B')
    bowl(3.7, 2.95, 0.92, '#B93B2A')
    plant(4.08, 3.22, 0.92, '#D96BA0')
    slab((3.15, 3.2, 0.935), (0.5, 0.3, 0.02), surface('cloth', '#3F6B4F', '#5F8F6A', 30, 0.95), 0.006, turn=0.2)


def serving_table():
    for x in (3.95, 5.4):
        for y in (0.75, 1.55):
            turned_leg(x, y, 0.76)
    slab((4.68, 1.15, 0.26), (1.55, 0.86, 0.06), GREEN(), 0.015)
    for x in (4.3, 4.68, 5.05):
        cylinder((x, 1.1, 0.34), 0.14, 0.1, '#C9A26A', bevel=0.04)
        for _ in range(7):
            ball((x + random.uniform(-.08, .08), 1.1 + random.uniform(-.08, .08), 0.42), 0.055,
                 random.choice(('#D9A441', '#C94532', '#7FA746')), roughness=0.35)
    top(3.82, 5.55, 0.62, 1.68, 0.82)
    bowl(4.2, 0.95, 0.84, '#D9A441')
    bowl(4.62, 1.32, 0.84, '#B93B2A')
    for x, y in ((5.1, 0.95), (5.3, 1.3)):
        cylinder((x, y, 0.9), 0.055, 0.12, '#F4F1E8', bevel=0.02, roughness=0.12)
        ring((x + 0.065, y - 0.02, 0.9), 0.032, 0.011, '#F4F1E8', roughness=0.15, metallic=0)
    cylinder((5.15, 1.52, 0.86), 0.075, 0.03, '#C79A45', metallic=0.9, roughness=0.25)
    cylinder((5.15, 1.52, 0.98), 0.028, 0.22, '#FFF8EB', roughness=0.5)


def shoot(percent):
    scene = bpy.context.scene
    camera = bpy.data.cameras.new('iso')
    camera.type, camera.sensor_fit, camera.ortho_scale = 'ORTHO', 'HORIZONTAL', 9.1
    eye = bpy.data.objects.new('iso', camera)
    scene.collection.objects.link(eye)
    eye.rotation_euler = (math.radians(60), 0, math.radians(45))
    back = Vector((math.cos(math.radians(30)) / math.sqrt(2), -math.cos(math.radians(30)) / math.sqrt(2), 0.5))
    eye.location = Vector((3, 3, 1.45)) + back * 20
    scene.camera = eye
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.color, sun.angle = 2.7, (1, 0.91, 0.76), math.radians(14)
    lamp = bpy.data.objects.new('sun', sun)
    scene.collection.objects.link(lamp)
    lamp.rotation_euler = (math.radians(42), math.radians(12), math.radians(12))
    world = bpy.data.worlds.new('fill')
    scene.world = world
    world.use_nodes = True
    fill = world.node_tree.nodes['Background']
    fill.inputs['Color'].default_value = (0.62, 0.72, 0.85, 1)
    fill.inputs['Strength'].default_value = 0.6
    scene.view_settings.view_transform = 'Standard'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1560
    scene.render.resolution_percentage = percent
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.filepath = os.path.join(OUT, 'corner.png')
    bpy.ops.render.render(write_still=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
room()
larder()
hearth()
run_of_counters()
window()
island()
serving_table()
sconce(0.0, 1.85, 2.05)
sconce(0.0, 4.6, 2.05)
before = set(bpy.data.objects)
lev()
figure = bpy.data.objects['lev']
figure.location, figure.scale = (2.45, 1.55, 0), (1.25,) * 3
figure.rotation_euler.z = math.radians(30)
shoot(int(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else 100)
