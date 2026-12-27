"""Renders the trial sprites at 4x their frame: `blender -b -P art/render.py`, then `python3 art/pack.py`.

Grid +x is Blender +X and grid +y is Blender -Y, so one grid cell is one Blender unit (64x32 px diamond)."""
import math
import os

import bpy

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
PX = 32 * math.sqrt(2)  # pixels per unit across the screen at 1x


def linear(hex_color):
    channel = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(channel(int(hex_color[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)


def material(color, roughness=0.6, metallic=0.0):
    name = f'{color}-{roughness}-{metallic}'
    found = bpy.data.materials.get(name)
    if found:
        return found
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    shader = made.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = linear(color)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    return made


def finish(color, roughness, metallic, bevel):
    obj = bpy.context.object
    obj.data.materials.append(material(color, roughness, metallic))
    if bevel:
        modifier = obj.modifiers.new('bevel', 'BEVEL')
        modifier.width, modifier.segments = bevel, 3
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.set_sharp_from_angle(angle=math.radians(40))
    return obj


def box(at, size, color, bevel=0.025, roughness=0.6, metallic=0.0, turn=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=(0, 0, turn))
    bpy.context.object.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(color, roughness, metallic, bevel)


def cylinder(at, radius, height, color, bevel=0.015, roughness=0.6, metallic=0.0, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=radius, depth=height, location=at, rotation=rotation)
    return finish(color, roughness, metallic, bevel)


def ball(at, radius, color, scale=(1, 1, 1), roughness=0.7, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=radius, location=at, rotation=rotation)
    bpy.context.object.scale = scale
    return finish(color, roughness, 0, 0)


def ring(at, radius, thickness, color, roughness=0.4, metallic=0.6):
    bpy.ops.mesh.primitive_torus_add(location=at, major_radius=radius, minor_radius=thickness)
    return finish(color, roughness, metallic, 0)


def table():
    cylinder((0, 0, 0.025), 0.27, 0.05, '#633624')
    cylinder((0, 0, 0.31), 0.085, 0.56, '#A65336')
    cylinder((0, 0, 0.565), 0.17, 0.05, '#633624')
    cylinder((0, 0, 0.625), 0.56, 0.07, '#A65336', bevel=0.022, roughness=0.45)
    cylinder((0, 0, 0.664), 0.49, 0.012, '#D98A57', bevel=0.004, roughness=0.4)
    # Three broad streaks of grain.
    for y, length in ((-0.2, 0.62), (0.02, 0.74), (0.23, 0.55)):
        box((0.02, y, 0.671), (length, 0.035, 0.004), '#A65336', bevel=0.002, roughness=0.45)


def stove():
    box((0, 0, 0.05), (0.84, 0.84, 0.1), '#35454B')
    box((0, 0, 0.32), (0.92, 0.92, 0.46), '#79875A', bevel=0.04)
    box((0, 0, 0.575), (0.98, 0.98, 0.07), '#F4F1E8', bevel=0.025, roughness=0.25)
    # The burner: a steel pan, the dark flame ring and a grate.
    cylinder((0, 0, 0.615), 0.3, 0.018, '#76848A', roughness=0.3, metallic=0.7)
    cylinder((0, 0, 0.628), 0.22, 0.016, '#2B3033', roughness=0.7)
    ring((0, 0, 0.645), 0.22, 0.028, '#35454B')
    cylinder((0, 0, 0.646), 0.08, 0.025, '#76848A', roughness=0.3, metallic=0.7)
    for turn in (math.pi / 4, -math.pi / 4):
        box((0, 0, 0.664), (0.56, 0.035, 0.024), '#35454B', bevel=0.008, turn=turn)
    # The oven door with its window on the left face, two broad knobs over it.
    box((0, -0.465, 0.26), (0.7, 0.03, 0.27), '#A7B580', bevel=0.012)
    box((0, -0.482, 0.245), (0.5, 0.012, 0.15), '#223D46', bevel=0.005, roughness=0.15)
    box((0, -0.5, 0.375), (0.52, 0.03, 0.028), '#DCE4E3', bevel=0.01, roughness=0.25, metallic=0.8)
    for x in (-0.22, 0.22):
        cylinder((x, -0.485, 0.48), 0.065, 0.06, '#BF8C3F', roughness=0.3, metallic=0.8, rotation=(math.pi / 2, 0, 0))
    box((0.468, 0, 0.32), (0.015, 0.62, 0.3), '#A7B580', bevel=0.006)


def lev():
    """A sturdy retired chef facing the camera, turned a little to screen left."""
    before = set(bpy.data.objects)
    skin, cream, brick, silver = '#E8B48A', '#FFF8EB', '#C2553F', '#C9CCC8'
    for side in (-1, 1):
        cylinder((side * 0.13, 0, 0.16), 0.095, 0.24, '#47545C')
        ball((side * 0.14, -0.06, 0.06), 0.11, '#3B2E28', scale=(0.95, 1.35, 0.6), roughness=0.4)
    ball((0, 0, 0.47), 0.3, cream, scale=(1.05, 0.82, 0.98))
    box((0, -0.235, 0.39), (0.36, 0.06, 0.38), brick, bevel=0.028)
    box((0, -0.262, 0.53), (0.23, 0.04, 0.15), brick, bevel=0.018)
    box((0, -0.275, 0.34), (0.2, 0.02, 0.09), '#AC4634', bevel=0.008)
    for side in (-1, 1):
        ball((side * 0.33, -0.02, 0.51), 0.1, cream, scale=(0.9, 0.9, 1.5), rotation=(0, side * -0.35, 0))
        ball((side * 0.385, -0.07, 0.37), 0.078, skin)
    ball((0, 0, 0.88), 0.215, skin, scale=(1, 0.95, 0.97))
    for side in (-1, 1):
        ball((side * 0.19, 0.0, 0.87), 0.085, silver, scale=(0.65, 1.05, 1.15))
        ball((side * 0.077, -0.198, 0.925), 0.028, '#2B2321', scale=(1, 0.7, 1.15), roughness=0.3)
        ball((side * 0.078, -0.192, 0.972), 0.045, silver, scale=(1.3, 0.5, 0.42), rotation=(0, side * 0.12, 0))
        ball((side * 0.082, -0.208, 0.822), 0.062, '#EDEDE6', scale=(1.55, 0.6, 0.62), rotation=(0, side * 0.3, 0))
    ball((0, -0.218, 0.868), 0.046, '#D99A74')
    # The toque: a band and three puffs.
    cylinder((0, 0.01, 1.09), 0.165, 0.11, cream, bevel=0.012)
    for x, y, z, r in ((-0.11, 0.01, 1.18, 0.115), (0.11, 0.01, 1.18, 0.115), (0, -0.02, 1.215, 0.135), (0, 0.08, 1.19, 0.12)):
        ball((x, y, z), r, cream)
    pivot = bpy.data.objects.new('lev', None)
    bpy.context.collection.objects.link(pivot)
    for obj in set(bpy.data.objects) - before - {pivot}:
        obj.parent = pivot
    pivot.rotation_euler.z = math.radians(25)
    pivot.scale = (0.93,) * 3


def stage(width, height, foot_y):
    """An orthographic camera that puts the world origin at (width / 2, foot_y) of the frame."""
    scene = bpy.context.scene
    camera = bpy.data.cameras.new('iso')
    camera.type, camera.sensor_fit = 'ORTHO', 'HORIZONTAL'
    camera.ortho_scale = width / PX
    camera.shift_y = (foot_y - height / 2) / width
    eye = bpy.data.objects.new('iso', camera)
    scene.collection.objects.link(eye)
    eye.rotation_euler = (math.radians(60), 0, math.radians(45))
    away = 10
    flat = away * math.cos(math.radians(30)) / math.sqrt(2)
    eye.location = (flat, -flat, away * math.sin(math.radians(30)))
    scene.camera = eye
    # One warm light from the upper left of the screen, so the top is brightest and the left face next.
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.color, sun.angle = 2.6, (1, 0.94, 0.84), math.radians(20)
    lamp = bpy.data.objects.new('sun', sun)
    scene.collection.objects.link(lamp)
    lamp.rotation_euler = (math.radians(45), 0, math.radians(-15))
    world = bpy.data.worlds.new('fill')
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes['Background']
    background.inputs['Color'].default_value = (0.75, 0.8, 0.85, 1)
    background.inputs['Strength'].default_value = 0.65
    scene.view_settings.view_transform = 'Standard'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 96
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = width * 4, height * 4
    scene.render.image_settings.color_mode = 'RGBA'


# id: model, frame width, height, and where the middle of its floor lies in the frame
SPRITES = {'table-1': (table, 96, 76, 60), 'stove': (stove, 96, 76, 60), 'lev': (lev, 48, 54, 50)}

if __name__ == '__main__':
    for name, (model, width, height, foot_y) in SPRITES.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        stage(width, height, foot_y)
        model()
        bpy.context.scene.render.filepath = os.path.join(OUT, f'{name}@4x.png')
        bpy.ops.render.render(write_still=True)
