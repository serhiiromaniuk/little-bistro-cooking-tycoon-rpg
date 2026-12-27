"""Every figure of the game from one body: `person(**spec)` builds it at the origin, facing the camera."""
import math
import random

import bpy
from mathutils import Vector

from render import ball, box, cylinder, material, ring

SKINS = {'light': '#E9B48E', 'rosy': '#E2A487', 'golden': '#DCA078', 'tan': '#C88F68', 'brown': '#9B6A4A',
         'deep': '#825139'}


def mesh(name, verts, faces, color, roughness=0.8, thickness=0.0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(material(color, roughness))
    for polygon in data.polygons:
        polygon.use_smooth = True
    if thickness:
        obj.modifiers.new('thick', 'SOLIDIFY').thickness = thickness
    return obj


def lathe(rings, color, arc=(0, math.tau), steps=36, thickness=0.0, folds=0.0, centre=(0, 0)):
    """A surface through elliptical rings (z, half width, half depth). Angle 0 is screen front (-Y)."""
    closed = arc[1] - arc[0] >= math.tau - 1e-6
    count = steps if closed else steps + 1
    verts = []
    for z, rx, ry in rings:
        for i in range(count):
            a = arc[0] + (arc[1] - arc[0]) * i / steps
            ripple = 1 + folds * math.sin(a * 9)
            verts.append((centre[0] + math.sin(a) * rx * ripple, centre[1] - math.cos(a) * ry * ripple, z))
    faces = []
    for r in range(len(rings) - 1):
        for i in range(steps):
            j = (i + 1) % count
            faces.append((r * count + i, r * count + j, (r + 1) * count + j, (r + 1) * count + i))
    return mesh('lathe', verts, faces, color, thickness=thickness)


def tube(points, radii, color, roughness=0.8):
    """A tapered limb, strand or lip along a smooth path."""
    curve = bpy.data.curves.new('tube', 'CURVE')
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = '3D', 1.0, 5, True
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points) - 1)
    for point, at, radius in zip(spline.bezier_points, points, radii):
        point.co, point.radius = at, radius
        point.handle_left_type = point.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new('tube', curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(material(color, roughness))
    for at, radius in ((points[0], radii[0]), (points[-1], radii[-1])):
        ball(at, radius, color, roughness=roughness)
    return obj


def hand(at, side, skin, flat=False):
    """Fingers hang down, or lie forward on a table."""
    at = Vector(at)
    ball(at, 0.055, skin, scale=(1, 0.85, 1.05))
    for i, dx in enumerate((-0.036, -0.012, 0.012, 0.036)):
        length = 0.047 - abs(i - 1.5) * 0.006
        base = at + Vector((dx, -0.012, -0.028))
        if flat:
            base.z = at.z - 0.01
        tube([base, base + Vector((0, -length - 0.02, -0.012) if flat else (0, -0.024, -length))], [0.015, 0.012], skin)
    thumb = at + Vector((-side * 0.043, -0.016, 0))
    tube([thumb, thumb + Vector((-side * 0.023, -0.032, -0.028))], [0.02, 0.016], skin)


def drape(path, color):
    """A skirt over a sitting lap: rings along a path of (y, z, half width, half depth, tilt). Tilt 0 lies flat."""
    steps = 36
    verts, faces = [], []
    for y, z, rx, ry, tilt in path:
        for i in range(steps):
            a = math.tau * i / steps
            ripple = 1 + 0.03 * math.sin(a * 9)
            along = math.cos(a) * ry * ripple
            verts.append((math.sin(a) * rx * ripple, y - along * math.cos(tilt), z + along * math.sin(tilt)))
    for r in range(len(path) - 1):
        for i in range(steps):
            j = (i + 1) % steps
            faces.append((r * steps + i, r * steps + j, (r + 1) * steps + j, (r + 1) * steps + i))
    return mesh('drape', verts, faces, color, thickness=0.008)


def face(z, skin, brow, smile=False):
    r = 0.158
    lathe([(z - 0.17, 0.03, 0.03), (z - 0.145, 0.085, 0.092), (z - 0.1, 0.128, 0.138), (z - 0.03, 0.152, 0.158),
           (z + 0.05, 0.158, 0.162), (z + 0.11, 0.138, 0.145), (z + 0.15, 0.09, 0.096), (z + 0.168, 0.01, 0.01)], skin)
    for side in (-1, 1):
        x = side * 0.067
        ball((x, -r + 0.015, z + 0.003), 0.037, '#FFF8EB', scale=(1.08, 0.58, 0.94))
        ball((x + 0.004, -r - 0.002, z + 0.006), 0.029, '#241A17', scale=(0.9, 0.49, 1.02))
        ball((x + 0.011, -r - 0.015, z + 0.018), 0.008, '#FFFFFF')
        tube([(x - side * 0.035, -r - 0.006, z + 0.054), (x, -r, z + 0.066),
              (x + side * 0.036, -r + 0.019, z + 0.051)], [0.011, 0.016, 0.009], brow)
        # Ear with its inner fold.
        ball((side * 0.158, 0.01, z - 0.005), 0.042, skin, scale=(0.45, 0.8, 1.15))
        ball((side * 0.17, 0.0, z - 0.008), 0.022, '#D98F76', scale=(0.35, 0.8, 1.15))
        ball((side * 0.095, -0.118, z - 0.048), 0.03, '#E39A80', scale=(1, 0.35, 0.7))
    tube([(0, -r + 0.004, z + 0.035), (0, -r - 0.022, z - 0.022), (0, -r - 0.034, z - 0.04)], [0.012, 0.018, 0.026], skin)
    for side in (-1, 1):
        ball((side * 0.02, -r - 0.022, z - 0.047), 0.015, skin)
    if smile:
        # Open and wide, so that it still shows on a phone.
        ball((0, -0.137, z - 0.088), 0.046, '#7A2B28', scale=(1.25, 0.5, 0.72))
        ball((0, -0.15, z - 0.074), 0.034, '#FFF8EB', scale=(1.25, 0.4, 0.3))
    else:
        tube([(-0.045, -0.142, z - 0.08), (0, -0.155, z - 0.094), (0.045, -0.142, z - 0.08)], [0.008, 0.012, 0.008], '#883F36')


def hair(z, color, style, rnd, covered=False):
    if style == 'bald':
        return
    # A cap over the skull, open over the face.
    lathe([(z - 0.04, 0.168, 0.173), (z + 0.06, 0.172, 0.177), (z + 0.125, 0.15, 0.158), (z + 0.168, 0.1, 0.108),
           (z + 0.19, 0.012, 0.012)], color, arc=(math.radians(62), math.radians(298)), thickness=0.012)
    if not covered:
        lathe([(z + 0.082, 0.16, 0.167), (z + 0.125, 0.15, 0.158), (z + 0.168, 0.1, 0.108), (z + 0.19, 0.012, 0.012)],
              color, thickness=0.008)
    for i in range(0 if covered else 16):
        a = math.radians(-70 + i * 9.3 + rnd.uniform(-4, 4))
        start = (math.sin(a) * 0.07, -math.cos(a) * 0.08, z + 0.185)
        end = (math.sin(a) * 0.162, -math.cos(a) * 0.168, z + 0.108 + rnd.uniform(-0.01, 0.012) - abs(math.sin(a)) * 0.035)
        middle = (math.sin(a) * 0.14, -math.cos(a) * 0.155, z + 0.155)
        tube([start, middle, end], [0.012, 0.02, 0.006], color, 0.6)
    if style in ('long', 'bob'):
        low = z - (0.27 if style == 'long' else 0.12)
        lathe([(low, 0.15, 0.13), (z - 0.04, 0.19, 0.185), (z + 0.06, 0.178, 0.183)], color,
              arc=(math.radians(78), math.radians(282)), thickness=0.03, folds=0.035)
        for side in (-1, 1):
            tube([(side * 0.15, -0.09, z + 0.09), (side * 0.175, -0.06, z - 0.03), (side * 0.155, -0.07, low + 0.03)],
                 [0.03, 0.028, 0.012], color, 0.6)
    if style == 'bun':
        ball((0, 0.03, z + 0.234), 0.093, color)
        for i in range(14):
            a = i / 14 * math.tau
            tube([(math.cos(a) * 0.075, 0.03 + math.sin(a) * 0.075, z + 0.2),
                  (math.cos(a + 1.4) * 0.055, 0.03 + math.sin(a + 1.4) * 0.055, z + 0.255),
                  (math.cos(a + 2.6) * 0.012, 0.03 + math.sin(a + 2.6) * 0.012, z + 0.265)], [0.024, 0.022, 0.012], color, 0.6)
    if style == 'braid':
        ring((0, 0, z + 0.115), 0.156, 0.04, color, metallic=0)
        for i in range(20):
            a = i / 20 * math.tau
            ball((math.sin(a) * 0.148, -math.cos(a) * 0.15, z + 0.125 + abs(math.sin(a * 10)) * 0.008), 0.036, color,
                 scale=(1.2, 1, 0.8), rotation=(0, 0, a + (0.5 if i % 2 else -0.5)))
    if style == 'ponytail':
        ring((0, 0.145, z + 0.12), 0.064, 0.022, '#EFB755', metallic=0).rotation_euler.x = math.pi / 2
        tube([(0, 0.1, z + 0.11), (0.025, 0.22, z + 0.14), (0.055, 0.28, z + 0.04),
              (0.09, 0.26, z - 0.1)], [0.053, 0.089, 0.082, 0.026], color)
    if style == 'swept':
        for i in range(5):
            y = -0.14 + 0.04 * i
            tube([(-0.13, y, z + 0.09), (-0.05, y, z + 0.19), (0.08, y + 0.04, z + 0.21),
                  (0.16, y + 0.09, z + 0.09)], [0.021, 0.05, 0.047, 0.02], color)
    if style == 'puffs':
        for side in (-1, 1):
            ball((side * 0.16, 0.06, z + 0.145), 0.105, color)
            for i in range(12):
                a = i * math.tau / 12
                ball((side * 0.16 + 0.085 * math.sin(a), 0.06, z + 0.145 + 0.085 * math.cos(a)), 0.04, color)
    if style == 'waves':
        for i in range(11):
            a = math.radians(70 + 22 * i)
            ball((0.17 * math.sin(a), -0.17 * math.cos(a), z + 0.025), 0.064, color, scale=(1, 1, 1.45))
        for side in (-1, 1):
            tube([(0, -0.09, z + 0.17), (side * 0.09, -0.14, z + 0.15), (side * 0.16, -0.1, z + 0.045)],
                 [0.027, 0.058, 0.032], color)
    if style == 'curly':
        for _ in range(90):
            a, up = rnd.uniform(0, math.tau), rnd.uniform(0.0, 0.19)
            wide = 0.17 * math.sqrt(max(0.05, 1 - (up / 0.2) ** 2))
            if math.cos(a) > 0.45 and up < 0.1:
                continue
            ball((math.sin(a) * wide, -math.cos(a) * wide, z + up), rnd.uniform(0.028, 0.044), color)


def hat(z, kind, color, band):
    if kind == 'toque':
        lathe([(z + 0.11, 0.169, 0.173), (z + 0.2, 0.155, 0.16)], color, thickness=0.01)
        ring((0, 0, z + 0.12), 0.169, 0.017, '#D0BA98', metallic=0)
        for i in range(7):
            a = i / 7 * math.tau
            ball((math.sin(a) * 0.109, -math.cos(a) * 0.109, z + 0.248), 0.099, color)
        ball((0, 0, z + 0.278), 0.116, color, scale=(1, 1, 0.83))
    elif kind == 'flat':
        lathe([(z + 0.11, 0.17, 0.176), (z + 0.155, 0.205, 0.205), (z + 0.195, 0.15, 0.15), (z + 0.208, 0.001, 0.001)], color)
        ball((0, -0.15, z + 0.125), 0.125, color, scale=(1.32, 0.85, 0.2))
    elif kind == 'cap':
        lathe([(z + 0.105, 0.18, 0.187), (z + 0.16, 0.175, 0.18), (z + 0.205, 0.11, 0.115), (z + 0.22, 0.001, 0.001)], color)
        ring((0, 0, z + 0.116), 0.18, 0.016, '#443A30', metallic=0)
        ball((0, -0.189, z + 0.112), 0.122, color, scale=(1.2, 0.95, 0.18))
        ball((0, 0, z + 0.212), 0.018, color)
    elif kind == 'tall':
        cylinder((0, 0, z + 0.13), 0.231, 0.032, color)
        cylinder((0, 0, z + 0.244), 0.144, 0.216, color)
        cylinder((0, 0, z + 0.185), 0.147, 0.058, band)


WORK = ('chop', 'stir', 'wash', 'reach', 'write', 'clear', 'talk')
SEATED = ('sit', 'eat', 'pleased')


def work_pose(clip, phase):
    """
    One cycle of work at a station, turned to the right of the screen: heroes stand beside what they use.
    The right hand, nearer the camera, has the tool. The first frame alone must tell the work, as reduced
    motion holds it.
    """
    angle = math.tau * phase
    turn, nod, look, tool = 120, 0.14, -0.42, None
    hips, height = (0.0, 0.0), -0.008
    if clip == 'chop':
        # Up slowly, down fast. The first frame is the cut.
        up = (0, 0.4, 0.85, 1, 0.8, 0.3)[round(phase * 6)]
        lean = 0.2 - 0.07 * up
        nod += 0.05 * (1 - up)
        hips = (0, 0.01 * (1 - up))
        arms = {-1: (1.02 + 0.2 * up, 0.62 + 0.55 * up, 0, 0.35), 1: (0.8, 0.72, 0, 0.55)}
        tool = 'knife', 0.12 - 0.7 * up
    elif clip == 'stir':
        lean = 0.16 + 0.025 * math.cos(angle)
        look += 0.05 * math.sin(angle)
        hips = (0.012 * math.sin(angle), 0)
        arms = {-1: (0.82 + 0.36 * math.cos(angle), 0.8, 0.2 * math.sin(angle), 0.25 - 0.6 * math.sin(angle)),
                1: (0.75, 0.8, 0, 0.4)}
        tool = 'spoon', 0.5 + 0.3 * math.cos(angle)
    elif clip == 'wash':
        rub = math.cos(angle)
        # The basin is far, so he bends to it more than to the rest.
        turn, look = 138, -0.62
        lean = 0.36 + 0.03 * rub
        nod -= 0.04
        height -= 0.012
        hips = (0.014 * math.sin(angle), 0.02)
        arms = {-1: (1.42 + 0.26 * rub, 0.4, -0.15, 0.6 + 0.25 * math.sin(angle)), 1: (1.2 - 0.2 * rub, 0.5, 0, 0.4)}
        tool = 'sponge', 0
    elif clip == 'write':
        lean = 0.15 + 0.02 * math.cos(angle)
        arms = {-1: (0.9 + 0.15 * math.sin(angle), 0.85, 0, 0.35), 1: (0.7, 0.9, 0, 0.4)}
        tool = 'pencil', 0
    elif clip == 'clear':
        lean = 0.28 + 0.04 * math.cos(angle)
        arms = {-1: (1.15 + 0.3 * math.sin(angle), 0.55, 0, 0.45), 1: (0.8, 0.8, 0, 0.4)}
        tool = 'cloth', 0
    elif clip == 'talk':
        lean = 0.04 + 0.03 * math.sin(angle)
        nod = 0.08 * math.cos(angle)
        arms = {-1: (0.55 + 0.25 * math.sin(angle), 1.0, 0.2, 0.1), 1: (0.2, 0.55, 0, 0)}
    else:
        # Out with both hands and back again.
        out = math.sin(math.pi * (phase * 6 + 1) / 7)
        turn, nod, look = 108, 0.1 * out, -0.32
        lean = 0.03 + 0.26 * out
        hips = (0, 0.02 * out)
        arms = {side: (0.1 + 1.45 * out, 1.4 - 1.3 * out, -0.1, 0.12 + 0.2 * out) for side in (-1, 1)}
    # The near foot stands half a step ahead, and the knees give as the body leans.
    legs = {-1: (0.035, 0.03 + lean * 0.12, 0), 1: (-0.035, 0.012 + lean * 0.08, 0)}
    return dict(turn=turn, height=height, lean=lean, head=look, nod=nod, hips=hips, legs=legs, arms=arms, tool=tool,
                seated=False, carrying=clip == 'reach')


def seat_pose(clip, phase):
    """
    On a chair at a table, facing it. No chair is part of it: the game draws one behind (art/decor.py), and
    game.py cuts away what the table hides. The forearms rest on the top; the far hand, clear of the face, eats.
    """
    beat = math.cos(math.tau * phase)
    lean, look, nod, tool = 0.05 + 0.015 * beat, 0.05 * beat, 0.02, None
    rest = (1.12, 0.82, 0.12, 0.42)
    arms = {-1: rest, 1: rest}
    if clip == 'eat':
        # The bite first, as reduced motion holds it, then down to the plate and up again.
        up = (1, 0.45, 0, 0.55)[round(phase * 4)]
        lean, look, nod = 0.17 - 0.07 * up, -0.05, 0.07 - 0.04 * up
        arms[-1] = (1.2 + 0.15 * up, 0.62 + 0.2 * up, 0.12, 0.2)
        tool = 'fork', up
    elif clip == 'pleased':
        # Both hands up beside a lifted, tilted head.
        lean, look, nod = -0.03, 0.16 * beat, -0.12
        arms = {side: (0.55, 1.95 + 0.12 * side * beat, 0.75, -0.15) for side in (-1, 1)}
    # The feet hang just off the floor, inside the frame.
    legs = {side: (0.09, 0.19, 0.05) for side in (-1, 1)}
    return dict(turn=2, height=-0.06, lean=lean, head=look, nod=nod, hips=(0, 0), legs=legs, arms=arms, tool=tool,
                seated=True, carrying=False, smile=clip == 'pleased')


def pose_at(clip, direction, phase, guest=False):
    """
    The angles of one frame, in radians: `lean` of the trunk, `head` its turn and `nod`; `arms` by side are the
    shoulder's swing forward, the elbow's bend, the shoulder's swing out and the forearm's inwards. Lengths:
    `height`, `hips` (aside, back) and `legs` by side as foot ahead, knee ahead and foot off the floor.
    One cycle of a walk is half a cell. The planted shoe moves back as the other swings through.
    A `guest` walks with the near forearm raised, as the hand may have ware for the hatch.
    """
    if clip in WORK:
        return work_pose(clip, phase)
    if clip in SEATED:
        return seat_pose(clip, phase)
    angle = math.tau * phase
    stride = clip in ('walk', 'carry')
    carrying = clip == 'carry'
    turn = 174 if direction == 'back' else 75 if stride else 34
    near = -1 if turn > 90 else 1
    height = 0.0
    if stride:
        height += 0.014 * math.sin(angle) ** 2
    elif phase:
        height += 0.009
    lean = 0.035 if stride else 0.02 * math.cos(angle)
    head = 0.06 * math.cos(angle) if stride else 0.09 * math.sin(angle + math.pi / 2)
    legs, arms = {}, {}
    for side in (-1, 1):
        step = (phase + (0.5 if side == 1 else 0)) % 1
        lift = max(0, -math.sin(math.tau * step))
        # Forward is local -Y. Give the knee room to bend on the passing step.
        travel = 0.25 - step if step < 0.5 else -0.25 * math.cos(math.tau * (step - 0.5))
        if stride:
            legs[side] = (travel * 0.5, travel * 0.34 + 0.13 * lift, 0.085 * lift)
        else:
            legs[side] = (0, 0.008, 0)
        swing = side * math.cos(angle)
        if carrying:
            arms[side] = (0.14 + 0.04 * swing, 1.42 - 0.04 * swing, 0, 0)
        elif stride and guest and side == near:
            arms[side] = (0.1 - 0.16 * swing, 1.32, 0.05, 0.1)
        elif stride:
            arms[side] = (-0.83 * swing, 0.42, 0, 0)
        else:
            arms[side] = (0.04 * math.cos(angle), 0.42, 0, 0)
    return dict(turn=turn, height=height, lean=lean, head=head, nod=0, hips=(0, 0), legs=legs, arms=arms, tool=None,
                seated=False, carrying=carrying, holds=near if stride and guest else None)


def held_tool(kind, pitch, at):
    """In the fist at this point, pointing ahead. A larger pitch points it lower."""
    def ahead(far, up=0.0):
        return at + Vector((0, -far * math.cos(pitch) - up * math.sin(pitch), up * math.cos(pitch) - far * math.sin(pitch)))

    if kind == 'knife':
        tube([ahead(-0.05), ahead(0.07)], [0.021, 0.021], '#4A2D1E', 0.5)
        blade = box(ahead(0.2, -0.015), (0.02, 0.27, 0.085), '#D5DCE0', bevel=0.008, roughness=0.25, metallic=0.5)
        blade.rotation_euler.x = pitch
    elif kind == 'spoon':
        # Upright in the fist, its bowl in the food. The pitch rocks it with the stroke.
        top, low = at + Vector((0, 0.05 + 0.05 * pitch, 0.13)), at + Vector((0, -0.08 - 0.14 * pitch, -0.12))
        tube([top, low], [0.017, 0.017], '#8A5A30', 0.5)
        ball(low, 0.045, '#A56C3B', scale=(1, 0.75, 1.2))
    elif kind == 'fork':
        # `pitch` is how far up it is: 1 turns the bite to the mouth, 0 the prongs to the plate.
        way = Vector((0.11, 0.08, 0.1)) * pitch + Vector((0.05, -0.13, -0.025)) * (1 - pitch)
        tube([at - way * 0.45, at + way], [0.018, 0.018], '#EDF2F1', 0.3)
        ball(at + way * 1.1, 0.04, '#E9B24A', scale=(1, 0.9, 0.85))
    elif kind == 'pencil':
        tube([at + Vector((0, 0.04, 0.07)), at + Vector((0, -0.07, -0.09))], [0.012, 0.006], '#754727')
    elif kind == 'cloth':
        box(at + Vector((0, -0.04, -0.035)), (0.16, 0.15, 0.035), '#D6E5D5', bevel=0.01)
    else:
        box(at + Vector((0, -0.04, -0.06)), (0.13, 0.15, 0.06), '#F0BC4F', bevel=0.02, roughness=0.9)
        box(at + Vector((0, -0.04, -0.095)), (0.13, 0.15, 0.02), '#5E8F5A', bevel=0.006, roughness=0.9)


def person(*, skin='light', hair_color='#5A3B28', style='short', hat_kind=None, hat_color='#FFF8EB',
           top='#FFF8EB', legs='#47545C', shoes='#3B2E28', skirt=None, apron=None, sleeves=None, width=1.0,
           moustache=None, glasses=False, scarf=None, collar='#FFF8EB', buttons='#C79A45', prop=None, seed=1,
           hat_band='#B2563B', phones=None, bag='#B46A3C', straps='#65402C', rolled=False, clip=False, bow=False, stature=0, pose=None):
    """One figure about 1.3 units tall with its feet at the origin. Returns the pivot that moves it."""
    rnd = random.Random(seed)
    before = set(bpy.data.objects)
    skin = SKINS[skin]
    sleeves = sleeves or top
    w = width
    if skirt and (not apron or pose and pose['seated']):
        legs = skirt  # A knee that presses the cloth out is not seen.
    seated = bool(pose and pose['seated'])
    # Stature is all in the legs, so everyone sits equally high.
    height = (0 if seated else stature) + (pose['height'] if pose else 0)
    aside, back = pose['hips'] if pose else (0, 0)
    for side in (-1, 1):
        x = side * 0.075 * w
        foot, knee, lift = pose['legs'][side] if pose else (0, 0.008, 0)
        knee_z = 0.41 + height if seated else 0.25 + (height + lift) / 2
        tube([(x + aside, back, 0.44 + height), (x * 1.08 + aside / 2, back / 2 - knee, knee_z), (x * 1.12, -foot, 0.08 + lift)],
             [0.075, 0.058, 0.048], legs)
        # Roll the toe up at heel strike. Keep the sole inside the five units below the foot.
        toe = -0.012 if pose else -0.035
        pitch = 0 if seated else 0.42 if pose and foot > 0.04 else -0.38 if foot < -0.04 else 0
        shoe = (x * 1.12, -foot + toe, 0.052 + lift)
        ball(shoe, 0.068, shoes, scale=(0.95, 1.38, 0.72), rotation=(-pitch, 0, 0), roughness=0.5)
        sole = box((shoe[0], shoe[1], 0.012 + lift + 0.07 * abs(pitch)), (0.11, 0.17, 0.024), '#2A201B', bevel=0.01)
        sole.rotation_euler.x = -pitch
    if skirt and seated:
        # Over the lap and down from the knees. It stays on the chair when the trunk leans.
        waist = 0.5 + height
        drape([(0.01, waist, 0.154 * w, 0.12 * w, 0), (-0.02, waist - 0.06, 0.185 * w, 0.15 * w, 0.2),
               (-0.12, waist - 0.1, 0.2 * w, 0.125, 0.75), (-0.2, waist - 0.17, 0.205 * w, 0.105, 0.6),
               (-0.215, waist - 0.24, 0.205 * w, 0.1, 0.1), (-0.215, 0.15, 0.225 * w, 0.115, 0)], skirt)
    before_body = set(bpy.data.objects)
    lathe([(0.4, 0.15 * w, 0.115 * w), (0.5, 0.152 * w, 0.118 * w), (0.62, 0.17 * w, 0.125 * w),
           (0.72, 0.19 * w, 0.122 * w), (0.78, 0.165 * w, 0.105 * w), (0.81, 0.07, 0.065)], top)
    ball((0, 0, 0.41), 0.14 * w, legs, scale=(1.05, 0.8, 0.6))
    if skirt and not seated:
        # Short figures keep the hem above the floor when their torso is lowered.
        hem = 0.1 + max(0, -height)
        skirt_obj = lathe([(hem, 0.235 * w, 0.2 * w), (0.3, 0.19 * w, 0.155 * w), (0.5, 0.154 * w, 0.12 * w)], skirt, folds=0.05,
                          thickness=0.008)
        if pose:
            for vertex in skirt_obj.data.vertices:
                if vertex.co.z < 0.31:
                    side = 1 if vertex.co.x >= 0 else -1
                    knee = pose['legs'][side][1]
                    vertex.co.y -= knee * max(0, (0.5 - vertex.co.z) / 0.4) * 0.65
    ring((0, 0, 0.455), (0.168 if skirt and not apron else 0.152) * w, 0.014, '#4E2F1C', roughness=0.6, metallic=0)
    bpy.context.object.scale = (1, 0.78, 1)
    for side in (-1, 1):
        shoulder = (side * 0.17 * w, 0, 0.755)
        elbow = (side * 0.248 * w, 0.005, 0.605)
        wrist = (side * 0.26 * w, -0.06, 0.47)
        if pose:
            swing, bend, out, across = pose['arms'][side]
            elbow = Vector(shoulder) + Vector((side * (0.064 * w + 0.16 * math.sin(out)), -0.16 * math.sin(swing), -0.16 * math.cos(swing)))
            reach = 0.15 * math.cos(across)
            wrist = elbow + Vector((-side * (0.018 * w + 0.15 * math.sin(across)), -reach * math.sin(swing + bend), -reach * math.cos(swing + bend)))
        tube([shoulder, elbow], [0.071, 0.057], sleeves)
        tube([elbow, wrist], [0.056, 0.045], skin if rolled else sleeves)
        cuff = elbow if rolled else wrist
        ring(cuff, 0.058 if rolled else 0.047, 0.018, collar, roughness=0.8, metallic=0)
        if pose and pose['carrying']:
            hand(wrist + Vector((0, -0.055, 0)), side, skin)
            if side == (-1 if pose['turn'] > 90 else 1):
                hold = wrist + Vector((0, -0.055, 0.04))
        else:
            palm = Vector((wrist[0], wrist[1] - 0.008, wrist[2] - 0.052))
            if pose and pose['tool'] or seated and not pose['smile']:
                # A fist closes round the tool in line with the forearm.
                palm = wrist + (wrist - elbow).normalized() * 0.045
            hand(palm, side, skin, flat=seated and not pose['smile'])
            if pose and pose.get('holds') == side:
                hold = palm + Vector((0, -0.05, 0.03))
            if pose and pose['tool'] and side == -1:
                held_tool(*pose['tool'], palm)
                hold = palm + Vector((0, 0, 0.04))
        # Collar points.
        mesh('collar', [(0, -0.084, 0.79), (side * 0.085, -0.082, 0.805), (side * 0.06, -0.12, 0.745)], [(0, 1, 2)],
             collar, thickness=0.012)
    for z in (0.71, 0.63, 0.55):
        ball((0.012, -0.127 * w, z), 0.011, buttons, roughness=0.4)
    cylinder((0, 0, 0.84), 0.075, 0.13, skin)
    if apron:
        front = (math.radians(-68), math.radians(68))
        hem = 0.27 if pose else 0.2
        # Over a skirt the hem follows it, or the folds come through.
        low = 0.248 * w, 0.215 * w
        middle = 0.18 * w, 0.146 * w
        lathe([(hem, *(low if skirt else (0.178 * w, 0.17 * w))), (0.46, *(middle if skirt else (0.17 * w, 0.138 * w))),
               (0.56, 0.17 * w, 0.14 * w)], apron,
              arc=front, thickness=0.012, folds=0.025)
        lathe([(0.55, 0.168 * w, 0.14 * w), (0.73, 0.19 * w, 0.134 * w)], apron,
              arc=(math.radians(-36), math.radians(36)), thickness=0.012)
        ring((0, 0, 0.555), 0.163 * w, 0.012, apron, roughness=0.9, metallic=0)
        bpy.context.object.scale = (1, 0.83, 1)
        for side in (-1, 1):
            tube([(side * 0.09 * w, -0.128 * w, 0.72), (side * 0.085, -0.09, 0.8), (side * 0.04, 0, 0.83)], [0.012] * 3, apron)
        pocket = ((0.225, 0.192), (0.196, 0.164)) if skirt else ((0.182, 0.164), (0.18, 0.152))
        lathe([(z, x * w, y * w) for z, (x, y) in zip((0.34, 0.43), pocket)], apron,
              arc=(math.radians(-30), math.radians(30)), thickness=0.022)
    if scarf:
        ring((0, -0.005, 0.805), 0.075, 0.028, scarf, roughness=0.9, metallic=0)
        tube([(0.035, -0.09, 0.8), (0.055, -0.14, 0.68), (0.05, -0.145, 0.56)], [0.028, 0.03, 0.022], scarf)
    if bow:
        for side in (-1, 1):
            ball((side * 0.058, -0.125, 0.755), 0.054, '#452631', scale=(1.25, 0.55, 0.8))
        ball((0, -0.144, 0.755), 0.032, '#452631')

    # Scale the whole head around its centre. Keep the chin just clear of the collar.
    before_head = set(bpy.data.objects)
    head = 0
    face(head, skin, '#59483D' if hair_color in ('#CFD0CB', '#D5D0C8', '#BDB8AE', '#B9B4AD', '#A9A7A2') else hair_color,
         smile=bool(pose and pose.get('smile')))
    hair(head, hair_color, style, rnd, covered=hat_kind is not None)
    if clip:
        ring((0, 0.03, head + 0.195), 0.093, 0.018, '#EAB550', metallic=0)
    if prop == 'headphones':
        # A wide band over the hair and big cups: the freelancer's outline, so it contrasts with each head.
        shell, pad = phones
        tube([(-0.215, 0, head), (-0.18, -0.01, head + 0.17), (0, -0.02, head + 0.252), (0.18, -0.01, head + 0.17),
              (0.215, 0, head)], [0.031] * 5, shell, 0.5)
        for side in (-1, 1):
            ball((side * 0.205, 0, head - 0.005), 0.098, shell, scale=(0.62, 1, 1.15))
            ball((side * 0.248, 0, head - 0.005), 0.07, pad, scale=(0.55, 1, 1.12))
    if moustache:
        for side in (-1, 1):
            tube([(0, -0.188, head - 0.061), (side * 0.055, -0.18, head - 0.078), (side * 0.126, -0.13, head - 0.053)],
                 [0.026, 0.027, 0.012], moustache, 0.6)
    if glasses:
        for side in (-1, 1):
            ring((side * 0.067, -0.182, head + 0.005), 0.049, 0.009, '#3C2E29', metallic=0)
            bpy.context.object.rotation_euler.x = math.pi / 2
            tube([(side * 0.116, -0.18, head + 0.012), (side * 0.17, -0.02, head + 0.012)], [0.009, 0.009], '#3C2E29')
        tube([(-0.02, -0.182, head + 0.012), (0, -0.192, head + 0.024), (0.02, -0.182, head + 0.012)], [0.009] * 3, '#3C2E29')
    if hat_kind:
        hat(head, hat_kind, hat_color, hat_band)
    skull = bpy.data.objects.new('head', None)
    bpy.context.collection.objects.link(skull)
    for obj in set(bpy.data.objects) - before_head - {skull}:
        obj.parent = skull
    skull.location.z = 1.07
    skull.scale = (1.2,) * 3
    if pose:
        skull.rotation_euler.z = pose['head']
        skull.rotation_euler.x = pose['lean'] * 0.6 + pose['nod']
    if prop == 'backpack':
        # Wider than the back and up over the shoulders, so that it shows from the front too.
        box((0, 0.19, 0.67), (0.58, 0.23, 0.43), bag, bevel=0.075)
        cylinder((0, 0.19, 0.915), 0.068, 0.5, straps, rotation=(0, math.pi / 2, 0), bevel=0.02)
        if pose:
            box((0, 0.302, 0.59), (0.38, 0.06, 0.17), bag, bevel=0.028)
            box((0, 0.336, 0.645), (0.36, 0.014, 0.022), '#E5BC81', bevel=0.006)
            box((0, 0.306, 0.78), (0.085, 0.022, 0.056), '#F0C086', bevel=0.009)
        for side in (-1, 1):
            tube([(side * 0.11, 0.1, 0.76), (side * 0.13, -0.11, 0.73), (side * 0.12, -0.12, 0.56)], [0.032] * 3, straps)
    elif prop == 'briefcase':
        box((0.32, -0.07, 0.268), (0.11, 0.34, 0.21), '#573522', bevel=0.025)
        ring((0.32, -0.07, 0.375), 0.065, 0.017, '#4E2F1C', metallic=0)
        bpy.context.object.rotation_euler.y = math.pi / 2
    elif prop == 'newspaper':
        cylinder((0.31, -0.09, 0.41), 0.055, 0.34, '#EDE6D4', rotation=(0.9, 0.48, 0))
    elif prop == 'notebook':
        box((-0.03, -0.175, 0.56), (0.22, 0.03, 0.25), '#F5EFDF', bevel=0.008)
        for i in range(3):
            box((-0.03, -0.193, 0.62 - i * 0.055), (0.15, 0.01, 0.018), '#3B2E28', bevel=0.001)
        tube([(0.08, -0.19, 0.52), (0.14, -0.2, 0.68)], [0.01, 0.007], '#D9A441', 0.4)
    elif prop == 'basket':
        cylinder((-0.35, -0.08, 0.29), 0.145, 0.15, '#8F532B', bevel=0.035)
        ring((-0.35, -0.08, 0.37), 0.124, 0.019, '#B98A4A', metallic=0)
        bpy.context.object.rotation_euler.x = math.pi / 2
        for x in (-0.4, -0.3):
            ball((x, -0.08, 0.37), 0.064, '#E9B063', scale=(0.8, 1.4, 0.9))
    elif prop == 'stick':
        tube([(0.31, -0.09, 0.44), (0.42, -0.12, 0.065)], [0.027, 0.022], '#4B3223', 0.5)
        ring((0.28, -0.09, 0.45), 0.04, 0.019, '#4B3223', metallic=0)
        bpy.context.object.rotation_euler.x = math.pi / 2
    elif prop == 'ladle' and not pose:
        tube([(0.295, -0.09, 0.42), (0.4, -0.12, 0.66)], [0.018, 0.018], '#754727', 0.5)
        ball((0.407, -0.123, 0.69), 0.058, '#996033', scale=(1, 0.6, 1.2))
    # Tilt the torso about the hips, keeping the shoes and chair on the floor.
    body = bpy.data.objects.new('torso', None)
    bpy.context.collection.objects.link(body)
    for obj in set(bpy.data.objects) - before_body - {body}:
        if obj.parent is None:
            obj.parent = body
            obj.location.z -= 0.44
    body.location = (aside, back, 0.44 + height)
    body.rotation_euler.x = pose['lean'] if pose else 0
    pivot = bpy.data.objects.new('person', None)
    pivot['chin'] = body.matrix_basis @ skull.matrix_basis @ Vector((0, -0.03, -0.17))
    pivot['crown'] = body.matrix_basis @ skull.matrix_basis @ Vector((0, 0, 0.168))
    if pose and (pose['carrying'] or pose['tool'] or pose.get('holds')):
        pivot['hand'] = body.matrix_basis @ (hold - Vector((0, 0, 0.44)))
    bpy.context.collection.objects.link(pivot)
    for obj in set(bpy.data.objects) - before - {pivot}:
        if obj.parent is None:
            obj.parent = pivot
    pivot.rotation_euler.z = math.radians(pose['turn'] if pose else 34)
    return pivot


CAST = {
    'lev': dict(style='short', hair_color='#CFD0CB', moustache='#E8E7E0', hat_kind='toque', apron='#B4503C',
                width=1.16, prop='ladle'),
    'mira': dict(style='bun', clip=True, hair_color='#6B3F28', glasses=True, top='#4F8A73', skirt='#4F8A73', apron='#E2C292',
                 legs='#8A6A55', width=0.9, seed=2),
    'student-1': dict(style='curly', hair_color='#3B2A20', top='#5F86A8', legs='#3E4A5E', prop='backpack', bag='#D8743C', straps='#F0C58A', seed=3),
    'student-2': dict(style='puffs', hair_color='#302120', skin='deep', top='#E8B34F', legs='#4F5768',
                      width=0.91, stature=-0.035, prop='backpack', bag='#3F6FA8', straps='#2C4668'),
    'student-3': dict(style='swept', hair_color='#BD7038', skin='rosy', top='#4B886B', sleeves='#E6DAC1',
                      legs='#443F4C', shoes='#A4533D', width=1.12, stature=0.075, prop='backpack', bag='#7A4A78', straps='#4E2F50'),
    'student-4': dict(style='ponytail', hair_color='#53362A', skin='golden', top='#B85766', legs='#34495D',
                      width=0.96, stature=0.035, prop='backpack', bag='#E2B04A', straps='#F6DFA5'),
    'grandma-1': dict(style='bun', hair_color='#D5D0C8', glasses=True, top='#A76C80', skirt='#7E4E63', scarf='#D78473', seed=4),
    'grandma-2': dict(style='waves', hair_color='#BDB8AE', skin='tan', top='#526989', skirt='#354966',
                      scarf='#F4C15E', width=1.19, stature=-0.075),
    'grandma-3': dict(style='bob', hair_color='#CFD0CB', skin='rosy', glasses=True, top='#648653', skirt='#493E36',
                      scarf='#EBD7AE', width=0.94, stature=-0.04),
    'grandma-4': dict(style='curly', hair_color='#D5D0C8', skin='brown', top='#B65A43', skirt='#694051',
                      scarf='#86BBB1', width=1.09, stature=0.025),
    'office-1': dict(style='short', hair_color='#4A362B', top='#667B79', legs='#394B50', scarf='#BD6554', prop='briefcase', seed=5),
    'office-2': dict(style='long', hair_color='#8B4229', skin='rosy', top='#454B69', skirt='#454B69',
                     scarf='#E9C779', width=0.92, stature=0.035, prop='briefcase'),
    'office-3': dict(style='bald', skin='brown', glasses=True, moustache='#35251E', top='#43536A', legs='#2F394A',
                     scarf='#91C1BE', width=1.2, stature=0.08, prop='briefcase'),
    'office-4': dict(style='bob', hair_color='#312425', skin='golden', top='#B18B67', legs='#483942',
                     scarf='#5A395A', width=1.06, stature=-0.035, prop='briefcase'),
    'gourmet-1': dict(style='short', hair_color='#5E4030', moustache='#6B4936', hat_kind='tall', hat_color='#393B37',
                      top='#718E65', width=1.2, seed=6),
    'gourmet-2': dict(style='long', hair_color='#2A201D', skin='golden', hat_kind='tall', hat_color='#6E3045',
                      hat_band='#E5B651', top='#A8485C', skirt='#6E3045', scarf='#F1D27A', width=0.94, stature=0.0),
    'gourmet-3': dict(style='short', hair_color='#E4E1D8', skin='brown', glasses=True, hat_kind='tall', hat_color='#5A3A26',
                      hat_band='#E9DCC0', top='#C9A06A', legs='#4B372B', scarf='#2F5D62', width=1.0, stature=0.0),
    'gourmet-4': dict(style='waves', hair_color='#C4662E', hat_kind='tall', hat_color='#2F3F63', hat_band='#E2795F',
                      top='#3F8C93', skirt='#6E4434', width=1.18, stature=-0.06),
    'freelancer-1': dict(style='bob', hair_color='#2F2A28', skin='tan', top='#C99A3B', legs='#4B4F5C', prop='headphones',
                         phones=('#F4ECDB', '#E2654A'), seed=7),
    'freelancer-2': dict(style='swept', hair_color='#E2B45E', top='#3F8C93', legs='#5A5148', width=1.1, stature=0.06,
                         prop='headphones', phones=('#2C2836', '#E2654A')),
    'freelancer-3': dict(style='bald', skin='brown', moustache='#B5B0A8', top='#C8674F', legs='#39404C', width=1.18,
                         prop='headphones', phones=('#F4ECDB', '#3F8C93')),
    'freelancer-4': dict(style='ponytail', hair_color='#9A4C7C', skin='rosy', glasses=True, top='#5B7FA6', skirt='#37415A',
                         width=0.9, stature=-0.045, prop='headphones', phones=('#F4ECDB', '#EFB755')),
    'regular': dict(style='short', hair_color='#BDB8AE', moustache='#C9C6BF', hat_kind='flat', hat_color='#734A2F',
                    top='#3F6B5A', scarf='#C2453A', prop='newspaper', seed=8),
    'critic': dict(style='short', hair_color='#B9B4AD', glasses=True, top='#4B3A5C', legs='#2B2730', scarf='#B0392F',
                   prop='notebook', width=0.95, seed=9),
    'oksana': dict(style='braid', hair_color='#C98A45', top='#5F8F62', skirt='#46688C', prop='basket', seed=10),
    'taras': dict(style='short', hair_color='#A9A7A2', moustache='#A9A7A2', top='#F6F1E6', buttons='#B0392F',
                  collar='#B0392F', legs='#5A4636', prop='stick', seed=11),
    'cook': dict(style='short', hair_color='#5A3B28', moustache='#5A3B28', hat_kind='flat', top='#2F3B44',
                 buttons='#FFF8EB', apron='#D8D2C4', skin='tan', seed=12),
    'waiter': dict(style='short', bow=True, hair_color='#3A281F', top='#865B72', apron='#F6ECDC', legs='#423B50', seed=13),
    'assistant': dict(style='bob', rolled=True, hair_color='#593D30', hat_kind='cap', hat_color='#E9DED0', top='#D3905D',
                      apron='#F5EDDA', skin='brown', seed=14),
    'helper': dict(style='short', hair_color='#2E231C', hat_kind='cap', hat_color='#2F7D4F', top='#4F6D8F',
                   apron='#B79761', legs='#27384F', seed=15),
}

# A couple is one guest: the two stand on one foot point, the first on the left (`couple()` in game.py).
COUPLES = {
    'couple-1': (dict(hair_color='#51403A', top='#629C89', legs='#4B4F5C', seed=7),
                 dict(style='bob', hair_color='#A75E3E', top='#CE8996', skirt='#8E5663', seed=4)),
    'couple-2': (dict(style='bald', skin='tan', moustache='#D5D0C8', glasses=True, top='#9A6B45', legs='#3D3A36',
                      width=1.14, stature=0.03),
                 dict(style='waves', hair_color='#D5D0C8', top='#8F7FB0', skirt='#625580', stature=-0.055)),
    'couple-3': (dict(style='puffs', hair_color='#302120', skin='deep', top='#E3AE3F', skirt='#B9822F', stature=-0.04),
                 dict(style='long', hair_color='#2A201D', skin='golden', top='#3D5A80', legs='#E2D6BE', stature=0.07)),
    'couple-4': (dict(style='curly', hair_color='#C4662E', skin='rosy', top='#C4553F', legs='#34495D', width=0.94,
                      stature=0.085, seed=3),
                 dict(skin='brown', hair_color='#231A16', top='#E9DFC8', legs='#5B6E4E', width=1.2, stature=-0.04)),
}
