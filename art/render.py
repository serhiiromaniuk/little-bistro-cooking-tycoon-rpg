"""Shared shapes and the game camera for the Blender scripts.

Grid +x is Blender +X and grid +y is Blender -Y, so one grid cell is one Blender unit (64x32 px diamond)."""
import math
import os

import bpy
from mathutils import Matrix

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


def shape(name, build, stretch=None):
    """A new object with a copy of a primitive's mesh. Blender's own operators redraw the scene on each call."""
    mesh = bpy.data.meshes.get(name)
    if not mesh:
        build()
        first = bpy.context.object
        mesh = first.data
        mesh.name, mesh.use_fake_user = name, True
        bpy.data.objects.remove(first)
    mesh = mesh.copy()
    if stretch:
        mesh.transform(Matrix.Diagonal((*stretch, 1)))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    return obj


def finish(obj, color, roughness, metallic, bevel):
    obj.data.materials.append(material(color, roughness, metallic))
    if bevel:
        modifier = obj.modifiers.new('bevel', 'BEVEL')
        modifier.width, modifier.segments = bevel, 3
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.set_sharp_from_angle(angle=math.radians(40))
    return obj


def box(at, size, color, bevel=0.025, roughness=0.6, metallic=0.0, turn=0.0):
    obj = shape('box', lambda: bpy.ops.mesh.primitive_cube_add(size=1), size)
    obj.location, obj.rotation_euler = at, (0, 0, turn)
    return finish(obj, color, roughness, metallic, bevel)


def cylinder(at, radius, height, color, bevel=0.015, roughness=0.6, metallic=0.0, rotation=(0, 0, 0)):
    obj = shape('cylinder', lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1, depth=1), (radius, radius, height))
    obj.location, obj.rotation_euler = at, rotation
    return finish(obj, color, roughness, metallic, bevel)


def ball(at, radius, color, scale=(1, 1, 1), roughness=0.7, rotation=(0, 0, 0)):
    obj = shape('ball', lambda: bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1), (radius,) * 3)
    obj.location, obj.rotation_euler, obj.scale = at, rotation, scale
    return finish(obj, color, roughness, 0, 0)


def ring(at, radius, thickness, color, roughness=0.4, metallic=0.6):
    obj = shape(f'ring {radius} {thickness}', lambda: bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness))
    obj.location = at
    return finish(obj, color, roughness, metallic, 0)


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
