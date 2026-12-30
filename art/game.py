"""Render complete sheets into art/out/ for pack.py. No names means all sheets."""
import json
import math
import random
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent / 'out'
SCALE = 3
ROOM_SCALE = 2.5
LOOK_LIMIT = 6


def scale_of(name):
    if name.startswith('lane') or name in SHEETS['street']:
        return 1
    return ROOM_SCALE if name in ('room', 'room-large') else SCALE


# The packer checks this catalogue independently of the run manifest, without importing Blender.
# The four looks of every ordinary guest type, then the named people, who have one each.
LOOKS = tuple(f'{kind}-{n}' for kind in ('student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer') for n in range(1, 5))
PEOPLE = (*LOOKS, 'lev', 'mira', 'regular', 'critic', 'oksana', 'taras', 'cook', 'waiter', 'assistant', 'helper')
STANDING = {name.removesuffix('-1'): name for name in PEOPLE if name not in ('lev', 'mira') and (name not in LOOKS or name.endswith('-1'))}
# Everyone sits to the front and works turned to the right; src/scene/motion.ts has the same table.
ONE_SIDED = ('sit', 'eat', 'pleased', 'chop', 'stir', 'wash', 'reach', 'gather', 'pour', 'write', 'clear', 'talk')
# Food can lie in the hands of these, so each frame stores the point.
HANDED = ('carry', 'haul', 'chop', 'stir', 'wash', 'reach', 'gather', 'pour')
# The way back of a `reach` and a `gather` is their way out in reverse, so only that is drawn; motion.ts plays it both ways.
CLIPS = {
    'mira': {'idle': 2, 'walk': 8, 'carry': 8, 'haul': 4, 'write': 4, 'clear': 4, 'reach': 3, 'talk': 4},
    'lev': {'idle': 2, 'walk': 8, 'carry': 8, 'haul': 4, 'chop': 6, 'stir': 6, 'wash': 6, 'reach': 3, 'gather': 3, 'pour': 2},
    'helper': {'idle': 2, 'walk': 8, 'haul': 4, 'clear': 4, 'wash': 4},
    'waiter': {'idle': 2, 'walk': 8, 'carry': 4, 'write': 4, 'reach': 3},
    'cook': {'idle': 2, 'walk': 8, 'carry': 4, 'chop': 4, 'stir': 4, 'gather': 3, 'pour': 2},
    'assistant': {'idle': 2, 'walk': 8, 'carry': 4, 'chop': 4, 'wash': 4, 'reach': 3},
}
GUESTS = (*LOOKS, 'regular', 'oksana', 'critic', 'taras')
CLIPS.update({name: {'idle': 2, 'walk': 8, 'sit': 2, 'eat': 4, 'pleased': 2} for name in GUESTS})
SEATED = ('sit', 'eat', 'pleased')
# How far a chair stands from the middle of its table, in cells; src/scene/seats.ts has the same number.
SEAT = 0.78
# How far each of a couple is from their shared foot point, on their feet and on the bench.
APART, SEATED_APART = 0.16, 0.25


def clip_of(frame):
    """The clip of a person's frame, None for the standing picture."""
    parts = frame.rsplit('-', 3)
    return parts[1] if len(parts) == 4 else None


def handed(person, frame):
    """
    Whether this frame stores the point of the hand. A guest may walk to the hatch with their ware, and a
    standing picture stands in for any of these.
    """
    clip = clip_of(frame)
    return (person == 'standing' and '-sit-' not in frame) or clip in HANDED or (clip == 'walk' and person in GUESTS)


def frames_of(person):
    yield person
    for clip, count in CLIPS.get(person, {}).items():
        # Guests wait and pay facing the room.
        directions = ('front',) if clip in ONE_SIDED or (clip == 'idle' and person in GUESTS) else ('front', 'back')
        for direction in directions:
            for i in range(count):
                if clip == 'idle' and direction == 'front' and i == 0:
                    continue  # The original frame doubles as the first idle.
                yield f'{person}-{clip}-{direction}-{i + 1:02}'


# How many steps each dish has before it is served; each has a frame of its own (art/food.py).
STAGES = {'tea': 1, 'toast': 2, 'fried-eggs': 1, 'salad': 1, 'pasta': 2, 'soup': 2, 'pancakes': 2,
          'hot-sandwich': 3, 'caprese': 1, 'bruschetta': 3, 'mushroom-pasta': 2, 'pizza': 2,
          'salad-cucumber-basil': 1, 'soup-water-milk': 2, 'toast-cheese-mozzarella': 2, 'pancakes-milk-cream': 2}
# The dishes with a picture of their own while they heat.
HEATING = ('toast', 'fried-eggs', 'pasta', 'soup', 'pancakes', 'hot-sandwich', 'bruschetta',
           'mushroom-pasta', 'pizza', 'soup-water-milk', 'toast-cheese-mozzarella', 'pancakes-milk-cream')
# Dishes that run out of their kettle or pot at the counter: those with their own words for plating (src/content/dishes.ts).
POURED = ('tea', 'soup', 'soup-water-milk')
INGREDIENTS = ('tea', 'water', 'bread', 'cheese', 'eggs', 'butter', 'tomato', 'cucumber', 'oil', 'pasta', 'carrot',
               'potato', 'broth', 'flour', 'milk', 'mozzarella', 'basil', 'mushrooms', 'cream')
ITEMS = ('breakfast-book', 'italian-book', 'containers', 'chalkboard', 'auto-stop-list', 'comfy-chairs', 'plant', 'ficus',
         'lamp', 'garland', 'family-photos', 'painting', 'record-player', 'sideboard', 'pro-knife', 'dishwasher',
         'second-burner', 'e-queue')
# Skills, what a hero is doing and the sections of the night (art/marks.py).
SKILLS = (*(f'F{n:02}' for n in range(1, 15)), *(f'D{n:02}' for n in range(1, 13)), *(f'J{n:02}' for n in range(1, 6)))
STATUSES = ('ready', 'moving', 'carrying', 'resting', 'spent', 'chop', 'board', 'wash', 'mix', 'clear', 'assemble', 'warn')
SECTIONS = ('stock', 'shop', 'menu', 'staff', 'shift', 'build', 'decor', 'skills', 'book', 'lab')
LAUNDRY_WAVES = 8
# CSS px are 48 to a side; the page never shows one larger.
ICON_SIDE = 48
SHEETS = {
    'decor': ('container', 'chalkboard', 'name-sign', 'italian-book', 'breakfast-book', 'auto-stop-list', 'e-queue', 'chair', 'comfy-chairs', 'bench', 'comfy-bench', 'plant', 'ficus', 'lamp', 'sideboard', 'record-player', 'garland', 'painting', 'family-photos', 'pro-knife', 'kettle', 'dishwasher', 'dishwasher-running', 'dishwasher-clean',
              'turbo-burner', 'flame-spreader', 'pendulum-knife', 'pedal-belt', 'drill-brush', 'double-rack',
              'fridge-door-1', 'fridge-door-2', 'fridge-door-3'),
    'food': (*(f'food-{dish}{f"-{step}" if step else ""}' for dish, stages in STAGES.items() for step in range(stages + 1)),
             # Just taken (tea in its kettle), in the iron and not ready, and burnt there. Tea does not burn.
             *(f'food-{dish}-0' for dish in STAGES),
             *(f'food-{dish}-heating' for dish in HEATING),
             *(f'food-{dish}-burnt' for dish in STAGES if dish not in ('tea', 'salad', 'caprese', 'salad-cucumber-basil'))),
    # Stacks of 1 to 6 plates and 1 to 2 cups, dirty ware on a table, the washing up, the tub with up to 3 pieces and the
    # vessels a hand pours from (art/ware.py).
    'ware': tuple(f'{state}-{name}' for state in ('clean', 'dirty')
                  for name in (*(f'plates-{n + 1}' for n in range(6)), 'cups-1', 'cups-2'))
            + ('dirty-plate', 'dirty-cup', 'work-wash-plate', 'work-wash-cup')
            + tuple(f'tub-{p}-{c}' for p in range(4) for c in range(3) if 1 <= p + c <= 3)
            + tuple(f'pour-{dish}' for dish in POURED),
    # Every mark over the furniture and the people. The game cuts tags and frames to size (art/signals.py).
    'signals': ('burner-heat-0', 'burner-heat-1', 'sink-water-0', 'sink-water-1', 'bubble-order', 'bubble-smile', 'heat-heating', 'heat-soon', 'heat-ready', 'heat-overcooking', 'heat-burnt',
                'patience-track', 'patience-track-low', 'patience-good', 'patience-fair', 'patience-low', 'progress-track', 'progress-fill',
                'tag-plain', 'tag-paid', 'tag-lost',
                'frame-pick', 'hint-arrow'),
    'stations': ('fridge', 'cutting-board', 'stove', 'stove2', 'sink', 'counter', 'pass',
                 'table-1', 'entrance', 'cash-desk', 'dry-shelf', 'drainer', 'tea-corner', 'shelf', 'rack',
                 *(f'entrance-leaf-{i}' for i in range(1, 5)), 'entrance-arm'),
    'standing': tuple(f'standing-{kind}-{direction}' for kind in STANDING for direction in ('front', 'back'))
                + tuple(f'standing-{kind}-sit-front' for kind, person in STANDING.items() if person in GUESTS),
    **{name: tuple(frames_of(name)) for name in PEOPLE},
    # The faces of the cast, for the interface: pack.py keeps this sheet away from the room's textures.
    'portraits': tuple(f'portrait-{name}' for name in PEOPLE),
    # What can be bought, stocked and cooked, and the marks of skills, heroes and sections, also for the
    # interface only (art/icons.py).
    'icons': (*(f'ingredient-{name}' for name in INGREDIENTS), *(f'item-{name}' for name in ITEMS),
              *(f'dish-{dish}' for dish in STAGES), *(f'skill-{name}' for name in SKILLS),
              *(f'status-{name}' for name in STATUSES), *(f'section-{name}' for name in SECTIONS)),
    'room': ('room',),
    'room-large': ('room-large',),
    'lane': ('lane',),
    'lane-hall': ('lane-hall',),
    'lane-terrace': ('lane-terrace',),
    # What moves on the lane, each frame in its place in the lane's picture (art/lane.py `moving_parts`).
    'street': (*(f'crown-{i}' for i in range(1, 8)), 'laundry-line', *(f'laundry-{i}' for i in range(1, LAUNDRY_WAVES + 1)),
               'smoke-1', 'smoke-2', 'smoke-3', 'glint', 'cloud', 'cat-walk', 'cat-sit', 'sparrows', 'cyclist', 'neighbour', 'shutter-closed', 'shutter-half',
               *(f'lit-{i}' for i in range(1, 7)), *(f'lamp-lit-{i}' for i in range(1, 4)), 'halo', 'raindrop', 'ripple'),
    'terrace': ('terrace', 'terrace-closed'),
}
# Extra space for the pass rail and deck rails. Keep the original anchors.
PADDING = {'pass': (10, 8, 10, 0),
           'terrace': (4, 4, 4, 0), 'terrace-closed': (4, 4, 4, 0)}


def couple(name, clip=None, direction='front', phase=0.0, apart=None):
    """
    Two people as one guest. With a clip they play it side by side; without one they pose for the portrait. On
    their feet they stand across the screen, so that both pairs of shoes stay on one line; on the bench, along
    the table.
    """
    import bpy
    from mathutils import Vector
    from people import COUPLES, couple_poses, person

    pair = bpy.data.objects.new('couple', None)
    bpy.context.collection.objects.link(pair)
    poses = couple_poses(clip, direction, phase) if clip else (None, None)
    seated = bool(clip) and poses[0]['seated']
    turn = math.radians(poses[0]['turn'] if seated else 45)
    apart = apart or (SEATED_APART if seated else APART)
    for spec, pose, side in zip(COUPLES[name], poses, (-1, 1)):
        pivot = person(**spec, pose=pose)
        pivot.parent = pair
        # Two are smaller than one, to fit a cell. On the bench they sit taller, so the arms still reach the top.
        pivot.location = (side * apart * math.cos(turn), side * apart * math.sin(turn), 0.07 if seated else 0)
        pivot.scale = (0.9 if seated else 0.84,) * 3
        # The hand with the ware is the pair's.
        if 'hand' in pivot:
            pair['hand'] = pivot.matrix_basis @ Vector(pivot['hand'])
    # A pair that only stands has the ware in the hanging outer hand.
    if 'hand' not in pair:
        pair['hand'] = pivot.matrix_basis @ Vector(pivot[near_hand(direction)])
    # The other landmarks follow the person on the right.
    for point in ('chin', 'crown'):
        pair[point] = pivot.matrix_basis @ Vector(pivot[point])
    if seated:
        cut_table()
    return pair


def near_hand(direction):
    """The hand nearer the camera, by which of a figure's hands it is (art/people.py `pose_at`)."""
    return 'left' if direction == 'back' else 'right'


def figure(name, frame=None):
    from people import CAST, COUPLES, person, pose_at

    clip, direction, phase = 'idle', 'front', 0.0
    if frame and frame != name:
        _, clip, direction, index = frame.rsplit('-', 3)
        phase = (int(index) - 1) / CLIPS[name][clip]
    if name in COUPLES:
        return couple(name, clip, direction, phase)

    # Who has no idle clip stands as built.
    pose = pose_at(clip, direction, phase, guest=name in GUESTS) if clip in CLIPS.get(name, {}) else None
    pivot = person(**CAST[name], pose=pose)
    pivot.scale = (1.05,) * 3
    if pose and pose['seated']:
        cut_table()
    return pivot


def cut_table():
    """A seated guest is drawn over the table, so whatever it hides of them is left out of the picture."""
    import bpy
    from stations import table

    before = set(bpy.data.objects)
    table()
    for obj in set(bpy.data.objects) - before:
        obj.location.y -= SEAT
        obj.is_holdout = True


def standing(frame):
    parts = frame.split('-')
    kind, direction = parts[1], parts[-1]
    if len(parts) == 4:
        person = STANDING[kind]
        return figure(person, f'{person}-sit-front-01')
    if kind == 'couple':
        return couple(STANDING[kind], 'idle', direction)
    pivot = figure(STANDING[kind])
    pivot['hand'] = pivot[near_hand(direction)]
    if direction == 'back':
        pivot.rotation_euler.z = math.radians(174)
    return pivot


def bust(name):
    """The figure of the room leaning back towards the camera, as if seen from eye height, and its picture:
    the span in units and the point in the middle. All hair and hats fit; only the chest leaves the frame."""
    import bpy
    from mathutils import Matrix, Vector
    from people import COUPLES

    # The portrait is the figure as built, in no pose of a clip.
    model = couple(name, apart=0.17) if name in COUPLES else figure(name)
    stage = bpy.data.objects.new('stage', None)
    bpy.context.collection.objects.link(stage)
    model.parent = stage
    stage.matrix_basis = Matrix.Rotation(-0.46, 4, Vector((1, 1, 0)))
    bpy.context.view_layer.update()
    # The camera of corner.shoot: right and up on the screen.
    right = Vector((1, 1, 0)).normalized()
    up = Vector((-0.5, 0.5, 0)).normalized() * 0.5 + Vector((0, 0, math.cos(math.radians(30))))
    seen = bpy.context.evaluated_depsgraph_get()
    points = []
    for skull in (obj for obj in bpy.data.objects if obj.name.startswith('head')):
        for obj in skull.children:
            solid = obj.evaluated_get(seen)
            shape = solid.to_mesh()
            points += [solid.matrix_world @ vertex.co for vertex in shape.vertices]
            solid.to_mesh_clear()
    top = max(point.dot(up) for point in points)
    chin = min((stage.matrix_basis @ model.matrix_basis @ Vector(model['chin'])).dot(up), top)
    sides = [point.dot(right) for point in points]
    # The head and a third of its height again for the collar, but never less wide than the shoulders.
    span = max((top - chin) * 1.42, max(sides) - min(sides) + 0.08, 0.76)
    middle = (max(sides) + min(sides)) / 2
    return span, right * middle + up * (top + 0.05 * span - span / 2)


def render_portrait(frame):
    import bpy
    from corner import matte, pastel, shoot

    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(3)
    span, aim = bust(frame.removeprefix('portrait-'))
    matte()
    pastel()
    side = 64 * SCALE
    path = OUT / f'{frame}@{SCALE}x.png'
    path.unlink(missing_ok=True)
    shoot(100, path.name, span, (side, side), aim, samples=64, view='Standard', exposure=0.1)
    if not path.is_file():
        raise RuntimeError(f'Missing render: {path.name}')
    return dict(size=(side, side), foot=(side // 2, side), shadow=None)


def framing():
    """The square that holds everything built so far, as the camera sees it: its side in units and its middle."""
    import bpy
    from mathutils import Vector

    # The camera of corner.shoot: right and up on the screen.
    right = Vector((1, 1, 0)).normalized()
    up = Vector((-0.5, 0.5, 0)).normalized() * 0.5 + Vector((0, 0, math.cos(math.radians(30))))
    seen = bpy.context.evaluated_depsgraph_get()
    across, high = [], []
    for obj in (obj for obj in bpy.data.objects if obj.type == 'MESH'):
        solid = obj.evaluated_get(seen)
        shape = solid.to_mesh()
        for vertex in shape.vertices:
            point = solid.matrix_world @ vertex.co
            across.append(point.dot(right))
            high.append(point.dot(up))
        solid.to_mesh_clear()
    span = max(max(across) - min(across), max(high) - min(high)) * 1.08
    return span, right * (max(across) + min(across)) / 2 + up * (max(high) + min(high)) / 2


def render_icon(frame):
    import bpy
    from corner import matte, pastel, shoot
    from icons import ICONS, ROOM_LIT

    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(3)
    ICONS[frame]()
    bpy.context.view_layer.update()
    span, aim = framing()
    matte()
    pastel()
    side = ICON_SIDE * SCALE
    path = OUT / f'{frame}@{SCALE}x.png'
    path.unlink(missing_ok=True)
    light = {} if frame in ROOM_LIT else dict(view='Standard', exposure=-0.2)
    shoot(100, path.name, span, (side, side), aim, samples=48, **light)
    if not path.is_file():
        raise RuntimeError(f'Missing render: {path.name}')
    return dict(size=(side, side), foot=(side // 2, side // 2), shadow=None)


def shoot_mask(name):
    """The same view at half the size, opaque only where the game paints the player's colours."""
    import bpy
    from rooms import TINTED

    for made in bpy.data.materials:
        if not made.node_tree:
            continue
        nodes = made.node_tree.nodes
        shown = nodes.new('ShaderNodeEmission' if made.name.startswith(TINTED) else 'ShaderNodeHoldout')
        output = next(node for node in nodes if node.type == 'OUTPUT_MATERIAL')
        made.node_tree.links.new(shown.outputs[0], output.inputs['Surface'])
    scene = bpy.context.scene
    scene.render.resolution_percentage = 50
    scene.cycles.samples, scene.cycles.use_denoising = 16, False
    scene.render.filepath = str(OUT / f'{name}-mask@{ROOM_SCALE}x.png')
    bpy.ops.render.render(write_still=True)


def render(name, model, size, origin, shadow=None, at_origin=False, **light):
    import bpy
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Vector

    from corner import matte, pastel, shoot
    from render import PX

    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(3)
    pivot = model()
    matte()
    pastel()
    left, top, right, bottom = PADDING.get(name, (0, 0, 0, 0))
    width, height = size[0] + left + right, size[1] + top + bottom
    ox, oy = origin[0] + left, origin[1] + top
    scale = scale_of(name)
    pixels = (int(width * scale), int(height * scale))
    # The origin of the grid lands on pixel (ox, oy) of the logical frame.
    path = OUT / f'{name}@{scale}x.png'
    path.unlink(missing_ok=True)
    shoot(100, path.name, width / PX, pixels, (0, 0, 0),
          ((width / 2 - ox) / width, (oy - height / 2) / width), samples=32, **light)
    if not path.is_file():
        raise RuntimeError(f'Missing render: {path.name}')
    if name in SHEETS['room'] + SHEETS['room-large']:
        shoot_mask(name)

    # Points are in untrimmed source pixels, relative to the top left.
    if pivot is not None or at_origin:
        foot = (ox * scale, oy * scale)
    else:
        foot = (pixels[0] // 2, pixels[1] - bottom * scale) if shadow else (left * scale, top * scale)
    if shadow:
        (x, y), radii = shadow
        shadow = ((x + left, y + top), radii)
    frame = dict(size=pixels, foot=foot, shadow=shadow)
    if pivot is not None:
        scene = bpy.context.scene
        for point in ('chin', 'crown', 'hand'):
            if point not in pivot:
                continue
            world = pivot.matrix_world @ Vector(pivot[point])
            pos = world_to_camera_view(scene, scene.camera, world)
            frame[point] = (round(pos.x * pixels[0], 2), round((1 - pos.y) * pixels[1], 2))
    return frame


def render_street():
    """All that moves on the lane, from one build of the district, so that it is lit and hidden as in the still picture."""
    import bpy
    from corner import matte, pastel, shoot
    from lane import ORIGIN, SIZE, moving_parts, screen
    from render import PX

    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(3)
    parts = list(moving_parts(LAUNDRY_WAVES))
    matte()
    pastel()
    scene = bpy.context.scene
    scene.render.use_border = scene.render.use_persistent_data = True
    world = [obj for obj in bpy.data.objects if obj.type == 'MESH']
    hidden = {obj for obj in world if obj.hide_render}
    ours = {obj for _, seen, _, others in parts for obj in seen if obj.name.split('.')[0] != 'crown'}
    width, height = SIZE
    frames = {}
    for i, (name, seen, cut, others) in enumerate(parts):
        for obj in world:
            obj.hide_render = obj in hidden or (obj not in seen and obj not in others and (not cut or obj in ours))
            obj.is_holdout = cut and obj not in seen
            # What only throws a shadow, and the lawn that catches it.
            lawn = obj in others and obj.data.materials[0].name == 'lawn'
            obj.is_shadow_catcher, obj.visible_camera = lawn, lawn or obj not in others
        bpy.context.view_layer.update()
        points = [screen(obj.matrix_world @ vertex.co) for obj in seen for vertex in obj.data.vertices]
        (left, right), (top, bottom) = ((min(axis), max(axis)) for axis in zip(*points))
        margin = 60 if others else 6
        scene.render.border_min_x, scene.render.border_max_x = (left - margin) / width, (right + margin) / width
        scene.render.border_min_y, scene.render.border_max_y = 1 - (bottom + margin) / height, 1 - (top - margin) / height
        path = OUT / f'{name}@1x.png'
        path.unlink(missing_ok=True)
        if i == 0:
            shoot(100, path.name, width / PX, SIZE, (0, 0, 0), ((width / 2 - ORIGIN[0]) / width, (ORIGIN[1] - height / 2) / width),
                  samples=48, exposure=0.32)
        else:
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
        if not path.is_file():
            raise RuntimeError(f'Missing render: {path.name}')
        frames[name] = dict(size=SIZE, foot=ORIGIN, shadow=None)
    return frames


def main():
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    unknown = set(wanted) - SHEETS.keys()
    if unknown:
        sys.exit(f'Unknown sheet: {", ".join(sorted(unknown))}')

    from decor import DECOR, VIVID
    from food import FOOD
    from icons import ICONS
    from lane import district, SIZE, ORIGIN
    from people import CAST, COUPLES
    from rooms import ROOMS
    from signals import SIGNALS
    from stations import STATIONS
    from ware import WARE

    rooms = set(SHEETS['terrace']) | {'room', 'room-large'}
    if (set(PEOPLE) != CAST.keys() | COUPLES.keys() or set(SHEETS['stations']) != STATIONS.keys()
            or set(SHEETS['decor']) != DECOR.keys() or set(SHEETS['food']) != FOOD.keys() or set(SHEETS['ware']) != WARE.keys()
            or set(SHEETS['signals']) != SIGNALS.keys() or set(SHEETS['icons']) != ICONS.keys()
            or rooms != ROOMS.keys()):
        sys.exit('Sheet catalogue does not match the models')
    OUT.mkdir(exist_ok=True)
    manifest = OUT / 'manifest.json'
    manifest.unlink(missing_ok=True)
    run = {}
    for sheet in wanted or SHEETS:
        if sheet == 'street':
            run[sheet] = render_street()
            continue
        frames = run[sheet] = {}
        for name in SHEETS[sheet]:
            if name in ('lane', 'lane-hall', 'lane-terrace'):
                frames[name] = render(name, lambda: district(hall=name == 'lane-hall', terrace=name == 'lane-terrace'), SIZE, ORIGIN, at_origin=True, exposure=0.32)
            elif name in STATIONS:
                model, size, origin, centre, radii = STATIONS[name]
                frames[name] = render(name, model, size, origin, radii and (centre, radii), at_origin=not radii)
            elif sheet == 'decor':
                light = dict(view='Standard', exposure=-0.2) if name in VIVID else {}
                frames[name] = render(name, *DECOR[name], at_origin=True, **light)
            elif sheet == 'food':
                # Food is the strongest accent in the room, and the room's AgX view washes it out.
                # A kettle is small beside a plate.
                shadow = ((18, 19), (8.5, 4)) if name in ('food-tea-0', 'food-tea-1') else ((18, 19.5), (15, 6.5))
                frames[name] = render(name, FOOD[name], (36, 27), (18, 18.5), shadow, view='Standard', exposure=-0.2)
            elif sheet == 'ware':
                model, size, foot, radii = WARE[name]
                frames[name] = render(name, model, size, foot, radii and (foot, radii), at_origin=True, view='Standard', exposure=-0.2)
            elif sheet == 'signals':
                frames[name] = render(name, *SIGNALS[name], at_origin=True, view='Standard', exposure=-0.2)
            elif sheet == 'portraits':
                frames[name] = render_portrait(name)
            elif sheet == 'icons':
                frames[name] = render_icon(name)
            elif sheet in PEOPLE or sheet == 'standing':
                model = (lambda: standing(name)) if sheet == 'standing' else (lambda: figure(sheet, name))
                # The chair has the shadow of whoever sits on it. One person's is narrow, or it alone widens every frame.
                wide = 21 if 'couple' in name else 18 if sheet == 'standing' else 16
                shadow = None if (sheet in PEOPLE and clip_of(name) in SEATED) or (sheet == 'standing' and '-sit-' in name) else ((32, 67.5), (wide, 4))
                frames[name] = render(name, model, (64, 72), (32, 67), shadow)
            else:
                frames[name] = render(name, *ROOMS[name])
    manifest.write_text(json.dumps(run))


if __name__ == '__main__':
    sys.path.insert(0, str(OUT.parent))
    main()
