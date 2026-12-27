"""Style target: one kitchen corner in full detail. `blender -b -P art/corner.py [-- percent]` writes art/out/corner.png."""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

from render import OUT, ball, box, cylinder, linear, material, ring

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


TEXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'textures')


def photo(name, source, tint='#FFFFFF', gain=1.0, scale=1.0, rough=1.0, bump=0.25, grey=False):
    """A CC0 photo texture (art/textures.py) projected on the faces in world space, tinted to the palette."""
    found = bpy.data.materials.get(name)
    if found:
        return found
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    nodes, link = made.node_tree.nodes, made.node_tree.links.new
    shader = nodes['Principled BSDF']
    place, mapping = nodes.new('ShaderNodeNewGeometry'), nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (scale,) * 3
    link(place.outputs['Position'], mapping.inputs['Vector'])

    def image(kind):
        node = nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(os.path.join(TEXTURES, f'{source}-{kind}.jpg'), check_existing=True)
        node.projection, node.projection_blend = 'BOX', 0.15
        link(mapping.outputs['Vector'], node.inputs['Vector'])
        return node

    color, gloss = image('color'), image('rough')
    gloss.image.colorspace_settings.name = 'Non-Color'
    mix = nodes.new('ShaderNodeMix')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    tone = color.outputs['Color']
    if grey:  # keep the grain only, so the tint alone decides a painted colour
        flat = nodes.new('ShaderNodeRGBToBW')
        link(tone, flat.inputs['Color'])
        tone = flat.outputs['Val']
    link(tone, mix.inputs[6])
    mix.inputs[7].default_value = tuple(v * gain for v in linear(tint)[:3]) + (1,)
    link(mix.outputs[2], shader.inputs['Base Color'])
    times = nodes.new('ShaderNodeMath')
    times.operation = 'MULTIPLY'
    times.inputs[1].default_value = rough
    link(gloss.outputs['Color'], times.inputs[0])
    link(times.outputs[0], shader.inputs['Roughness'])
    relief = nodes.new('ShaderNodeBump')
    relief.inputs['Strength'].default_value, relief.inputs['Distance'].default_value = bump, 0.02
    link(color.outputs['Color'], relief.inputs['Height'])
    link(relief.outputs['Normal'], shader.inputs['Normal'])
    return made


def paint(obj, made):
    obj.data.materials[0] = made
    return obj


RED = lambda: photo('red', 'dark_wood', '#FFD0BC', 2.35, 0.75, 0.55, 0.14)
GREEN = lambda: photo('green', 'kitchen_wood', '#A6B875', 3.0, 0.9, 0.8, 0.35, True)
GREEN_DARK = lambda: photo('green-dark', 'kitchen_wood', '#8C9F60', 2.1, 0.9, 0.85, 0.35, True)
BEAM = lambda: photo('beam', 'wood_table_001', '#FFE0C0', 2.2, 0.7, 0.7)
PLASTER = lambda: photo('plaster', 'painted_plaster_wall', '#FFF0A6', 1.6, 0.35, 1.0, 0.12, True)
STEEL = lambda: surface('steel', '#6E7880', '#AEB8BD', 2, 0.25, (1, 1, 9), metallic=0.85)
IRON = lambda: surface('iron', '#23282B', '#454E52', 9, 0.4, bump=0.2, metallic=0.6)
STONES = [lambda c=c, i=i: surface(f'stone{i}', c[0], c[1], 14, 0.75, bump=0.55) for i, c in enumerate(
    (('#6E5B48', '#B29C80'), ('#8A745C', '#CDB797'), ('#5C4E41', '#96816A'), ('#94795C', '#D5C09E')))]


def slab(at, size, made, bevel=0.02, turn=0.0):
    return paint(box(at, size, '#808080', bevel=bevel, turn=turn), made)


def roughen(obj):
    cuts = obj.modifiers.new('cuts', 'SUBSURF')
    cuts.subdivision_type, cuts.levels, cuts.render_levels = 'SIMPLE', 3, 3
    grain = bpy.data.textures.get('rock') or bpy.data.textures.new('rock', 'CLOUDS')
    grain.noise_scale = 0.11
    dent = obj.modifiers.new('dent', 'DISPLACE')
    dent.texture, dent.strength, dent.texture_coords = grain, 0.022, 'GLOBAL'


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
                roughen(slab(at, dims, random.choice(STONES)(), 0.023))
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
            slab(((x0 + x1) / 2, y0 + 0.04 + w * (i + 0.5), z + 0.008), (x1 - x0 - 0.08, w - 0.003, 0.02), RED(), 0.003)
        else:
            w = (x1 - x0 - 0.08) / planks
            slab((x0 + 0.04 + w * (i + 0.5), (y0 + y1) / 2, z + 0.008), (w - 0.003, y1 - y0 - 0.08, 0.02), RED(), 0.003)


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
    ring((x, y, z + h - 0.035), r * 0.94, 0.008, '#E9D8B3', roughness=0.8, metallic=0)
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


def lamp_glass():
    glass = material('#FFE59A', 0.2)
    shader = glass.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = linear('#FFC45C')
    shader.inputs['Emission Strength'].default_value = 5
    return glass


def sconce(x, y, z):
    cylinder((x + 0.04, y, z), 0.09, 0.04, '#B78A4A', metallic=0.8, roughness=0.3, rotation=(0, math.pi / 2, 0))
    slab((x + 0.11, y, z + 0.02), (0.16, 0.04, 0.04), IRON(), 0.01)
    paint(ball((x + 0.19, y, z + 0.14), 0.11, '#FFE59A', roughness=0.2), lamp_glass())
    light = bpy.data.lights.new('glow', 'POINT')
    light.energy, light.color, light.shadow_soft_size = 18, (1, 0.55, 0.2), 0.1
    lamp = bpy.data.objects.new('glow', light)
    bpy.context.collection.objects.link(lamp)
    lamp.location = (x + 0.38, y, z + 0.14)


def room():
    slab((3, 3, -0.13), (6.04, 6.04, 0.26), photo('floor', 'marble_01', '#F2F6E8', 2.55, 0.3, 0.22, 0.10, True), 0.015)
    # Left wall: plaster with a timber rail. Right wall: plaster, then brick.
    slab((-0.13, 3.0, 1.4), (0.26, 6.0, 3.1), PLASTER(), 0.015)
    slab((2.0, 6.13, 1.4), (4.0, 0.26, 3.1), PLASTER(), 0.015)
    slab((5.0, 6.12, 1.4), (2.0, 0.3, 3.1), photo('brick', 'red_brick_03', '#FFE6D0', 1.5, 0.55, 1.0, 0.8), 0.012)
    slab((4.0, 5.99, 1.45), (0.14, 0.1, 3.0), BEAM())
    slab((0.02, 3.0, 0.07), (0.05, 6.0, 0.16), BEAM(), 0.012)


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
    slab((0.34, 3.15, 2.4), (0.76, 2.3, 0.1), BEAM(), 0.025)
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
    for x in (0.63, 1.0, 1.37):
        cylinder((x, 5.86, 1.73), 0.19, 0.025, '#F4F1E8', roughness=0.12, rotation=(math.pi / 2, 0, 0))
        ring((x, 5.84, 1.73), 0.14, 0.012, '#4C6F8C', roughness=0.15, metallic=0)
    for i in range(5):
        jar(1.78 + i * 0.21, 5.78, 1.53, ('#C94532', '#D9A441', '#6E8F4A', '#3E8E98', '#E6D4B9')[i])
        jar(0.56 + i * 0.22, 5.78, 2.05, ('#E6D4B9', '#8A5A34', '#B4502F', '#D9A441', '#5E8C38')[i])
    for i in range(4):
        bottle(1.82 + i * 0.25, 5.8, 2.05, ('#35502C', '#5A2A20', '#37636A', '#6B4A22')[i])
    slab((3.4, 5.96, 1.85), (0.95, 0.05, 0.08), IRON(), 0.012)
    pan(3.12, 5.9, 1.45, 0.17)
    pan(3.55, 5.9, 1.4, 0.22)


def window():
    slab((5.05, 5.98, 1.75), (1.15, 0.06, 1.75), BEAM(), 0.02)
    box((5.05, 5.94, 1.75), (0.95, 0.02, 1.55), '#2C525C', bevel=0.004, roughness=0.06)
    for x in (4.73, 5.05, 5.37):
        slab((x, 5.92, 1.75), (0.035, 0.03, 1.55), BEAM(), 0.006)
    slab((5.05, 5.92, 1.95), (0.95, 0.03, 0.035), BEAM(), 0.006)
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


def flame(x, y, z, energy):
    made = material('#FFB347', 0.5)
    shader = made.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = linear('#FF9A2E')
    shader.inputs['Emission Strength'].default_value = 9
    ball((x, y, z), 0.022, '#FFB347', scale=(1, 1, 2), roughness=0.5)
    glow(x, y, z + 0.06, energy)


def glow(x, y, z, energy, color=(1, 0.5, 0.18)):
    light = bpy.data.lights.new('glow', 'POINT')
    light.energy, light.color, light.shadow_soft_size = energy, color, 0.08
    lamp = bpy.data.objects.new('glow', light)
    bpy.context.collection.objects.link(lamp)
    lamp.location = (x, y, z)


def cozy():
    # A woven runner before the cooker.
    weave = surface('rug', '#7E2A20', '#B04A34', 40, 0.95, bump=0.6)
    slab((1.25, 3.15, 0.012), (0.95, 1.9, 0.02), weave, 0.006)
    for x in (0.86, 0.98, 1.52, 1.64):
        slab((x, 3.15, 0.025), (0.055, 1.9, 0.01), surface('rug-line', '#C79A55', '#E8C27E', 40, 0.95), 0.003)
    for i in range(16):
        for y in (2.16, 4.14):
            box((0.82 + i * 0.058, y, 0.012), (0.02, 0.12, 0.012), '#E6D4B9', bevel=0.004, roughness=0.95)
    # Fire under the pots, and candles.
    glow(0.45, 3.15, 1.65, 9)
    flame(5.15, 1.52, 1.12, 3)
    for x, y in ((3.0, 5.75), (4.15, 2.55)):
        cylinder((x, y, 1.02), 0.04, 0.18, '#F2E3C0', roughness=0.4)
        flame(x, y, 1.155, 3)
    # Bread on a board, and garlic with herbs hanging by the hearth.
    box((4.75, 1.25, 0.865), (0.4, 0.26, 0.03), '#B98552', bevel=0.012)
    for x, y in ((4.68, 1.21), (4.84, 1.3)):
        ball((x, y, 0.93), 0.085, '#B8742F', scale=(1.35, 0.9, 0.7), roughness=0.55)
    for y in (4.45, 4.62, 4.78):
        slab((0.06, y, 2.0), (0.02, 0.012, 0.5), BEAM(), 0.002)
        for i in range(14):
            ball((0.09, y + random.uniform(-.05, .05), 1.8 - random.uniform(0, 0.3)), 0.035,
                 '#EDE3CC' if y == 4.62 else random.choice(('#4F6B2E', '#6F8A3C')), scale=(1, 0.8, 1.2))
    # A wicker basket of vegetables and a sack on the floor.
    cylinder((0.55, 5.0, 0.18), 0.26, 0.36, '#9C6B34', bevel=0.09, roughness=0.8)
    for z in (0.08, 0.18, 0.28):
        ring((0.55, 5.0, z), 0.26, 0.022, '#B98A4A', roughness=0.8, metallic=0)
    for _ in range(16):
        ball((0.55 + random.uniform(-.15, .15), 5.0 + random.uniform(-.15, .15), 0.38 + random.uniform(0, 0.07)), 0.07,
             random.choice(('#C94532', '#D9822B', '#7FA746', '#D9A441')), roughness=0.4)
    paint(ball((0.5, 4.55, 0.24), 0.24, '#C6AA78', scale=(1, 1, 1.15)), surface('sack', '#A88B5E', '#D2B787', 30, 1.0, bump=0.8))


def matte():
    """The reference has no gloss: every surface gets a flat roughness, metals a little less."""
    for made in bpy.data.materials:
        shader = made.node_tree.nodes.get('Principled BSDF')
        if not shader:
            continue
        rough = shader.inputs['Roughness']
        for wire in list(rough.links):
            made.node_tree.links.remove(wire)
        metal = shader.inputs['Metallic'].default_value > 0.3
        rough.default_value = 0.38 if made.name == 'steel' else (0.48 if metal else 0.84)
        shader.inputs['Specular IOR Level'].default_value = 0.5 if metal else 0.23


def pastel():
    """Less saturation, and every colour pulled a little to a warm light grey, so darks and lights sit closer."""
    for made in bpy.data.materials:
        shader = made.node_tree.nodes.get('Principled BSDF')
        if not shader:
            continue
        nodes, link = made.node_tree.nodes, made.node_tree.links.new
        base = shader.inputs['Base Color']
        soft, haze = nodes.new('ShaderNodeHueSaturation'), nodes.new('ShaderNodeMix')
        soft.inputs['Saturation'].default_value = 0.93
        if base.links:
            link(base.links[0].from_socket, soft.inputs['Color'])
        else:
            soft.inputs['Color'].default_value = tuple(base.default_value)
        haze.data_type = 'RGBA'
        haze.inputs['Factor'].default_value = 0.05
        link(soft.outputs['Color'], haze.inputs[6])
        haze.inputs[7].default_value = linear('#D8CDB8')
        ao, contact = nodes.new('ShaderNodeAmbientOcclusion'), nodes.new('ShaderNodeMix')
        ao.inputs['Distance'].default_value = 0.18
        contact.data_type, contact.blend_type = 'RGBA', 'MULTIPLY'
        contact.inputs['Factor'].default_value = 0.3
        link(haze.outputs[2], contact.inputs[6])
        link(ao.outputs['Color'], contact.inputs[7])
        link(contact.outputs[2], base)


def shoot(percent, name='corner.png', span=9.1, size=(1920, 1560), aim=(3, 3, 1.45), shift=(0, 0), samples=48, exposure=0.55, view='AgX'):
    scene = bpy.context.scene
    camera = bpy.data.cameras.new('iso')
    camera.type, camera.sensor_fit, camera.ortho_scale = 'ORTHO', 'HORIZONTAL', span
    eye = bpy.data.objects.new('iso', camera)
    scene.collection.objects.link(eye)
    eye.rotation_euler = (math.radians(60), 0, math.radians(45))
    back = Vector((math.cos(math.radians(30)) / math.sqrt(2), -math.cos(math.radians(30)) / math.sqrt(2), 0.5))
    eye.location = Vector(aim) + back * 40
    camera.shift_x, camera.shift_y = shift
    camera.clip_end = 200
    scene.camera = eye
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.color, sun.angle = 2.6, (1, 0.95, 0.86), math.radians(24)
    lamp = bpy.data.objects.new('sun', sun)
    scene.collection.objects.link(lamp)
    lamp.rotation_euler = (math.radians(38), math.radians(7), math.radians(-10))
    world = bpy.data.worlds.new('fill')
    scene.world = world
    world.use_nodes = True
    fill = world.node_tree.nodes['Background']
    fill.inputs['Color'].default_value = (0.72, 0.77, 0.84, 1)
    fill.inputs['Strength'].default_value = 0.6
    scene.view_settings.view_transform = view
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = exposure
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    cycles = bpy.context.preferences.addons['cycles'].preferences
    try:
        cycles.compute_device_type = 'OPTIX'
        cycles.get_devices()
        for device in cycles.devices:
            device.use = device.type == 'OPTIX'
        if any(device.use for device in cycles.devices):
            scene.cycles.device = 'GPU'
    except TypeError:
        pass  # no OptiX here: render on the CPU
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = percent
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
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
    cozy()
    matte()
    pastel()
    shoot(int(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else 100)
