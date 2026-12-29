"""Every figure of the game from one body: `person(**spec)` builds it at the origin, facing the camera."""
import math
import random

import bpy
from mathutils import Matrix, Vector

from render import ball, box, cylinder, linear, material, ring

SKINS = {'light': '#E9B48E', 'rosy': '#E2A487', 'golden': '#DCA078', 'tan': '#C88F68', 'brown': '#9B6A4A',
         'deep': '#825139'}


def mix(a, b, share):
    """A colour this share of the way from `a` to `b`."""
    return '#' + ''.join(f'{round(int(a[i:i + 2], 16) * (1 - share) + int(b[i:i + 2], 16) * share):02X}' for i in (1, 3, 5))


def textured(name, dark, light, scale, stretch=(1, 1, 1), thread=0.0, bump=0.0, blush=None):
    """
    Mottled like corner.py's surface(), but in the figure's own coordinates, so that it moves with a limb and does
    not swim between frames. `thread` is the width of a woven thread in units, `blush` a colour for the cheeks.
    """
    found = bpy.data.materials.get(name)
    if found:
        return found
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    nodes, link = made.node_tree.nodes, made.node_tree.links.new
    shader = nodes['Principled BSDF']

    def maths(kind, a, b):
        node = nodes.new('ShaderNodeMath')
        node.operation = kind
        for socket, value in zip(node.inputs, (a, b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                link(value, socket)
        return node.outputs[0]

    def blend(share, a, b):
        node = nodes.new('ShaderNodeMix')
        node.data_type = 'RGBA'
        link(share, node.inputs['Factor'])
        for socket, value in ((node.inputs[6], a), (node.inputs[7], b)):
            if isinstance(value, str):
                socket.default_value = linear(value)
            else:
                link(value, socket)
        return node.outputs[2]

    rest = nodes.new('ShaderNodeAttribute')
    rest.attribute_name = 'rest'
    mapping, noise, spread = (nodes.new(t) for t in ('ShaderNodeMapping', 'ShaderNodeTexNoise', 'ShaderNodeMapRange'))
    mapping.inputs['Scale'].default_value = stretch
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = scale, 4
    spread.inputs['From Min'].default_value, spread.inputs['From Max'].default_value = 0.34, 0.66
    link(rest.outputs['Vector'], mapping.inputs['Vector'])
    link(mapping.outputs['Vector'], noise.inputs['Vector'])
    link(noise.outputs['Fac'], spread.inputs['Value'])
    tone, relief = blend(spread.outputs[0], dark, light), noise.outputs['Fac']
    if thread:
        cloth, axes = nodes.new('ShaderNodeAttribute'), nodes.new('ShaderNodeSeparateXYZ')
        cloth.attribute_name = 'cloth'
        link(cloth.outputs['Vector'], axes.inputs['Vector'])
        across, along = (maths('SINE', maths('MULTIPLY', axes.outputs[i], math.pi / thread), 0) for i in (0, 1))
        weave = maths('ADD', maths('MULTIPLY', maths('MULTIPLY', across, along), 0.5), 0.5)
        tone, relief = blend(maths('MULTIPLY', weave, 0.26), tone, mix(dark, '#2A2024', 0.3)), maths('SUBTRACT', 1, weave)
    if blush:
        # Soft cheeks, the same on both sides.
        fold, far, fade = (nodes.new(t) for t in ('ShaderNodeVectorMath', 'ShaderNodeVectorMath', 'ShaderNodeMapRange'))
        fold.operation, far.operation = 'ABSOLUTE', 'DISTANCE'
        far.inputs[1].default_value = (0.096, 0.124, 0.052)
        fade.inputs['From Min'].default_value, fade.inputs['From Max'].default_value = 0.014, 0.056
        fade.inputs['To Min'].default_value, fade.inputs['To Max'].default_value = 0.75, 0
        front = nodes.new('ShaderNodeSeparateXYZ')
        link(rest.outputs['Vector'], front.inputs['Vector'])
        link(rest.outputs['Vector'], fold.inputs[0])
        link(fold.outputs[0], far.inputs[0])
        link(far.outputs['Value'], fade.inputs['Value'])
        low = maths('MULTIPLY', maths('LESS_THAN', front.outputs[2], 0), maths('LESS_THAN', front.outputs[1], 0))
        tone = blend(maths('MULTIPLY', fade.outputs[0], low), tone, blush)
    link(tone, shader.inputs['Base Color'])
    if bump:
        raised = nodes.new('ShaderNodeBump')
        raised.inputs['Strength'].default_value, raised.inputs['Distance'].default_value = bump, 0.012
        link(relief, raised.inputs['Height'])
        link(raised.outputs['Normal'], shader.inputs['Normal'])
    return made


def woven(color, thread=0.0145):
    return textured(f'cloth {color} {thread}', mix(color, '#3A2C30', 0.13), mix(color, '#FFF6E6', 0.1), 7, thread=thread, bump=0.35)


def strands(color):
    """Hair: long streaks of a darker and a lighter tone."""
    return textured(f'hair {color}', mix(color, '#1C1210', 0.26), mix(color, '#FFE9C8', 0.16), 34, (1, 1, 0.1), bump=0.3)


def flesh(color, blush=False):
    return textured(f'skin {color} {blush}', mix(color, '#A24A3A', 0.07), mix(color, '#FFE6CC', 0.07), 5,
                    blush=mix(color, '#E0604E', 0.42) if blush else None)


def wear(obj, made):
    """Put a material on a primitive. Its own shape gives the coordinates that textured() reads."""
    data = obj.data
    data.materials.clear()
    data.materials.append(made)
    if 'rest' not in data.attributes:
        rest = data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT')
        cloth = data.attributes.new('cloth', 'FLOAT_VECTOR', 'CORNER')
        rest.data.foreach_set('vector', [n for vertex in data.vertices for n in vertex.co])
        cloth.data.foreach_set('vector', [n for corner in data.loops for n in (
            data.vertices[corner.vertex_index].co.x, data.vertices[corner.vertex_index].co.z, 0)])
    return obj


def blob(at, radius, made, scale=(1, 1, 1), rotation=(0, 0, 0)):
    return wear(ball(at, radius, '#808080', scale=scale, rotation=rotation), made)


def mesh(name, verts, faces, color, roughness=0.8, thickness=0.0, rest=None, cloth=None):
    """`color` may be a material. `rest` by vertex and `cloth` by face corner are what textured() reads."""
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    if cloth:
        data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', [n for at in rest or verts for n in at])
        data.attributes.new('cloth', 'FLOAT_VECTOR', 'CORNER').data.foreach_set('vector', [n for at in cloth for n in (*at, 0)])
    if isinstance(color, str):
        data.materials.append(material(color, roughness))
    else:
        wear(obj, color)
    for polygon in data.polygons:
        polygon.use_smooth = True
    if thickness:
        obj.modifiers.new('thick', 'SOLIDIFY').thickness = thickness
    return obj


def smooth(points, parts):
    """More points along the same path, without corners."""
    points = [Vector(point) for point in points]
    ends = [points[0] * 2 - points[1], *points, points[-1] * 2 - points[-2]]
    path = []
    for a, b, c, d in zip(ends, ends[1:], ends[2:], ends[3:]):
        for i in range(parts):
            t = i / parts
            path.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t ** 2 + (b * 3 - a - c * 3 + d) * t ** 3) / 2)
    return path + [points[-1]]


def lathe(rings, color, arc=(0, math.tau), steps=36, thickness=0.0, folds=0.0, centre=(0, 0), rounded=0, form=None):
    """
    A surface through elliptical rings (z, half width, half depth). Angle 0 is screen front (-Y). `rounded` adds
    this many rings between two given ones. `form(a, x, y, z)` moves a point of the finished shape.
    """
    if rounded:
        rings = [(z, max(0.0005, rx), max(0.0005, ry)) for z, rx, ry in smooth(rings, rounded)]
    closed = arc[1] - arc[0] >= math.tau - 1e-6
    count = steps if closed else steps + 1
    verts, rest = [], []
    for z, rx, ry in rings:
        for i in range(count):
            a = arc[0] + (arc[1] - arc[0]) * i / steps
            ripple = 1 + folds * math.sin(a * 9)
            x, y = math.sin(a) * rx * ripple, -math.cos(a) * ry * ripple
            rest.append((x, y, z))
            if form:
                x, y = form(a, x, y, z)
            verts.append((centre[0] + x, centre[1] + y, z))
    faces, cloth = [], []
    # One width for the whole surface keeps the threads upright.
    girth = max((rx + ry) / 2 for _, rx, ry in rings) * (arc[1] - arc[0]) / steps
    for r in range(len(rings) - 1):
        for i in range(steps):
            j = (i + 1) % count
            faces.append((r * count + i, r * count + j, (r + 1) * count + j, (r + 1) * count + i))
            low, high = rings[r][0], rings[r + 1][0]
            cloth += [(i * girth, low), ((i + 1) * girth, low), ((i + 1) * girth, high), (i * girth, high)]
    return mesh('lathe', verts, faces, color, thickness=thickness, rest=rest, cloth=cloth)


def tube(points, radii, color, roughness=0.8, sides=14, parts=6):
    """A tapered limb, strand or lip along a smooth path, with round ends."""
    path = smooth(points, parts)
    sizes = [size.x for size in smooth([(radius, 0, 0) for radius in radii], parts)]
    ways = [(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized() for i in range(len(path))]
    # A half ball at each end.
    rows = [(path[0] - ways[0] * sizes[0] * math.cos(t), sizes[0] * math.sin(t), ways[0]) for t in (0.05, 0.5, 1.0)]
    rows += zip(path, sizes, ways)
    rows += [(path[-1] + ways[-1] * sizes[-1] * math.cos(t), sizes[-1] * math.sin(t), ways[-1]) for t in (1.0, 0.5, 0.05)]
    side = ways[0].orthogonal().normalized()
    verts, rest, faces, cloth, along, girth = [], [], [], [], [0.0], max(radii) * math.tau / sides
    for i, (at, radius, way) in enumerate(rows):
        side = (side - way * side.dot(way)).normalized()
        other = way.cross(side)
        if i:
            along.append(along[-1] + (at - rows[i - 1][0]).length)
        for k in range(sides):
            a = k / sides * math.tau
            verts.append(at + (side * math.cos(a) + other * math.sin(a)) * radius)
            rest.append((math.cos(a) * radius, math.sin(a) * radius, along[-1]))
    for r in range(len(rows) - 1):
        for k in range(sides):
            j = (k + 1) % sides
            faces.append((r * sides + k, r * sides + j, (r + 1) * sides + j, (r + 1) * sides + k))
            cloth += [(k * girth, along[r]), ((k + 1) * girth, along[r]), ((k + 1) * girth, along[r + 1]), (k * girth, along[r + 1])]
    return mesh('tube', verts, faces, color, roughness, rest=rest, cloth=cloth)


def hand(at, side, skin, flat=False):
    """Fingers hang down, or lie forward on a table."""
    at = Vector(at)
    blob(at, 0.052, skin, scale=(1, 0.85, 1.05))
    for i, dx in enumerate((-0.036, -0.012, 0.012, 0.036)):
        length = 0.047 - abs(i - 1.5) * 0.006
        base = at + Vector((dx, -0.012, -0.028))
        if flat:
            base.z = at.z - 0.01
        tube([base, base + Vector((0, -length - 0.02, -0.012) if flat else (0, -0.024, -length))], [0.015, 0.012], skin)
    thumb = at + Vector((-side * 0.043, -0.016, 0))
    tube([thumb, thumb + Vector((-side * 0.023, -0.032, -0.028))], [0.02, 0.016], skin)


def gesture(at, along, side, skin, kind):
    """
    A hand of the comics, in line with the forearm: a `fist` closed round a handle, a fist that `point`s, or an
    `open` palm held up.
    """
    at, d = Vector(at), Vector(along).normalized()
    across = d.cross(Vector((0, 0, 1)))
    across = across.normalized() if across.length > 0.01 else Vector((1, 0, 0))
    over = across.cross(d)
    blob(at, 0.054, skin, scale=(1, 1, 1))
    for i in range(4):
        root = at + across * (i - 1.5) * 0.025 * side + d * 0.026 + over * 0.018
        if kind == 'open':
            spread = d + across * (i - 1.5) * 0.14 * side
            tube([root, root + spread * (0.062 - abs(i - 1.5) * 0.007)], [0.016, 0.013], skin)
        elif kind == 'point' and not i:
            tube([root, root + d * 0.062, root + d * 0.105], [0.018, 0.015, 0.013], skin)
        else:
            tube([root, root + d * 0.03 - over * 0.014, root - over * 0.052], [0.018, 0.017, 0.015], skin)
    thumb = at - across * 0.046 * side + over * 0.012
    tip = thumb + d * 0.062 + (across * 0.012 * side if kind != 'open' else across * -0.028 * side)
    tube([thumb, tip], [0.021, 0.017], skin)


def drape(path, color):
    """A skirt over a sitting lap: rings along a path of (y, z, half width, half depth, tilt). Tilt 0 lies flat."""
    steps = 36
    verts, faces, cloth = [], [], []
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
            u, v = 1.2 / steps, 0.08
            cloth += [(i * u, r * v), ((i + 1) * u, r * v), ((i + 1) * u, (r + 1) * v), (i * u, (r + 1) * v)]
    return mesh('drape', verts, faces, color, thickness=0.008, cloth=cloth)


# The skull from the chin up: height from its middle, half width, half depth.
HEAD = ((-0.17, 0.012, 0.012), (-0.164, 0.05, 0.052), (-0.142, 0.09, 0.096), (-0.095, 0.134, 0.139), (-0.035, 0.157, 0.16),
        (0.03, 0.162, 0.165), (0.09, 0.149, 0.154), (0.135, 0.112, 0.118), (0.16, 0.06, 0.064), (0.168, 0.0005, 0.0005))
INK = '#2B1C18'


def skull(jaw=1.0):
    """The rings of a head. A larger jaw makes the lower half rounder."""
    return [(z, rx * (1 + (jaw - 1) * min(1, max(0, 0.03 - z) / 0.1)), ry) for z, rx, ry in HEAD]


def on_face(rings, a, z, out=0.0):
    """The point of the head at this angle from the nose and this height, `out` units above the skin."""
    path = smooth(rings, 6)
    low, high = next((pair for pair in zip(path, path[1:]) if pair[0].x <= z <= pair[1].x), (path[-1], path[-1]))
    ring = low.lerp(high, (z - low.x) / max(1e-6, high.x - low.x))
    return Vector((math.sin(a) * (ring.y + out), -math.cos(a) * (ring.z + out), z))


def face(skin, brow, *, smile=False, moustache=False, jaw=1.0, iris='#6B4226', eye=1.0, lashes=False, brows=1.0, arch=0.0,
         nose=1.0, mouth=1.0, lines=False, freckles=False):
    """
    A friendly face: dark eyes with a catch light and hardly any white, thin raised brows, a button nose and a thin
    smile. The rest tells one look from another; `smile` is the wide one of a pleased guest.
    """
    rings = skull(jaw)
    bare, line = flesh(skin), mix(skin, '#6A1F1C', 0.62)
    at = lambda a, z, out=0.0: on_face(rings, a, z, out)
    lathe(rings, flesh(skin, blush=True), steps=48, rounded=5)
    for side in (-1, 1):
        a, turn = side * 0.42, (0, 0, side * 0.42)
        if smile:
            # Closed with joy.
            tube([at(a - 0.17, -0.004, 0.004), at(a - 0.09, 0.022, 0.006), at(a + 0.09, 0.022, 0.006), at(a + 0.17, -0.004, 0.004)],
                 [0.007, 0.0105, 0.0105, 0.007], INK)
        else:
            ball(at(a, 0.002, -0.004), 0.034 * eye, '#FFF6EA', scale=(0.9, 0.3, 1.02), rotation=turn)
            ball(at(a - side * 0.012, 0.002, 0.0), 0.0295 * eye, INK, scale=(0.88, 0.32, 1.08), rotation=turn)
            ball(at(a - side * 0.012, -0.007, 0.005), 0.0185 * eye, iris, scale=(0.95, 0.26, 0.85), rotation=turn)
            # The light comes from the upper left for both eyes.
            ball(at(a - 0.05, 0.014, 0.0085), 0.0092 * eye, '#FFFFFF', scale=(1, 0.5, 1.1), rotation=turn)
            ball(at(a + 0.045, -0.013, 0.0085), 0.0045 * eye, '#FFFFFF', scale=(1, 0.5, 1), rotation=turn)
            tube([at(a - 0.17, 0.018 * eye, 0.003), at(a, 0.037 * eye, 0.005), at(a + 0.17, 0.018 * eye, 0.003)], [0.004, 0.0065, 0.004], INK)
            if lashes:
                for up in (0.012, 0.024):
                    tube([at(a + side * 0.17, up * eye, 0.003), at(a + side * 0.25, (up + 0.012) * eye, 0.012)], [0.005, 0.002], INK)
        # Raised, with the inner end a little higher: open and kind.
        lift = 0.014 if smile else 0
        tube([at(a - side * 0.2, 0.068 + lift, 0.003), at(a - side * 0.02, 0.08 + arch + lift, 0.005), at(a + side * 0.2, 0.062 + lift, 0.003)],
             [0.0055 * brows, 0.0088 * brows, 0.004 * brows], brow)
        ear = rings[4][1]
        blob((side * (ear + 0.004), 0.012, -0.008), 0.038, bare, scale=(0.5, 0.8, 1.12))
        blob((side * (ear + 0.016), 0.002, -0.01), 0.021, flesh(mix(skin, '#B8503F', 0.35)), scale=(0.4, 0.8, 1.12))
        if lines:
            # The creases of somebody who has laughed a lot.
            tube([at(side * 0.7, 0.012, 0.0), at(side * 0.8, 0.006, 0.001)], [0.003, 0.002], mix(skin, line, 0.5))
            tube([at(side * 0.7, -0.008, 0.0), at(side * 0.8, -0.014, 0.001)], [0.003, 0.002], mix(skin, line, 0.5))
        if freckles:
            for da, dz in ((0.32, -0.034), (0.46, -0.03), (0.4, -0.05), (0.56, -0.044)):
                ball(at(side * da, dz, 0.0), 0.0052, mix(skin, '#A2502E', 0.6), scale=(1, 0.4, 1), rotation=(0, 0, side * da))
    blob(at(0, -0.03, 0.007), 0.024 * nose, flesh(mix(skin, '#D8604C', 0.13)), scale=(1, 0.95, 0.86))
    low = -0.098 if moustache else -0.08
    wide = 0.31 * mouth
    if smile:
        # Open and wide, so that it still shows on a phone.
        blob(at(0, low - 0.008, -0.008), 0.05 * mouth, material('#7A2B28', 0.8), scale=(1.1, 0.42, 0.68))
        blob(at(0, low + 0.01, 0.002), 0.036 * mouth, material('#FFF8EB', 0.8), scale=(1.15, 0.34, 0.3))
        wide *= 1.25
    curl = 0.02 * mouth
    tube([at(-wide, low + curl, 0.001), at(-wide * 0.55, low + curl * 0.12, 0.003), at(0, low - curl * 0.35, 0.003),
          at(wide * 0.55, low + curl * 0.12, 0.003), at(wide, low + curl, 0.001)][:5], [0.0045, 0.0068, 0.0075, 0.0068, 0.0045], line)
    for side in (-1, 1):
        ball(at(side * (wide + 0.02), low + curl, -0.002), 0.008, mix(skin, line, 0.35), scale=(0.8, 0.4, 1), rotation=(0, 0, side * wide))


def hair(color, style, rnd, covered=False, part=0.0):
    """`part` is where the fringe falls from, -1 to 1 across the head."""
    if style == 'bald':
        return
    made = strands(color)
    cap = [(-0.035, 0.168, 0.172), (0.02, 0.175, 0.179), (0.08, 0.168, 0.173), (0.135, 0.132, 0.14), (0.172, 0.075, 0.08), (0.184, 0.0005, 0.0005)]
    # Over the skull, open over the face.
    lathe(cap, made, arc=(math.radians(62), math.radians(298)), thickness=0.012, rounded=4)
    if not covered:
        lathe([(0.1, 0.15, 0.154), (0.135, 0.124, 0.132), (0.168, 0.07, 0.075), (0.18, 0.0005, 0.0005)], made, thickness=0.008, rounded=4)
        # Locks fan out from the parting and lie over each other.
        root = part * 0.085
        blob((root * 0.9, -0.004, 0.176), 0.034, made, scale=(1.3, 1, 0.5))
        for i in range(17):
            a = math.radians(-76 + i * 9.5 + rnd.uniform(-3, 3))
            end = on_face(HEAD, a, 0.112 + rnd.uniform(-0.008, 0.008) - abs(math.sin(a)) ** 2 * 0.045, 0.012)
            half = Vector(((root + end.x) / 2, end.y * 0.72, 0.176 - abs(end.x - root) * 0.12))
            tube([(root + (end.x - root) * 0.12, -0.02, 0.186), half, end.lerp(half, 0.3) + Vector((0, -0.012, 0.01)), end],
                 [0.016, 0.026, 0.021, 0.006], made, parts=4)
    # Short hair round the ears.
    for side in (-1, 1):
        for i in range(3):
            y = -0.055 + i * 0.045
            tube([(side * 0.158, y, 0.09), (side * 0.177, y + 0.004, 0.035), (side * 0.168, y + 0.008, -0.028 - i * 0.012)], [0.018, 0.02, 0.007],
                 made, parts=4)
    if style in ('long', 'bob'):
        low = -0.27 if style == 'long' else -0.125
        tuck = 0.86 if style == 'bob' else 0.9
        lathe([(low, 0.19 * tuck, 0.165 * tuck), (low + 0.045, 0.196, 0.182), (-0.03, 0.197, 0.19), (0.05, 0.184, 0.187), (0.1, 0.16, 0.166)], made,
              arc=(math.radians(76), math.radians(284)), thickness=0.026, folds=0.025, rounded=4)
        for side in (-1, 1):
            tube([(side * 0.135, -0.085, 0.115), (side * 0.178, -0.075, 0.03), (side * 0.182, -0.06, low / 2), (side * 0.158, -0.062, low + 0.015)],
                 [0.022, 0.029, 0.03, 0.01], made)
    if style == 'bun':
        # One thick lock wound twice, and a loose end.
        blob((0, 0.045, 0.195), 0.055, made)
        for start in (0, math.pi):
            tube([(math.cos(start + t) * r, 0.045 + math.sin(start + t) * r, z) for t, r, z in (
                (0, 0.052, 0.18), (0.9, 0.058, 0.194), (1.8, 0.056, 0.21), (2.7, 0.047, 0.226), (3.6, 0.033, 0.24), (4.6, 0.014, 0.248))],
                 [0.018, 0.027, 0.028, 0.026, 0.022, 0.012], made)
        tube([(0.04, 0.07, 0.2), (0.085, 0.085, 0.215), (0.1, 0.09, 0.19)], [0.012, 0.01, 0.004], made)
    if style == 'braid':
        for i in range(22):
            a = i / 22 * math.tau
            blob((math.sin(a) * 0.15, -math.cos(a) * 0.152, 0.135 + (0.008 if i % 2 else -0.004)), 0.034, made,
                 scale=(1.25, 0.95, 0.8), rotation=(0, 0.35 if i % 2 else -0.35, a))
    if style == 'ponytail':
        ring((0, 0.145, 0.12), 0.058, 0.02, '#EFB755', metallic=0).rotation_euler.x = math.pi / 2
        for dx in (-0.03, 0, 0.03):
            tube([(dx, 0.1, 0.11), (0.025 + dx * 1.5, 0.215, 0.14 - abs(dx)), (0.055 + dx * 1.3, 0.27, 0.04), (0.085 + dx * 0.4, 0.25, -0.1)],
                 [0.036, 0.062, 0.056, 0.014], made)
    if style == 'swept':
        # A quiff of separate locks, each ending at its own height.
        for i in range(9):
            y, up = -0.132 + 0.028 * i, (0.0, 0.016, -0.006)[i % 3]
            tube([(-0.125, y + 0.03, 0.1), (-0.07, y, 0.168 + up), (0.05, y + 0.012, 0.2 + up), (0.14 + up, y + 0.05, 0.158 + up), (0.178, y + 0.07, 0.118 + up * 2)],
                 [0.012, 0.024, 0.028, 0.02, 0.004], made)
    if style == 'puffs':
        for side in (-1, 1):
            blob((side * 0.16, 0.06, 0.145), 0.092, made)
            for i in range(26):
                a, up = i * 2.4, 1 - 2 * (i + 0.5) / 26
                flat = math.sqrt(1 - up * up)
                blob((side * 0.16 + 0.076 * flat * math.cos(a), 0.06 + 0.076 * flat * math.sin(a), 0.145 + 0.076 * up), 0.034, made)
    if style == 'waves':
        for i in range(11):
            a = math.radians(70 + 22 * i)
            tube([(0.15 * math.sin(a), -0.155 * math.cos(a), 0.1), (0.19 * math.sin(a), -0.19 * math.cos(a), 0.045),
                  (0.172 * math.sin(a + 0.1), -0.172 * math.cos(a + 0.1), -0.01), (0.19 * math.sin(a + 0.05), -0.19 * math.cos(a + 0.05), -0.06)],
                 [0.03, 0.044, 0.04, 0.018], made)
    if style == 'curly':
        for _ in range(110):
            a, up = rnd.uniform(0, math.tau), rnd.uniform(-0.01, 0.185)
            wide = 0.172 * math.sqrt(max(0.05, 1 - (max(0, up) / 0.2) ** 2))
            if math.cos(a) > 0.4 and up < 0.115:
                continue
            blob((math.sin(a) * wide, -math.cos(a) * wide, up), rnd.uniform(0.026, 0.04), made)


def hat(kind, color, band):
    # A starched toque shows folds, not threads.
    cloth = woven(color, 0 if kind == 'toque' else 0.0145)
    if kind == 'toque':
        lathe([(0.105, 0.172, 0.177), (0.2, 0.158, 0.163)], cloth, thickness=0.01)
        ring((0, 0, 0.115), 0.172, 0.012, '#DCCBAE', metallic=0)
        for i in range(8):
            a = i / 8 * math.tau
            blob((math.sin(a) * 0.112, -math.cos(a) * 0.112, 0.245), 0.09, cloth, scale=(1, 1, 0.95))
        blob((0, 0, 0.278), 0.116, cloth, scale=(1, 1, 0.83))
    elif kind == 'flat':
        lathe([(0.1, 0.168, 0.176), (0.115, 0.178, 0.188), (0.145, 0.202, 0.21), (0.172, 0.19, 0.196), (0.194, 0.13, 0.136), (0.204, 0.0005, 0.0005)],
              cloth, steps=48, rounded=5, form=lambda a, x, y, z: (x, y - 0.012 * (z > 0.12)))
        blob((0, -0.146, 0.126), 0.112, cloth, scale=(1.25, 0.74, 0.16), rotation=(-0.1, 0, 0))
        blob((0, -0.012, 0.204), 0.016, cloth)
    elif kind == 'cap':
        lathe([(0.1, 0.176, 0.184), (0.13, 0.182, 0.189), (0.165, 0.168, 0.174), (0.197, 0.118, 0.123), (0.214, 0.05, 0.052), (0.217, 0.0005, 0.0005)],
              cloth, steps=48, rounded=5)
        ring((0, 0, 0.118), 0.178, 0.011, mix(color, '#2C2220', 0.35), metallic=0)
        # Short and turned up: the camera looks down, and a longer brim hides the eyes.
        blob((0, -0.158, 0.13), 0.112, cloth, scale=(1.15, 0.72, 0.13), rotation=(-0.22, 0, 0))
        blob((0, 0, 0.216), 0.016, cloth)
    elif kind == 'tall':
        wear(cylinder((0, 0, 0.13), 0.226, 0.026, color, bevel=0.01), cloth)
        lathe([(0.14, 0.142, 0.145), (0.24, 0.138, 0.141), (0.335, 0.146, 0.149), (0.35, 0.135, 0.138), (0.353, 0.0005, 0.0005)], cloth, steps=48)
        lathe([(0.143, 0.146, 0.149), (0.205, 0.144, 0.147)], woven(band), steps=48, thickness=0.006)


WORK = ('chop', 'stir', 'wash', 'reach', 'gather', 'pour', 'write', 'clear', 'talk')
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
    holds, grip = None, {}
    if clip == 'chop':
        # Up slowly, down fast. The first frame is the cut.
        up = (0, 0.4, 0.85, 1, 0.8, 0.3)[round(phase * 6)]
        lean = 0.2 - 0.07 * up
        nod += 0.05 * (1 - up)
        hips = (0, 0.01 * (1 - up))
        arms = {-1: (1.02 + 0.2 * up, 0.62 + 0.55 * up, 0, 0.35), 1: (0.8, 0.72, 0, 0.55)}
        tool = 'knife', 0.12 - 0.7 * up
    elif clip == 'stir':
        # The arms go out over the top, and the head stays back from the food.
        lean = 0.07 + 0.02 * math.cos(angle)
        look += 0.05 * math.sin(angle)
        hips = (0.012 * math.sin(angle), 0.015)
        arms = {-1: (1.3 + 0.14 * math.cos(angle), 0.4 - 0.1 * math.cos(angle), 0.1 * math.sin(angle), 0.1 - 0.35 * math.sin(angle)),
                1: (1.0, 0.6, 0, 0.5)}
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
    elif clip == 'gather':
        # The near hand keeps the load at the waist, while the far one goes into the shelf and comes back to it.
        out = 1 - 1.5 * phase
        turn, nod, look = 126, 0.04 + 0.12 * (1 - out), -0.5 + 0.3 * out
        lean = 0.03 + 0.12 * out
        arms = {-1: (0.6, 1.25, 0.05, 0.15), 1: (0.75 + 1.1 * out, 1.05 - 0.85 * out, 0, 0.6 - 0.5 * out)}
        holds = -1
    elif clip == 'pour':
        # The near fist holds the vessel up over the top, and the far hand steadies it (art/ware.py).
        turn, look = 138, -0.6
        lean = 0.1 + 0.015 * math.cos(angle)
        arms = {-1: (1.95 + 0.05 * math.cos(angle), 0.1, 0.05, 0.05), 1: (1.55, 0.3, 0, 0.4)}
        holds, grip = -1, {-1: 'fist'}
    else:
        # Out with both hands; the way back is the same.
        out = math.sin(math.pi * (phase * 3 + 1) / 7)
        turn, nod, look = 108, 0.1 * out, -0.32
        lean = 0.03 + 0.26 * out
        hips = (0, 0.02 * out)
        arms = {side: (0.1 + 1.45 * out, 1.4 - 1.3 * out, -0.1, 0.12 + 0.2 * out) for side in (-1, 1)}
    # The near foot stands half a step ahead, and the knees give as the body leans.
    legs = {-1: (0.035, 0.03 + lean * 0.12, 0), 1: (-0.035, 0.012 + lean * 0.08, 0)}
    return dict(turn=turn, height=height, lean=lean, head=look, nod=nod, hips=hips, legs=legs, arms=arms, tool=tool,
                seated=False, carrying=clip == 'reach', holds=holds, grip=grip)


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
    A `haul` is a walk with the tub of dirty ware (art/ware.py): between both hands in front, and on the near
    hip when they walk away, or the back would hide it.
    """
    if clip in WORK:
        return work_pose(clip, phase)
    if clip in SEATED:
        return seat_pose(clip, phase)
    angle = math.tau * phase
    stride = clip in ('walk', 'carry', 'haul')
    carrying = clip == 'carry'
    hauling = clip == 'haul'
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
        elif hauling and direction == 'front':
            # Elbows out, a hand at each end of the tub.
            arms[side] = (0.12, 1.36, 0.62, -0.12)
        elif hauling and side == near:
            # Round the tub from behind.
            arms[side] = (-0.05, 1.5, 0.7, -0.05)
        elif stride and guest and side == near:
            arms[side] = (0.1 - 0.16 * swing, 1.32, 0.05, 0.1)
        elif stride:
            arms[side] = (-0.83 * swing, 0.42, 0, 0)
        else:
            arms[side] = (0.04 * math.cos(angle), 0.42, 0, 0)
    holds, grip = near if stride and guest else None, {}
    if hauling:
        lean = -0.02
        holds, grip = ('both', {side: 'fist' for side in (-1, 1)}) if direction == 'front' else (near, {near: 'fist'})
    return dict(turn=turn, height=height, lean=lean, head=head, nod=0, hips=(0, 0), legs=legs, arms=arms, tool=None,
                seated=False, carrying=carrying, holds=holds, grip=grip,
                hip=hauling and direction == 'back')


def couple_poses(clip, direction, phase):
    """
    The two of a couple at one moment of a clip, the one on the left first. They are half a cycle apart, so as not
    to move as one: one lifts a bite from the plate they share while the other reaches down to it. The one on the
    right has the ware, in the outer hand.
    """
    poses = [pose_at(clip, direction, (phase + side / 2) % 1, guest=side == 1) for side in (0, 1)]
    for pose, inward in zip(poses, (1, -1)):
        if not pose['seated']:
            continue
        # The nearer of the two sits lower on the screen, and feet put forward would leave the frame.
        pose['legs'] = {side: (0.03, 0.17, 0.07) for side in (-1, 1)}
        if clip == 'sit':
            pose['head'] += 0.2 * inward
        elif clip == 'pleased':
            # Only the outer hands go up, and they turn to each other.
            pose['arms'][inward] = seat_pose('sit', 0)['arms'][inward]
            pose['head'] = 0.38 * inward + pose['head'] / 2
    return poses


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


def cover(legs, lean, side, front, z):
    """How far out cloth over this leg must reach at this height, so that no knee or calf comes through it."""
    far = 0.0
    for at, radius in legs[side]:
        if at.z > z - radius:
            # Below a knee the cloth falls almost straight, and it swings in only slowly.
            out = (-at.y if front else at.y) + math.sqrt(max(0, radius ** 2 - max(0, z - at.z) ** 2)) - 0.3 * max(0, at.z - z)
            far = max(far, out)
    hang = -math.tan(lean) * max(0, 0.44 - z)
    return hang, far + (hang if front else -hang)


def person(*, skin='light', hair_color='#5A3B28', style='short', hat_kind=None, hat_color='#FFF8EB',
           top='#FFF8EB', legs='#47545C', shoes='#3B2E28', skirt=None, apron=None, sleeves=None, width=1.0,
           moustache=None, glasses=False, scarf=None, collar='#FFF8EB', buttons='#C79A45', prop=None, seed=1,
           hat_band='#B2563B', phones=None, bag='#B46A3C', straps='#65402C', rolled=False, clip=False, bow=False, stature=0,
           shoulders=1.0, belly=0.0, part=0.0, look=None, pose=None):
    """
    One figure about 1.3 units tall with its feet at the origin. Returns the pivot that moves it. `shoulders` and
    `belly` change the build within `width`; `look` is the rest of face().
    """
    rnd = random.Random(seed)
    before = set(bpy.data.objects)
    skin = SKINS[skin]
    bare, shirt, cuffs = flesh(skin), woven(top), woven(collar)
    sleeves = woven(sleeves or top)
    w = width
    seated = bool(pose and pose['seated'])
    if skirt and seated:
        legs = skirt  # A knee that presses the cloth out is not seen.
    # Stature is all in the legs, so everyone sits equally high.
    height = (0 if seated else stature) + (pose['height'] if pose else 0)
    lean = pose['lean'] if pose else 0
    aside, back = pose['hips'] if pose else (0, 0)
    hips = Vector((aside, back, 0.44 + height))
    limbs = {}
    for side in (-1, 1):
        x = side * 0.075 * w
        foot, knee, lift = pose['legs'][side] if pose else (0, 0.008, 0)
        knee_z = 0.41 + height if seated else 0.25 + (height + lift) / 2
        joints = [Vector(at) for at in ((x + aside, back, 0.44 + height), (x * 1.08 + aside / 2, back / 2 - knee, knee_z), (x * 1.12, -foot, 0.08 + lift))]
        # The cloth bunches a little at the knee and above the shoe.
        path = [joints[0], joints[0].lerp(joints[1], 0.6), joints[1], joints[1].lerp(joints[2], 0.35), joints[1].lerp(joints[2], 0.8), joints[2]]
        radii = [0.074, 0.064, 0.061, 0.055, 0.053, 0.056]
        tube(path, radii, woven(legs))
        # The same leg as the leaning trunk sees it, for what is worn over it.
        points = [size.x for size in smooth([(radius, 0, 0) for radius in radii], 6)]
        limbs[side] = [(Matrix.Rotation(-lean, 3, 'X') @ (at - hips) + Vector((0, 0, 0.44)), radius) for at, radius in zip(smooth(path, 6), points)]
        # Roll the toe up at heel strike. Keep the sole inside the five units below the foot.
        toe = -0.012 if pose else -0.035
        pitch = 0 if seated else 0.42 if pose and foot > 0.04 else -0.38 if foot < -0.04 else 0
        shoe = Vector((x * 1.12, -foot + toe, 0.052 + lift + 0.03 * abs(pitch)))
        ball(shoe, 0.066, shoes, scale=(0.95, 1.38, 0.72), rotation=(-pitch, 0, 0), roughness=0.5)
        ball(shoe + Matrix.Rotation(-pitch, 3, 'X') @ Vector((0, 0, -0.034)), 0.068, mix(shoes, '#1E1512', 0.6),
             scale=(0.98, 1.4, 0.24), rotation=(-pitch, 0, 0))
    if skirt and seated:
        # Over the lap and down from the knees. It stays on the chair when the trunk leans.
        waist = 0.5 + height
        drape([(0.01, waist, 0.154 * w, 0.12 * w, 0), (-0.02, waist - 0.06, 0.185 * w, 0.15 * w, 0.2),
               (-0.12, waist - 0.1, 0.2 * w, 0.125, 0.75), (-0.2, waist - 0.17, 0.205 * w, 0.105, 0.6),
               (-0.215, waist - 0.24, 0.205 * w, 0.1, 0.1), (-0.215, 0.15, 0.225 * w, 0.115, 0)], woven(skirt))

    def over_legs(a, x, y, z):
        """Skirts and aprons hang straight down from a leaning trunk, outside both legs."""
        if z > 0.5 or seated:
            return x, y
        front, depth = math.cos(a) > 0, abs(y / (math.cos(a) or 1))
        shares = []
        for side in (-1, 1):
            hang, need = cover(limbs, lean, side, front, z)
            shares.append(max(1, (need + 0.016) / (0.8 * depth)))
        share = 0.5 + 0.5 * max(-1, min(1, math.sin(a) / 0.45))
        ease = min(1, (0.5 - z) / 0.08)
        return x, hang + y * (1 + ease * (shares[0] * (1 - share) + shares[1] * share - 1))

    before_body = set(bpy.data.objects)
    broad = lambda z: (shoulders - 1) * min(1, max(0, (z - 0.56) / 0.14))
    round_ = lambda z: belly * max(0, 1 - ((z - 0.53) / 0.17) ** 2)
    trunk = [(z, rx * w * (1 + broad(z) + round_(z) * 0.5), ry * w * (1 + broad(z) * 0.4 + round_(z))) for z, rx, ry in (
        (0.4, 0.15, 0.115), (0.5, 0.152, 0.118), (0.62, 0.166, 0.125), (0.71, 0.183, 0.122), (0.765, 0.162, 0.106), (0.8, 0.105, 0.08), (0.815, 0.06, 0.055))]

    def girth(z, out=0.0):
        """Half the width and half the depth of the trunk, this far outside it."""
        low, high = next((pair for pair in zip(trunk, trunk[1:]) if pair[0][0] <= z <= pair[1][0]), trunk[:2])
        share = max(0, (z - low[0]) / (high[0] - low[0]))
        return tuple(a + (b - a) * share + out for a, b in zip(low[1:], high[1:]))

    def creased(a, x, y, z):
        fold = 1 + 0.02 * max(0, 1 - abs(z - 0.52) / 0.09) * math.sin(z * 150 + 1.6 * math.sin(a * 2 + 0.7))
        return x * fold, y * fold

    lathe(trunk, shirt, steps=48, rounded=6, form=creased)
    blob((0, 0, 0.41), 0.14 * w, woven(legs), scale=(1.05, 0.8, 0.6))
    if skirt and not seated:
        # Short figures keep the hem above the floor when their torso is lowered.
        hem = 0.1 + max(0, -height)
        lathe([(hem, 0.225 * w, 0.19 * w), (0.3, 0.192 * w, 0.157 * w), (0.43, *girth(0.43, 0.014)), (0.5, *girth(0.5, 0.004))], woven(skirt),
              steps=54, folds=0.045, thickness=0.008, rounded=5, form=over_legs)
    if not (skirt and apron):
        belt = girth(0.46, 0.022 if skirt else 0.013)
        lathe([(0.447, *belt), (0.473, *belt)], '#4E2F1C', thickness=0.012)
    palms = {}
    for side in (-1, 1):
        shoulder = Vector((side * 0.17 * w * shoulders, 0, 0.75))
        elbow = shoulder + Vector((side * 0.078 * w, 0.005, -0.145))
        wrist = shoulder + Vector((side * 0.09 * w, -0.06, -0.28))
        if pose:
            swing, bend, out, across = pose['arms'][side]
            shoulder.z = 0.755
            elbow = shoulder + Vector((side * (0.064 * w + 0.16 * math.sin(out)), -0.16 * math.sin(swing), -0.16 * math.cos(swing)))
            reach = 0.15 * math.cos(across)
            wrist = elbow + Vector((-side * (0.018 * w + 0.15 * math.sin(across)), -reach * math.sin(swing + bend), -reach * math.cos(swing + bend)))
        # Slim, with folds where the arm bends.
        upper = [shoulder - Vector((side * 0.012, 0, 0.004)), shoulder.lerp(elbow, 0.45), shoulder.lerp(elbow, 0.8)]
        lower = [elbow.lerp(wrist, 0.22), elbow.lerp(wrist, 0.6), wrist]
        if rolled:
            tube([*upper, elbow], [0.06, 0.054, 0.05, 0.053], sleeves)
            tube([elbow, *lower], [0.045, 0.044, 0.041, 0.037], bare)
        else:
            tube([*upper, elbow, *lower], [0.06, 0.054, 0.048, 0.054, 0.046, 0.049, 0.042], sleeves)
        wear(ring(elbow if rolled else wrist, 0.052 if rolled else 0.041, 0.014, collar, metallic=0), cuffs)
        palm = wrist + (Vector((0, -0.055, 0)) if pose and pose['carrying'] else Vector((0, -0.008, -0.052)))
        if pose and not pose['carrying'] and (pose['tool'] or seated and not pose['smile']):
            # A fist closes round the tool in line with the forearm.
            palm = wrist + (wrist - elbow).normalized() * 0.045
        grip = pose.get('grip', {}).get(side) if pose else None
        if grip:
            palm = wrist + (wrist - elbow).normalized() * 0.048
        palms[side] = palm
        if grip:
            gesture(palm, wrist - elbow, side, bare, grip)
        else:
            hand(palm, side, bare, flat=seated and not pose['smile'])
        if pose and pose['carrying'] and side == (-1 if pose['turn'] > 90 else 1):
            hold = palm + Vector((0, 0, 0.04))
        elif pose and pose.get('holds') == side:
            # A vessel is hung on the point itself, all else lies on the hand. A tub on the hip sits under it.
            hold = palm + Vector((-side * 0.01, 0, -0.07)) if pose.get('hip') else palm if grip else palm + Vector((0, -0.05, 0.03))
        elif pose and pose['tool'] and side == -1:
            held_tool(*pose['tool'], palm)
            hold = palm + Vector((0, 0, 0.04))
        # Collar points.
        chest = -girth(0.745)[1] * 0.9 - 0.012
        mesh('collar', [(0, -0.09 * max(1, w), 0.79), (side * 0.085, -0.082 * max(1, w), 0.808), (side * 0.062, chest, 0.742)], [(0, 1, 2)],
             collar, thickness=0.012)
    for z in (0.71, 0.63, 0.55):
        ball((0.012, -girth(z)[1] - 0.002, z), 0.011, buttons, roughness=0.4)
    wear(cylinder((0, 0, 0.84), 0.066, 0.13, skin), bare)
    if apron:
        linen, front = woven(apron), (math.radians(-68), math.radians(68))
        hem = 0.27 if pose else 0.2
        low = (0.226 * w, 0.192 * w) if skirt else (0.178 * w, 0.165 * w)
        top_ = girth(0.5, 0.02)
        middle = tuple(max(a, 0.62 * a + 0.38 * b) for a, b in zip(girth(0.45, 0.02), low))
        lathe([(hem, *low), (0.42, *middle), (0.5, *top_), (0.56, *girth(0.56, 0.016))], linen,
              arc=front, thickness=0.012, folds=0.02, rounded=5, form=over_legs)
        lathe([(0.55, *girth(0.55, 0.014)), (0.64, *girth(0.64, 0.014)), (0.725, *girth(0.725, 0.014))], linen,
              arc=(math.radians(-38), math.radians(38)), thickness=0.012, rounded=4)
        tie = girth(0.555, 0.018)
        lathe([(0.543, *tie), (0.567, *tie)], linen, thickness=0.01)
        for side in (-1, 1):
            tube([(side * 0.09 * w, -girth(0.72)[1] - 0.01, 0.72), (side * 0.085, -0.092, 0.8), (side * 0.04, 0, 0.83)], [0.011] * 3, linen)
        share = lambda z: tuple(b + (a - b) * (z - hem) / (0.42 - hem) + 0.016 for a, b in zip(middle, low))
        lathe([(0.325, *share(0.325)), (0.41, *share(0.41))], woven(mix(apron, '#5A3A2A', 0.1)), arc=(math.radians(-30), math.radians(30)),
              thickness=0.016, rounded=3, form=over_legs)
    if scarf:
        wool = woven(scarf, 0.026)
        for z, r in ((0.792, 0.083), (0.822, 0.077)):
            tube([(math.sin(a) * r, -0.004 - math.cos(a) * r, z + 0.006 * math.sin(a * 2)) for a in (i / 12 * math.tau for i in range(13))],
                 [0.022] * 13, wool, parts=3)
        chest = -girth(0.68)[1]
        tube([(0.035, -0.09, 0.8), (0.052, chest - 0.016, 0.7), (0.056, chest - 0.018, 0.62), (0.05, -girth(0.55)[1] - 0.018, 0.55)],
             [0.024, 0.026, 0.028, 0.026], wool)
    if bow:
        for side in (-1, 1):
            ball((side * 0.05, -0.122, 0.762), 0.044, '#452631', scale=(1.25, 0.5, 0.8))
        ball((0, -0.136, 0.762), 0.022, '#452631')

    # Scale the whole head around its centre. Keep the chin just clear of the collar.
    before_head = set(bpy.data.objects)
    look = look or {}
    brow = mix(hair_color, '#4A3A32', 0.5) if hair_color in ('#CFD0CB', '#D5D0C8', '#BDB8AE', '#B9B4AD', '#A9A7A2', '#E4E1D8') else mix(hair_color, INK, 0.25)
    face(skin, brow, smile=bool(pose and pose.get('smile')), moustache=bool(moustache), **look)
    hair(hair_color, style, rnd, covered=hat_kind is not None, part=part)
    if clip:
        # A small clip on one side of the parting.
        for a in (0.8, 0.92):
            ball(on_face(HEAD, a, 0.105, 0.034), 0.03, '#EAB550', scale=(0.35, 0.35, 1), rotation=(0, 0.5, a), roughness=0.4)
    if prop == 'headphones':
        # A wide band over the hair and big cups: the freelancer's outline, so it contrasts with each head.
        shell, pad = phones
        tube([(-0.215, 0, 0), (-0.18, -0.01, 0.17), (0, -0.02, 0.236), (0.18, -0.01, 0.17), (0.215, 0, 0)], [0.026] * 5, shell, 0.5)
        for side in (-1, 1):
            ball((side * 0.205, 0, -0.005), 0.088, shell, scale=(0.62, 1, 1.15))
            ball((side * 0.24, 0, -0.005), 0.062, pad, scale=(0.55, 1, 1.12))
    if moustache:
        grey = strands(moustache)
        for side in (-1, 1):
            tube([on_face(HEAD, side * a, z, 0.008) for a, z in ((0.03, -0.062), (0.24, -0.071), (0.48, -0.072), (0.68, -0.05))],
                 [0.017, 0.021, 0.015, 0.005], grey)
    if glasses:
        for side in (-1, 1):
            a = side * 0.42
            ring(on_face(HEAD, a, 0.0, 0.016), 0.05, 0.0062, '#4A3529', metallic=0).rotation_euler = (math.pi / 2, 0, a)
            tube([on_face(HEAD, side * 0.76, 0.012, 0.016), on_face(HEAD, side * 1.15, 0.014, 0.012), (side * 0.172, -0.01, 0.012)], [0.006] * 3, '#4A3529')
        tube([on_face(HEAD, -0.12, 0.01, 0.017), on_face(HEAD, 0, 0.018, 0.022), on_face(HEAD, 0.12, 0.01, 0.017)], [0.006] * 3, '#4A3529')
    if hat_kind:
        hat(hat_kind, hat_color, hat_band)
    head = bpy.data.objects.new('head', None)
    bpy.context.collection.objects.link(head)
    for obj in set(bpy.data.objects) - before_head - {head}:
        obj.parent = head
    head.location.z = 1.07
    head.scale = (1.2,) * 3
    if pose:
        head.rotation_euler.z = pose['head']
        head.rotation_euler.x = pose['lean'] * 0.6 + pose['nod']
    if prop == 'backpack':
        # Wider than the back and up over the shoulders, so that it shows from the front too.
        wear(box((0, 0.19, 0.67), (0.58, 0.23, 0.43), bag, bevel=0.075), woven(bag))
        wear(cylinder((0, 0.19, 0.915), 0.068, 0.5, straps, rotation=(0, math.pi / 2, 0), bevel=0.02), woven(straps))
        if pose:
            wear(box((0, 0.302, 0.59), (0.38, 0.06, 0.17), bag, bevel=0.028), woven(bag))
            box((0, 0.336, 0.645), (0.36, 0.014, 0.022), '#E5BC81', bevel=0.006)
            box((0, 0.306, 0.78), (0.085, 0.022, 0.056), '#F0C086', bevel=0.009)
        for side in (-1, 1):
            tube([(side * 0.11, 0.1, 0.76), (side * 0.13, -0.11, 0.73), (side * 0.12, -0.12, 0.56)], [0.028] * 3, woven(straps))
    elif prop == 'briefcase':
        y = 0.16 if seated else -0.07
        box((0.32, y, 0.268), (0.11, 0.34, 0.21), '#573522', bevel=0.025)
        ring((0.32, y, 0.375), 0.065, 0.017, '#4E2F1C', metallic=0)
        bpy.context.object.rotation_euler.y = math.pi / 2
    elif prop == 'newspaper':
        cylinder((0.31, 0.16 if seated else -0.09, 0.41), 0.055, 0.34, '#EDE6D4', rotation=(0.9, 0.48, 0))
    elif prop == 'notebook':
        box((-0.03, -0.175, 0.56), (0.22, 0.03, 0.25), '#F5EFDF', bevel=0.008)
        for i in range(3):
            box((-0.03, -0.193, 0.62 - i * 0.055), (0.15, 0.01, 0.018), '#3B2E28', bevel=0.001)
        tube([(0.08, -0.19, 0.52), (0.14, -0.2, 0.68)], [0.01, 0.007], '#D9A441', 0.4)
    elif prop == 'basket':
        x = 0.32 if seated else -0.35
        y = 0.16 if seated else -0.08
        cylinder((x, y, 0.29), 0.145, 0.15, '#8F532B', bevel=0.035)
        ring((x, y, 0.37), 0.124, 0.019, '#B98A4A', metallic=0)
        bpy.context.object.rotation_euler.x = math.pi / 2
        for dx in (-0.05, 0.05):
            ball((x + dx, y, 0.37), 0.064, '#E9B063', scale=(0.8, 1.4, 0.9))
    elif prop == 'stick':
        cane_lift = 0.16 if seated else 0
        tube([(0.31, -0.09, 0.44 + cane_lift), (0.42, -0.12, 0.065 + cane_lift)], [0.027, 0.022], '#4B3223', 0.5)
        ring((0.28, -0.09, 0.45 + cane_lift), 0.04, 0.019, '#4B3223', metallic=0)
        bpy.context.object.rotation_euler.x = math.pi / 2
    elif prop == 'ladle' and not pose:
        tube([(0.295, -0.09, 0.42), (0.4, -0.12, 0.66)], [0.018, 0.018], '#754727', 0.5)
        ball((0.407, -0.123, 0.69), 0.058, '#996033', scale=(1, 0.6, 1.2))
    if pose and pose.get('holds') == 'both':
        # The tub rests in both fists, its bottom well under them.
        hold = (palms[-1] + palms[1]) / 2 + Vector((0, -0.04, -0.13))
    # Tilt the torso about the hips, keeping the shoes and chair on the floor.
    body = bpy.data.objects.new('torso', None)
    bpy.context.collection.objects.link(body)
    for obj in set(bpy.data.objects) - before_body - {body}:
        if obj.parent is None:
            obj.parent = body
            obj.location.z -= 0.44
    body.location = (aside, back, 0.44 + height)
    body.rotation_euler.x = lean
    pivot = bpy.data.objects.new('person', None)
    pivot['chin'] = body.matrix_basis @ head.matrix_basis @ Vector((0, -0.03, -0.17))
    pivot['crown'] = body.matrix_basis @ head.matrix_basis @ Vector((0, 0, 0.168))
    for side, palm in palms.items():
        pivot['left' if side < 0 else 'right'] = body.matrix_basis @ (palm - Vector((0, 0, 0.44)))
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
                width=1.16, prop='ladle',
                belly=0.16, look=dict(iris='#4E7484', lines=True, jaw=1.08, nose=1.25, brows=1.25)),
    'mira': dict(style='bun', clip=True, hair_color='#6B3F28', glasses=True, top='#4F8A73', skirt='#4F8A73', apron='#E2C292',
                 legs='#8A6A55', width=0.9, seed=2,
                 part=0.5, look=dict(iris='#4F7A4A', lashes=True, jaw=0.96, nose=0.88, brows=0.85, mouth=1.05)),
    'student-1': dict(style='curly', hair_color='#3B2A20', top='#5F86A8', legs='#3E4A5E', prop='backpack', bag='#D8743C', straps='#F0C58A', seed=3,
                      part=-0.4, shoulders=0.95, look=dict(freckles=True, jaw=0.98, mouth=1.1)),
    'student-2': dict(style='puffs', hair_color='#302120', skin='deep', top='#E8B34F', legs='#4F5768',
                      width=0.91, stature=-0.035, prop='backpack', bag='#3F6FA8', straps='#2C4668',
                      look=dict(iris='#5A3420', lashes=True, eye=1.08, nose=0.95, brows=0.85, mouth=1.05, jaw=1.02)),
    'student-3': dict(style='swept', hair_color='#BD7038', skin='rosy', top='#4B886B', sleeves='#E6DAC1',
                      legs='#443F4C', shoes='#A4533D', width=1.12, stature=0.075, prop='backpack', bag='#7A4A78', straps='#4E2F50',
                      shoulders=1.07, look=dict(iris='#4C7F8C', freckles=True, jaw=1.06, nose=1.15, brows=1.15)),
    'student-4': dict(style='ponytail', hair_color='#53362A', skin='golden', top='#B85766', legs='#34495D',
                      width=0.96, stature=0.035, prop='backpack', bag='#E2B04A', straps='#F6DFA5',
                      part=0.7, look=dict(iris='#6E5A2A', lashes=True, jaw=0.94, nose=0.85, arch=0.004, brows=0.9)),
    'grandma-1': dict(style='bun', hair_color='#D5D0C8', glasses=True, top='#A76C80', skirt='#7E4E63', scarf='#D78473', seed=4,
                      belly=0.05, look=dict(iris='#5B7F95', lines=True, lashes=True, nose=0.95, brows=0.8, jaw=0.98)),
    'grandma-2': dict(style='waves', hair_color='#BDB8AE', skin='tan', top='#526989', skirt='#354966',
                      scarf='#F4C15E', width=1.19, stature=-0.075,
                      belly=0.15, shoulders=0.93, part=-0.5, look=dict(iris='#55733F', lines=True, jaw=1.12, nose=1.1, brows=0.85, mouth=1.1)),
    'grandma-3': dict(style='bob', hair_color='#CFD0CB', skin='rosy', glasses=True, top='#648653', skirt='#493E36',
                      scarf='#EBD7AE', width=0.94, stature=-0.04,
                      part=0.6, shoulders=0.95, look=dict(iris='#7A5B38', lines=True, lashes=True, eye=0.95, jaw=1.02, brows=0.8, mouth=0.92)),
    'grandma-4': dict(style='curly', hair_color='#D5D0C8', skin='brown', top='#B65A43', skirt='#694051',
                      scarf='#86BBB1', width=1.09, stature=0.025,
                      belly=0.1, look=dict(lines=True, jaw=1.08, nose=1.15, brows=0.9, arch=0.005, mouth=1.15)),
    'office-1': dict(style='short', hair_color='#4A362B', top='#667B79', legs='#394B50', scarf='#BD6554', prop='briefcase', seed=5,
                     part=-0.8, shoulders=1.05, look=dict(iris='#4C7F8C', jaw=1.0, eye=0.95, nose=1.05, mouth=0.95)),
    'office-2': dict(style='long', hair_color='#8B4229', skin='rosy', top='#454B69', skirt='#454B69',
                     scarf='#E9C779', width=0.92, stature=0.035, prop='briefcase',
                     part=0.7, look=dict(iris='#4F7A4A', lashes=True, jaw=0.92, nose=0.82, brows=0.85, arch=0.005)),
    'office-3': dict(style='bald', skin='brown', glasses=True, moustache='#35251E', top='#43536A', legs='#2F394A',
                     scarf='#91C1BE', width=1.2, stature=0.08, prop='briefcase',
                     belly=0.12, look=dict(jaw=1.1, nose=1.25, brows=1.2, eye=0.95)),
    'office-4': dict(style='bob', hair_color='#312425', skin='golden', top='#B18B67', legs='#483942',
                     scarf='#5A395A', width=1.06, stature=-0.035, prop='briefcase',
                     part=-0.6, look=dict(lashes=True, eye=0.98, jaw=1.03, nose=0.95, mouth=0.9)),
    'gourmet-1': dict(style='short', hair_color='#5E4030', moustache='#6B4936', hat_kind='tall', hat_color='#393B37',
                      top='#718E65', width=1.2, seed=6,
                      belly=0.22, shoulders=0.94, look=dict(iris='#55733F', jaw=1.14, nose=1.3, brows=1.15)),
    'gourmet-2': dict(style='long', hair_color='#2A201D', skin='golden', hat_kind='tall', hat_color='#6E3045',
                      hat_band='#E5B651', top='#A8485C', skirt='#6E3045', scarf='#F1D27A', width=0.94, stature=0.0,
                      look=dict(iris='#6E5A2A', lashes=True, jaw=0.93, nose=0.9, brows=0.8, arch=0.007, mouth=0.9)),
    'gourmet-3': dict(style='short', hair_color='#E4E1D8', skin='brown', glasses=True, hat_kind='tall', hat_color='#5A3A26',
                      hat_band='#E9DCC0', top='#C9A06A', legs='#4B372B', scarf='#2F5D62', width=1.0, stature=0.0,
                      look=dict(lines=True, jaw=0.98, nose=1.1, brows=1.05)),
    'gourmet-4': dict(style='waves', hair_color='#C4662E', hat_kind='tall', hat_color='#2F3F63', hat_band='#E2795F',
                      top='#3F8C93', skirt='#6E4434', width=1.18, stature=-0.06,
                      belly=0.14, look=dict(iris='#4C7F8C', lashes=True, freckles=True, jaw=1.12, mouth=1.15, brows=0.9)),
    'freelancer-1': dict(style='bob', hair_color='#2F2A28', skin='tan', top='#C99A3B', legs='#4B4F5C', prop='headphones',
                         phones=('#F4ECDB', '#E2654A'), seed=7,
                         part=0.4, look=dict(lashes=True, jaw=0.97, nose=0.9, brows=0.95)),
    'freelancer-2': dict(style='swept', hair_color='#E2B45E', top='#3F8C93', legs='#5A5148', width=1.1, stature=0.06,
                         prop='headphones', phones=('#2C2836', '#E2654A'),
                         shoulders=1.06, look=dict(iris='#4C7F8C', jaw=1.04, nose=1.1, mouth=1.1)),
    'freelancer-3': dict(style='bald', skin='brown', moustache='#B5B0A8', top='#C8674F', legs='#39404C', width=1.18,
                         prop='headphones', phones=('#F4ECDB', '#3F8C93'),
                         belly=0.18, look=dict(lines=True, jaw=1.13, nose=1.25, brows=1.15)),
    'freelancer-4': dict(style='ponytail', hair_color='#9A4C7C', skin='rosy', glasses=True, top='#5B7FA6', skirt='#37415A',
                         width=0.9, stature=-0.045, prop='headphones', phones=('#F4ECDB', '#EFB755'),
                         part=-0.7, look=dict(iris='#4F7A4A', lashes=True, freckles=True, eye=1.04, jaw=0.95, nose=0.85, brows=0.9)),
    'regular': dict(style='short', hair_color='#BDB8AE', moustache='#C9C6BF', hat_kind='flat', hat_color='#734A2F',
                    top='#3F6B5A', scarf='#C2453A', prop='newspaper', seed=8,
                    belly=0.12, look=dict(iris='#4E7484', lines=True, jaw=1.08, nose=1.3, brows=1.25)),
    'critic': dict(style='short', hair_color='#B9B4AD', glasses=True, top='#4B3A5C', legs='#2B2730', scarf='#B0392F',
                   prop='notebook', width=0.95, seed=9,
                   part=0.9, shoulders=0.96, look=dict(iris='#6B6350', lines=True, jaw=0.88, nose=1.05, eye=0.92, mouth=0.75, arch=0.008)),
    'oksana': dict(style='braid', hair_color='#C98A45', top='#5F8F62', skirt='#46688C', prop='basket', seed=10,
                   look=dict(iris='#4C7F8C', lashes=True, freckles=True, eye=1.05, jaw=1.02, nose=0.9, brows=0.9, mouth=1.1)),
    'taras': dict(style='short', hair_color='#A9A7A2', moustache='#A9A7A2', top='#F6F1E6', buttons='#B0392F',
                  collar='#B0392F', legs='#5A4636', prop='stick', seed=11,
                  part=-0.5, shoulders=1.06, look=dict(iris='#55733F', lines=True, jaw=1.05, nose=1.25, brows=1.3)),
    'cook': dict(style='short', hair_color='#5A3B28', moustache='#5A3B28', hat_kind='flat', top='#2F3B44',
                 buttons='#FFF8EB', apron='#D8D2C4', skin='tan', seed=12,
                 belly=0.08, shoulders=1.05, look=dict(jaw=1.08, nose=1.2, brows=1.2)),
    'waiter': dict(style='short', bow=True, hair_color='#3A281F', top='#865B72', apron='#F6ECDC', legs='#423B50', seed=13,
                   part=0.8, shoulders=0.97, look=dict(iris='#4F7A4A', jaw=0.93, nose=0.95, brows=0.95, mouth=1.1)),
    'assistant': dict(style='bob', rolled=True, hair_color='#593D30', hat_kind='cap', hat_color='#E9DED0', top='#D3905D',
                      apron='#F5EDDA', skin='brown', seed=14,
                      look=dict(lashes=True, freckles=True, jaw=1.0, nose=0.95, brows=0.9, mouth=1.15)),
    'helper': dict(style='short', hair_color='#2E231C', hat_kind='cap', hat_color='#2F7D4F', top='#4F6D8F',
                   apron='#B79761', legs='#27384F', seed=15,
                   shoulders=1.05, look=dict(iris='#4C7F8C', jaw=1.03, eye=0.98, nose=1.1, mouth=1.05)),
}

# A couple is one guest: the two share one foot point, shoulder to shoulder, so that they keep to
# their own cell, and at a table one bench; the first on the left (`couple()` in game.py).
COUPLES = {
    'couple-1': (dict(hair_color='#51403A', top='#629C89', legs='#4B4F5C', seed=7,
                     part=-0.6, look=dict(iris='#4C7F8C', jaw=1.02, nose=1.1)),
                 dict(style='bob', hair_color='#A75E3E', top='#CE8996', skirt='#8E5663', seed=4,
                     part=0.6, look=dict(iris='#4F7A4A', lashes=True, jaw=0.96, nose=0.88))),
    'couple-2': (dict(style='bald', skin='tan', moustache='#D5D0C8', glasses=True, top='#9A6B45', legs='#3D3A36',
                      width=1.14, stature=0.03,
                     belly=0.16, look=dict(lines=True, jaw=1.08, nose=1.25)),
                 dict(style='waves', hair_color='#D5D0C8', top='#8F7FB0', skirt='#625580', stature=-0.055,
                     look=dict(iris='#4E7484', lines=True, lashes=True, jaw=1.08))),
    'couple-3': (dict(style='puffs', hair_color='#302120', skin='deep', top='#E3AE3F', skirt='#B9822F', stature=-0.04,
                     look=dict(lashes=True, eye=1.05, mouth=1.1, nose=0.95)),
                 dict(style='long', hair_color='#2A201D', skin='golden', top='#3D5A80', legs='#E2D6BE', stature=0.07,
                     part=-0.7, look=dict(lashes=True, jaw=0.94, nose=0.88, mouth=0.95))),
    'couple-4': (dict(style='curly', hair_color='#C4662E', skin='rosy', top='#C4553F', legs='#34495D', width=0.94,
                      stature=0.085, seed=3,
                     look=dict(iris='#55733F', freckles=True, jaw=0.98, nose=1.1)),
                 dict(skin='brown', hair_color='#231A16', top='#E9DFC8', legs='#5B6E4E', width=1.2, stature=-0.04,
                     part=0.8, belly=0.1, look=dict(jaw=1.1, nose=1.15, mouth=1.1))),
}
