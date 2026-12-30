"""The signals sheet: what the room says over the furniture and the people. Bubbles, the heat of a pan, bars of
patience and progress, the boxes of the tags, the frame of the next dish on the pass and the arrow of a hint.

Everything is an enamel plate facing the camera, measured in px of the frame from its foot: x to the right and y up.
Words, numbers and dishes are the game's. The state colours of docs/art/Style_Guide.md come out as
they are written there, and each state also has a shape of its own."""
import math

from corner import paint
from decor import facing
from render import PX, finish, linear

SLATE, PINE, BRICK = '#29343A', '#24633A', '#9C2A12'
CREAM = '#FBF8EE'
GOLD, CYAN, BLUE, GREEN, AMBER, CORAL = '#FFDF71', '#6FE0FF', '#83C9F4', '#8EDB83', '#FFC35A', '#FF7D70'
GLOW = 0.055  # with the light on such a face it adds up to one


def enamel(color):
    """Shines a little by itself and has no gloss, so that a face turned to the viewer keeps exactly this colour."""
    import bpy

    name = f'enamel {color}'
    made = bpy.data.materials.get(name)
    if made:
        return made
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    shader = made.node_tree.nodes['Principled BSDF']
    for socket, value in (('Base Color', linear(color)), ('Emission Color', linear(color)), ('Emission Strength', GLOW),
                          ('Roughness', 0.84), ('Specular IOR Level', 0)):
        shader.inputs[socket].default_value = value
    # Under its own name it is passed over by matte() and pastel(), which would shift it.
    shader.name = 'enamel'
    return made


def solid(outer, low, high, color, bevel=0.4, inner=None):
    """A plate of this outline from `low` to `high` towards the viewer, with a hole of as many corners or none."""
    import bpy

    count = len(outer)
    loops = [outer] + ([inner] if inner else [])
    corners = [(x / PX, y / PX, z / PX) for points in loops for z in (low, high) for x, y in points]
    faces = []
    for i in range(count):
        j = (i + 1) % count
        faces.append((i, j, count + j, count + i))
        if inner:
            a, b = 2 * count, 3 * count  # the hole, below and above
            faces += [(a + j, a + i, b + i, b + j), (count + i, count + j, b + j, b + i), (j, i, a + i, a + j)]
    if not inner:
        faces += [tuple(reversed(range(count))), tuple(range(count, 2 * count))]
    mesh = bpy.data.meshes.new('plate')
    mesh.from_pydata(corners, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('plate', mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, color, 0.6, 0, bevel / PX)
    return paint(obj, enamel(color))


def round_box(width, height, radius, x=0.0, y=0.0):
    points, radius = [], min(radius, width / 2 - 0.05, height / 2 - 0.05)
    for turn, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(9):
            angle = (turn + i / 8) * math.pi / 2
            points.append((x + sx * (width / 2 - radius) + math.cos(angle) * radius,
                           y + sy * (height / 2 - radius) + math.sin(angle) * radius))
    return points


def circle(radius, x=0.0, y=0.0):
    return [(x + math.cos(i * math.tau / 48) * radius, y + math.sin(i * math.tau / 48) * radius) for i in range(48)]


def bar(x0, y0, x1, y1, thick, low, high, color):
    """A straight stroke."""
    long = math.hypot(x1 - x0, y1 - y0)
    dx, dy = (y1 - y0) / long * thick / 2, (x0 - x1) / long * thick / 2
    return solid([(x0 + dx, y0 + dy), (x1 + dx, y1 + dy), (x1 - dx, y1 - dy), (x0 - dx, y0 - dy)], low, high, color, 0.3)


def rimmed(shape, size, corner, line, fill, rim):
    """A sunken field in a raised rim: the box of everything that carries words."""
    width, height = size
    field = shape(width - 2 * line, height - 2 * line, max(0.3, corner - line))
    solid(shape(width - 0.6, height - 0.6, corner), 0, 1, fill, 0)
    solid(shape(width, height, corner), 0.5, 2.4, rim, 0.35, field)


# --- bubbles

def balloon(grow):
    """A speech bubble whose tip is the foot."""
    box = round_box(31 + 2 * grow, 24 + 2 * grow, 5 + grow, 0, 20.5)
    # The corners go round from the right; the tip comes between the two lower ones.
    return box[:27] + [(-5 - grow * 0.4, 8.5 - grow), (0, 1.8 - grow * 1.8), (4 + grow * 0.4, 8.5 - grow)] + box[27:]


def bubble_order():
    solid(balloon(1.5), 0, 1.5, SLATE, 0.4)
    solid(balloon(0), 1, 3, CREAM, 0.5)
    solid(round_box(15, 18, 1.5, -4.5, 20), 2.5, 4, '#4C6F8C', 0.4)
    solid(round_box(7, 3.4, 1, -4.5, 28.4), 4, 5.4, '#C79A45', 0.4)
    for y in (24, 19.8, 15.6):
        bar(-9.5, y, 0.5, y, 1.9, 3.9, 4.6, CREAM)
    # The pencil, its point down.
    bar(12, 29, 7.4, 18.6, 4.4, 3, 5.4, '#E07A2E')
    solid([(9.5, 17.8), (5.4, 19.6), (5.3, 14)], 3, 5, SLATE, 0.3)


def bubble_smile():
    solid(circle(16, 0, 17), 0, 1.5, SLATE)
    solid(circle(14, 0, 17), 1, 3.4, GOLD, 0.9)
    for x in (-5.2, 5.2):
        solid(circle(2.3, x, 21), 3, 4.4, SLATE, 0.3)
    arc = [math.pi * (1.12 + 0.76 * i / 16) for i in range(17)]
    solid([(math.cos(a) * 9.6, 18.5 + math.sin(a) * 9.6) for a in arc]
          + [(math.cos(a) * 6.8, 18.5 + math.sin(a) * 6.8) for a in reversed(arc)], 3, 4.4, SLATE, 0.3)


# --- the pan

def heat(mark):
    def build():
        solid(circle(14.2), 0, 1, SLATE, 0)
        solid(circle(14.6), 0.5, 2.4, CREAM, 0.35, circle(13.3))
        mark()

    return build


def heating():
    solid(circle(11.8), 0.8, 2.6, BLUE, 0.6)


def soon():
    solid(circle(12.2), 0.8, 2.6, GREEN, 0.4, circle(9.2))


def ready():
    solid([(0, 9.4), (-9.4, -6.6), (9.4, -6.6)], 0.8, 3, GREEN, 0.6)


def overcooking():
    solid(round_box(16.5, 16.5, 0.8), 0.8, 3, AMBER, 0.6)


def burnt():
    for side in (-1, 1):
        bar(-7 * side, -7, 7 * side, 7, 4.6, 0.8, 3 + side * 0.05, CORAL)


# --- what moves at the sink and on the stove: soft shapes, partly seen through, two frames each

def sheer(obj, color, alpha):
    """Water, steam and flame let what is behind them show through."""
    import bpy

    name = f'sheer {color} {alpha}'
    made = bpy.data.materials.get(name)
    if not made:
        made = enamel(color).copy()
        made.name = name
        shader = made.node_tree.nodes['enamel']
        shader.inputs['Alpha'].default_value = alpha
        shader.inputs['Emission Strength'].default_value = GLOW * 4
    obj.data.materials[-1] = made
    return paint(obj, made)


def thins(t):
    return math.sin(math.pi * (0.06 + 0.9 * t))


def ribbon(x, low, high, width, sway, turn, color, alpha, z=0, profile=thins):
    """A strip that sways as it rises, as wide along its height as `profile` says."""
    left, right = [], []
    for i in range(13):
        t = i / 12
        mid = x + sway * math.sin(math.tau * (0.8 * t + turn))
        half = max(0.15, width / 2 * profile(t))
        y = low + (high - low) * t
        left.append((mid - half, y))
        right.append((mid + half, y))
    return sheer(solid(right + left[::-1], z, z + 0.6, color, 0), color, alpha)


def drop(x, y, radius, height, lean, color, alpha, z=0):
    """Round below and pointed above: a tongue of flame or a falling drop."""
    bowl = [(x + radius * math.cos(a), y + radius * math.sin(a)) for a in (math.pi + math.pi * i / 8 for i in range(9))]
    tip = [(x + radius * 0.55 + lean * 0.4, y + height * 0.5), (x + lean, y + height), (x - radius * 0.55 + lean * 0.4, y + height * 0.5)]
    return sheer(solid(bowl + tip, z, z + 0.6, color, 0), color, alpha)


# A narrow stream from the tap, a ring where it lands and drops thrown off it.
def sink_water(beat):
    poured = lambda t: 1 - 0.4 * t + 0.6 * max(0, 1 - 6 * t)
    ribbon(0, -5.5, 11, 3, 0.35, beat / 2, '#83C9F4', 0.85, profile=poured)
    ribbon(0.3, -4, 11, 0.9, 0.35, beat / 2, '#F2FBFF', 0.95, 0.7, poured)
    grow = 1.2 * beat
    ring = [(math.cos(math.tau * i / 16), math.sin(math.tau * i / 16)) for i in range(16)]
    sheer(solid([(x * (5.5 + grow), -5.5 + y * (2.4 + grow / 2)) for x, y in ring], 0, 0.5, '#DCEFF1', 0,
                [(x * (4 + grow), -5.5 + y * (1.3 + grow / 2)) for x, y in ring]), '#DCEFF1', 0.9)
    for x, y in ((-5 - beat, -2 + 2 * beat), (5, -beat)):
        drop(x, y - 1, 1.3, 3, -x / 8, '#BFE4F8', 0.95, 1)


# A ring of gas flames under the pan, steam rising past it and fat spitting at its sides.
def burner_heat(beat):
    for i, x in enumerate((-10, -5, 0, 5, 10)):
        tall = (i + beat) % 2
        y = -12.5 - 2.6 * (1 - (x / 12) ** 2)
        lean = x / 9 + (0.7 if tall else -0.4)
        drop(x, y, 2.3, 6.4 + 1.8 * tall, lean, '#F47A1F', 0.95)
        drop(x, y - 0.3, 1.2, 3.6 + tall, lean * 0.6, '#FFD75A', 1, 0.8)
        drop(x, y - 1.2, 1, 1.4, 0, '#6FB6FF', 0.9, 1.5)
    ribbon(-5 + beat, 4 + 2 * beat, 16 + beat, 3.6, 2, beat / 2, '#F4F7F5', 0.78)
    ribbon(4 - beat, 7 - beat, 17, 3, 1.8, 0.5 + beat / 2, '#F4F7F5', 0.6)
    for x, y in ((-12, 1 + 3 * beat), (12, 5 - 3 * beat)):
        drop(x, y, 0.9, 2.2, x / 20, '#FFC65C', 0.95)


# --- bars. The game shows as much of a fill as is left, from the left.

def patience_track():
    rimmed(round_box, (36, 11), 4, 1.3, SLATE, CREAM)


def patience_track_low():
    rimmed(round_box, (38, 16), 0.6, 1.8, SLATE, CORAL)
    # The warning triangle stands at the left end.
    solid([(-25, 12.4), (-36.4, -8.4), (-13.6, -8.4)], 2.4, 3.4, SLATE, 0.3)
    solid([(-25, 9.4), (-33.8, -6.8), (-16.2, -6.8)], 3, 4.6, CORAL, 0.4)
    bar(-25, 4.4, -25, -1.6, 2.6, 4.2, 5.4, SLATE)
    bar(-25, -3.2, -25, -5.6, 2.6, 4.2, 5.4, SLATE)


def fill(color, width=30, height=6):
    return lambda: solid(round_box(width, height, 1), 0, 2.6, color, 0.9)


def patience_saw():
    teeth = [(15 - 3 * i, -1.6 if i % 2 == 0 else 5) for i in range(11)]
    solid([(-15, -5), (15, -5)] + teeth, 0, 2.2, CORAL, 0.3)


def progress_track():
    rimmed(round_box, (56, 11.6), 5.6, 1.3, SLATE, CREAM)


# --- marks of a dish and of a hint

def hint_arrow():
    solid([(0, 0), (12.6, 17), (-12.6, 17)], 0, 1.4, SLATE, 0.3)
    solid([(0, 3.2), (9, 15.3), (-9, 15.3)], 1, 3, CYAN, 0.5)


def pick():
    for grow, line, low, high, shade in ((0, 5, 0, 1, SLATE), (1, 3, 0.8, 2.6, GOLD)):
        solid(round_box(37 - 2 * grow, 30 - 2 * grow, 6 - grow), low, high, shade, 0.3,
              round_box(37 - 2 * grow - 2 * line, 30 - 2 * grow - 2 * line, max(0.4, 6 - grow - line)))


def middle(width, height):
    return (width, height), (width // 2, height // 2)


MODELS = {
    **{f'burner-heat-{i}': (lambda i=i: burner_heat(i), *middle(32, 36)) for i in range(2)},
    **{f'sink-water-{i}': (lambda i=i: sink_water(i), *middle(18, 24)) for i in range(2)},
    'bubble-order': (bubble_order, (38, 38), (19, 36)),
    'bubble-smile': (bubble_smile, (36, 36), (18, 35)),
    'heat-heating': (heat(heating), *middle(32, 32)),
    'heat-soon': (heat(soon), *middle(32, 32)),
    'heat-ready': (heat(ready), *middle(32, 32)),
    'heat-overcooking': (heat(overcooking), *middle(32, 32)),
    'heat-burnt': (heat(burnt), *middle(32, 32)),
    'patience-track': (patience_track, *middle(40, 14)),
    'patience-track-low': (patience_track_low, (62, 28), (40, 15)),
    'patience-good': (fill(GREEN), *middle(32, 10)),
    'patience-fair': (fill(AMBER), *middle(32, 10)),
    'patience-low': (patience_saw, *middle(32, 14)),
    'progress-track': (progress_track, *middle(60, 16)),
    'progress-fill': (fill(GOLD, 50), *middle(52, 10)),
    'tag-plain': (lambda: rimmed(round_box, (44, 20), 5, 1.3, SLATE, CREAM), *middle(48, 24)),
    'tag-paid': (lambda: rimmed(round_box, (44, 20), 9.9, 2, PINE, GREEN), *middle(48, 24)),
    'tag-lost': (lambda: rimmed(round_box, (44, 20), 0.6, 2, BRICK, CREAM), *middle(48, 24)),
    'frame-pick': (pick, *middle(42, 34)),
    'hint-arrow': (hint_arrow, (30, 20), (15, 19)),
}
# name: builder, frame size, foot
SIGNALS = {name: (facing(lambda px, build=build: build()), size, foot) for name, (build, size, foot) in MODELS.items()}
