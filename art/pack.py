"""Pack the last successful Blender run, or with --title or --comic the pictures of art/title.py or art/comic.py.
Use --check to exercise packing and measure the sheets."""
import argparse
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

from game import LOOK_LIMIT, LOOKS, OUT, PEOPLE, ROOM_SCALE, SCALE, SHEETS, handed, scale_of

DEST = OUT.parents[1] / 'src' / 'scene' / 'art'
# The title and the icons are pictures of the page, so the game's scene never loads them.
PAGE = OUT.parents[1] / 'src' / 'ui' / 'art'
TITLE = PAGE / 'title.webp'
# Sheets the page shows as CSS backgrounds.
PAGE_SHEETS = ('portraits', 'icons')
PUBLIC = OUT.parents[1] / 'public'
# file: render, side, rounded corners. Launchers and iOS cut the other two themselves.
ICONS = {'icon-192.png': ('icon', 192, True), 'icon-512.png': ('icon', 512, True),
         'icon-maskable-512.png': ('icon-maskable', 512, False), 'apple-touch-icon.png': ('icon', 180, False)}
SHADOW = (0x41, 0x35, 0x2B)
LIMIT = 2048
GAP = 2
ROOMS = ('room', 'room-large')
# The lane's moving sheet, `street`, may grow to this and is always counted whole.
LANE_MOTION_PIXELS = 512 * 512
# Units of the frame added under a figure's, or the soft edge of its shadow is cut in a straight line.
FOOT_ROOM = 5


def home(sheet, dest=DEST):
    return PAGE if sheet in PAGE_SHEETS else dest


def rect(x, y, w, h):
    return dict(x=x, y=y, w=w, h=h)


def haze(render, radius):
    """A blur that lets no black in from the clear pixels."""
    return render.convert('RGBa').filter(ImageFilter.GaussianBlur(radius)).convert('RGBA')


def scenery(render, name):
    """A moving part of the lane, as soft and pale as the picture under it. Smoke and the cloud's shadow are only a breath."""
    if name == 'cloud':
        shade = Image.new('RGBA', render.size, '#2F3C44')
        shade.putalpha(render.getchannel('A').filter(ImageFilter.GaussianBlur(9)).point(lambda a: max(0, a - 6) * 0.24))
        return shade
    if name.startswith(('lit-', 'lamp-lit-')):
        # Lamp light, brighter towards the middle of the pane, where its bars and whatever stands before it cut it.
        shape = render.getchannel('A')
        left, top, right, bottom = shape.getbbox()
        core = Image.new('L', render.size)
        ImageDraw.Draw(core).ellipse((left, top, right, bottom), fill=255)
        light = Image.composite(Image.new('RGBA', render.size, '#FFE9A8'), Image.new('RGBA', render.size, '#F2A94E'),
                                core.filter(ImageFilter.GaussianBlur((right - left) / 4)))
        light.putalpha(shape)
        return light
    if name == 'halo':
        left, top, right, bottom = render.getchannel('A').getbbox()
        core = Image.new('L', render.size)
        ImageDraw.Draw(core).ellipse((left + (right - left) / 4, top + (bottom - top) / 4,
                                      right - (right - left) / 4, bottom - (bottom - top) / 4), fill=150)
        glow = Image.new('RGBA', render.size, '#FFB957')
        glow.putalpha(core.filter(ImageFilter.GaussianBlur((right - left) / 8)))
        return glow
    if name in ('raindrop', 'ripple'):
        pale = Image.new('RGBA', render.size, '#E2EEF4')
        pale.putalpha(render.getchannel('A').filter(ImageFilter.GaussianBlur(0.4)).point(lambda a: a * 0.85))
        return pale
    if name.startswith('smoke'):
        render = haze(render, 2.5)
        render.putalpha(render.getchannel('A').point(lambda a: max(0, a - 6) * 0.9))
        return render
    if name == 'laundry-line':
        # Noise of the lawn that caught the shadow.
        render.putalpha(render.getchannel('A').point(lambda a: max(0, a - 10) * 255 / 245))
    return haze(ImageEnhance.Color(render).enhance(0.78), 0.55)


def sprite(source, name, spec, animated=False, figure=False):
    scale = scale_of(name)
    path = source / f'{name}@{scale}x.png'
    if not path.is_file():
        raise ValueError(f'Missing render: {path.name}')
    with Image.open(path) as image:
        if image.size != tuple(spec['size']) or any(n % scale for n in image.size):
            raise ValueError(f'Wrong render size: {path.name}')
        render = image.convert('RGBA')
    if not render.getbbox():
        raise ValueError(f'Blank render: {path.name}')
    if animated or name.startswith('food-') or name in PEOPLE or name in SHEETS['terrace'] + SHEETS['ware'] + SHEETS['decor'] + SHEETS['signals']:
        left, top, right, bottom = render.getbbox()
        if not left or not top or right == render.width or bottom == render.height:
            raise ValueError(f'Clipped picture: {path.name}')
    if name in SHEETS['portraits']:
        # The chest runs off the bottom. Only a pair's shoulders may touch the sides.
        left, top, right, bottom = render.getbbox()
        if not top or bottom != render.height or (not name.startswith('portrait-couple') and (not left or right == render.width)):
            raise ValueError(f'Badly framed portrait: {path.name}')
    if name in SHEETS['icons']:
        left, top, right, bottom = render.getbbox()
        if not left or not top or right == render.width or bottom == render.height:
            raise ValueError(f'Clipped picture: {path.name}')
    if name in SHEETS['street']:
        return scenery(render, name)
    if name == 'lane-hall':
        # A feathered crop of the same district, with the pear tree removed.
        alpha = Image.new('L', render.size)
        ImageDraw.Draw(alpha).rectangle((475, 410, 630, 530), fill=255)
        render.putalpha(alpha.filter(ImageFilter.GaussianBlur(4)))
    if name == 'lane-terrace':
        alpha = Image.new('L', render.size)
        ImageDraw.Draw(alpha).rectangle((758, 460, 1068, 607), fill=255)
        render.putalpha(alpha.filter(ImageFilter.GaussianBlur(4)))
    if figure:
        padded = Image.new('RGBA', (render.width, render.height + FOOT_ROOM * SCALE))
        padded.paste(render, (0, 0))
        render = padded
    if spec['shadow'] is None:
        return render
    (x, y), (rx, ry) = spec['shadow']
    alpha = Image.new('L', render.size)
    ImageDraw.Draw(alpha).ellipse([(x - rx) * SCALE, (y - ry) * SCALE,
                                   (x + rx) * SCALE, (y + ry) * SCALE], fill=72)
    shadow = Image.new('RGBA', render.size, SHADOW)
    alpha = alpha.filter(ImageFilter.GaussianBlur(2 * SCALE))
    if animated:
        # Drop the faintest part of the floor shadow to keep its transparent margins off the sheet.
        alpha = alpha.point(lambda a: max(0, a - 8))
    shadow.putalpha(alpha)
    picture = Image.alpha_composite(shadow, render)
    if figure and picture.getchannel('A').crop((0, picture.height - 1, picture.width, picture.height)).getextrema()[1]:
        raise ValueError(f'Cut shadow: {path.name}')
    return picture


def layout(sizes, compact, street=False):
    """Use the tightest row count for clips. Other sheets keep their near-square layout."""
    def rows(columns):
        width = height = x = row_height = 0
        points = []
        for i, (w, h) in enumerate(sizes):
            if x and (i % columns == 0 or x + w > row_width):
                height += row_height + GAP
                x = row_height = 0
            points.append((x, height))
            width = max(width, x + w)
            row_height = max(row_height, h)
            x += w + GAP
        return width, height + row_height, points

    row_width = min(LIMIT, math.ceil(math.sqrt(sum((w + GAP) * (h + GAP) for w, h in sizes))))
    if street:
        options = []
        for row_width in range(max(w for w, _ in sizes), 513):
            option = rows(len(sizes))
            if max(option[:2]) <= 512:
                options.append(option)
        if not options:
            raise ValueError('The moving sheet is over 512×512')
        return min(options, key=lambda option: (option[0] * option[1], max(option[:2])))
    if not compact:
        return rows(len(sizes))
    row_width = LIMIT
    options = (rows(n) for n in range(1, len(sizes) + 1))
    return min((option for option in options if option[1] <= LIMIT),
               key=lambda option: (option[0] * option[1], max(option[:2])),
               default=rows(len(sizes)))


def atlas(source, sheet, specs):
    # The full logical frame still defines the origin, including on trimmed animation frames.
    images = {}
    frames = {}
    figure = sheet in PEOPLE or sheet == 'standing'
    animated = figure and len(specs) > 1
    for name in SHEETS[sheet]:
        spec = specs[name]
        image = sprite(source, name, spec, animated, figure)
        width, height = image.size
        # A wide, airy piece like the garland is mostly empty, and the game cuts panels from edge to edge.
        # The game reads the top of a figure's trim to hang its marks just above it.
        trim = sheet in ROOMS or sheet in ('decor', 'signals', 'stations', 'food', 'ware', 'terrace') or figure or sheet in ('lane-hall', 'lane-terrace', 'street')
        left, top, right, bottom = image.getbbox() if trim else (0, 0, width, height)
        if sheet in ROOMS:  # even, for the mask at half the size
            left, top, right, bottom = left // 2 * 2, top // 2 * 2, (right + 1) // 2 * 2, (bottom + 1) // 2 * 2
        images[name] = image.crop((left, top, right, bottom))
        frame = frames[name] = dict(rotated=False, trimmed=trim,
                                    sourceSize=dict(w=width, h=height),
                                    spriteSourceSize=rect(left, top, right - left, bottom - top),
                                    foot=spec['foot'])
        if figure:
            frame.update(chin=spec['chin'], crown=spec['crown'])
            if 'hand' in spec:
                frame['hand'] = spec['hand']

    # Stations differ in height, and tallest first leaves the least air in their rows.
    order = sorted(images, key=lambda name: -images[name].height) if sheet in ('stations', 'street') else list(images)
    width, height, points = layout([images[name].size for name in order], animated, sheet == 'street')
    for name, (x, y) in zip(order, points):
        image = images[name]
        frames[name]['frame'] = rect(x, y, *image.size)
    if sheet == 'street' and max(width, height) > 512:
        raise ValueError(f'The moving sheet is over 512×512: {width}×{height}')
    if height > LIMIT or (width > LIMIT and sheet not in ROOMS):
        raise ValueError(f'{sheet} exceeds the texture limit: {width}×{height}')
    page = Image.new('RGBA', (width, height))
    for name, image in images.items():
        box = frames[name]['frame']
        page.paste(image, (box['x'], box['y']))
    return page, dict(frames=frames, meta=dict(image=f'{sheet}.webp', size=dict(w=width, h=height), scale='1'))


def tint_mask(source, room, data):
    """Where the game paints the player's colours: the room's crop at half the size, all in the alpha."""
    box = data['frames'][room]['spriteSourceSize']
    with Image.open(source / f'{room}-mask@{ROOM_SCALE}x.png') as image:
        alpha = image.convert('RGBA').getchannel('A')
    if [2 * n for n in alpha.size] != list(data['frames'][room]['sourceSize'].values()):
        raise ValueError(f'Wrong mask size: {room}')
    alpha = alpha.crop([n // 2 for n in (box['x'], box['y'], box['x'] + box['w'], box['y'] + box['h'])])
    mask = Image.new('RGBA', alpha.size, 'white')
    # One pixel wider, or a pale line stays where the boards meet timber.
    mask.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
    return mask


def pack(source, dest):
    run = json.loads((source / 'manifest.json').read_text())
    if not run:
        raise ValueError('Empty render manifest')
    for sheet, frames in run.items():
        if sheet not in SHEETS:
            raise ValueError(f'Unknown sheet: {sheet}')
        if frames.keys() != set(SHEETS[sheet]):
            raise ValueError(f'Incomplete or unexpected frames: {sheet}')
    # Finish every sheet before replacing any output. Ignore everything else in out/.
    dest.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=dest) as tmp:
        staging = Path(tmp)
        for sheet, specs in run.items():
            page, data = atlas(source, sheet, specs)
            if sheet in ('lane', 'lane-hall', 'lane-terrace'):
                if sheet == 'lane' and (page.size != (1400, 800) or page.getchannel('A').getextrema() != (255, 255)):
                    raise ValueError('Expected a full 1400×800 lane')
                # A little haze keeps the wall and the sprites in front of the street.
                page = ImageEnhance.Color(page.convert('RGB') if sheet == 'lane' else page).enhance(0.78)
                page = page.filter(ImageFilter.GaussianBlur(0.55))
            page.save(staging / f'{sheet}.webp', quality=92 if sheet in ('lane', 'lane-hall', 'lane-terrace', 'street') else 85, method=6)
            if sheet in ROOMS:
                tint_mask(source, sheet, data).save(staging / f'{sheet}-mask.webp', quality=50, alpha_quality=70, method=6)
            (staging / f'{sheet}.json').write_text(json.dumps(data, separators=(',', ':')))
        for path in staging.iterdir():
            path.replace(home(path.stem, dest) / path.name)
    print(f'Packed {len(run)} sheets: {", ".join(run)}')
    if dest == DEST and set(run) & set(PAGE_SHEETS):
        pack_hud()


def pack_hud():
    """Derive the shift's small sheet from the packed page pictures."""
    images = {}
    for sheet in ('portraits', 'icons'):
        data = json.loads((PAGE / f'{sheet}.json').read_text())
        with Image.open(PAGE / f'{sheet}.webp') as source:
            for name, entry in data['frames'].items():
                if name not in ('portrait-lev', 'portrait-mira') and not name.startswith(('dish-', 'status-')):
                    continue
                box = entry['frame']
                side = 108 if name.startswith('portrait-') else 96
                images[name] = source.crop((box['x'], box['y'], box['x'] + box['w'], box['y'] + box['h'])).resize((side, side), Image.Resampling.LANCZOS)
    width, height, points = layout([image.size for image in images.values()], False)
    page = Image.new('RGBA', (width, height))
    frames = {}
    for (name, image), (x, y) in zip(images.items(), points):
        page.paste(image, (x, y))
        frames[name] = {'frame': rect(x, y, *image.size)}
    page.save(PAGE / 'hud.webp', quality=85, method=6)
    (PAGE / 'hud.json').write_text(json.dumps({'frames': frames, 'meta': {'size': {'w': width, 'h': height}}}, separators=(',', ':')))
    print(f'Packed HUD: {width}×{height}')


def pack_title():
    pictures = {}
    for name in ('title', *{render for render, _, _ in ICONS.values()}):
        with Image.open(OUT / f'{name}.png') as image:
            pictures[name] = image.convert('RGBA')
        if name != 'title' and pictures[name].getchannel('A').getextrema() != (255, 255):
            raise ValueError(f'The icon must fill its square: {name}')
    title = pictures['title']
    box = title.getbbox()
    if not box or not box[0] or not box[1] or box[2] == title.width or box[3] == title.height:
        raise ValueError('Blank or clipped picture: title')
    TITLE.parent.mkdir(exist_ok=True)
    title.crop(box).save(TITLE, quality=85, method=6)
    for file, (name, side, rounded) in ICONS.items():
        icon = pictures[name].convert('RGB').resize((side, side), Image.Resampling.LANCZOS)
        if rounded:
            corners = Image.new('L', (side * 4, side * 4))
            ImageDraw.Draw(corners).rounded_rectangle((0, 0, side * 4 - 1, side * 4 - 1), side * 0.8, fill=255)
            icon.putalpha(corners.resize((side, side), Image.Resampling.LANCZOS))
        icon.save(PUBLIC / file, optimize=True)
    print(f'Packed the title ({TITLE.stat().st_size / 1e3:.0f} KB) and {len(ICONS)} icons')


# strip id: its panels, as in src/content/comics.ts
COMICS = {'intro': 4, 'first-evening': 2, 'first-helper': 2, 'first-dish': 3, 'first-week': 3, 'first-month': 3}


def pack_comic():
    names = [f'{strip}-{i}' for strip, count in COMICS.items() for i in range(1, count + 1)]
    with TemporaryDirectory(dir=PAGE) as temp:
        for name in names:
            with Image.open(OUT / f'{name}.png') as panel:
                if panel.size != (960, 672) or panel.getchannel('A').getextrema() != (255, 255):
                    raise ValueError(f'Expected a full 960×672 panel: {name}')
                panel.convert('RGB').save(Path(temp) / f'{name}.webp', quality=85, method=6)
        for name in names:
            file = f'{name}.webp'
            (Path(temp) / file).replace(PAGE / file)
    print(f'Packed {len(names)} comic panels')


def check_packing():
    with TemporaryDirectory() as tmp:
        source, dest = Path(tmp) / 'out', Path(tmp) / 'sheets'
        source.mkdir()
        manifest = source / 'manifest.json'
        spec = dict(size=[192, 216], foot=[96, 201], chin=[96, 95], crown=[96, 44], shadow=None)

        def render(name, color):
            for frame in SHEETS[name]:
                image = Image.new('RGBA', spec['size'])
                image.paste(color, (1, 1, 191, 215))
                image.save(source / f'{frame}@3x.png')
            manifest.write_text(json.dumps({name: dict.fromkeys(SHEETS[name], spec)}))
            pack(source, dest)

        def files():
            return {p.name: p.read_bytes() for p in dest.iterdir()}

        render('mira', 'green')
        other = files()
        render('lev', 'yellow')
        original = files()
        for path in source.iterdir():
            path.unlink()
        render('lev', 'red')
        first = files()
        assert first.keys() == original.keys() == other.keys() | {'lev.json', 'lev.webp'}
        assert first['lev.webp'] != original['lev.webp']
        assert all(first[key] == other[key] for key in other)
        print('Changed sheet from empty out/ passed')

        (source / 'mira@3x.png').write_bytes(b'stale')
        render('lev', 'blue')
        changed = files()
        assert changed.keys() == first.keys()
        assert changed['lev.webp'] != first['lev.webp']
        assert all(changed[key] == other[key] for key in other)
        print('Changed sheet with stale renders passed')

        for run, error in [({'unknown': {}}, 'Unknown sheet'),
                           ({'stations': {'stove': spec}}, 'Incomplete'),
                           ({'lev': dict.fromkeys(SHEETS['lev'], spec), 'mira': dict.fromkeys(SHEETS['mira'], spec)}, 'Missing render')]:
            (source / 'mira@3x.png').unlink(missing_ok=True)
            manifest.write_text(json.dumps(run))
            try:
                pack(source, dest)
            except ValueError as exc:
                assert str(exc).startswith(error), exc
            else:
                raise AssertionError(f'Accepted {run}')
            assert files() == changed
            print(f'{error} rejected without changing sheets')


def check_sheets():
    art = TITLE.stat().st_size + sum((PAGE / f'{strip}-{i}.webp').stat().st_size
                                  for strip, count in COMICS.items() for i in range(1, count + 1))
    textures, room, masks = 0, 0, 0
    guest_areas = []
    for file, (_, side, _) in ICONS.items():
        with Image.open(PUBLIC / file) as icon:
            assert icon.format == 'PNG' and icon.size == (side, side), file
    for sheet, names in SHEETS.items():
        webp, metadata = home(sheet) / f'{sheet}.webp', home(sheet) / f'{sheet}.json'
        art += webp.stat().st_size + metadata.stat().st_size
        data = json.loads(metadata.read_text())
        assert data['frames'].keys() == set(names), sheet
        with Image.open(webp) as page:
            assert page.format == 'WEBP' and page.size == tuple(data['meta']['size'].values()), sheet
            assert page.height <= LIMIT and (page.width <= LIMIT or sheet in ROOMS), sheet
            pixels = page.width * page.height
        if sheet in ROOMS:
            with Image.open(DEST / f'{sheet}-mask.webp') as mask:
                assert mask.size == (page.width // 2, page.height // 2), sheet
                art += (DEST / f'{sheet}-mask.webp').stat().st_size
                masks = max(masks, mask.width * mask.height)
        if sheet in ROOMS:
            room = max(room, pixels)
        elif sheet in LOOKS or sheet in ('regular', 'critic', 'oksana', 'taras'):
            guest_areas.append(pixels)
        elif sheet == 'street':
            assert pixels <= LANE_MOTION_PIXELS, sheet
        elif sheet not in PAGE_SHEETS:
            textures += pixels
        placed = []
        for name, frame in data['frames'].items():
            box = frame['frame']
            x, y, w, h = box['x'], box['y'], box['w'], box['h']
            assert 0 <= x < x + w <= page.width and 0 <= y < y + h <= page.height, name
            trim, source = frame['spriteSourceSize'], frame['sourceSize']
            assert (w, h) == (trim['w'], trim['h']), name
            assert 0 <= trim['x'] < trim['x'] + w <= source['w'], name
            assert 0 <= trim['y'] < trim['y'] + h <= source['h'], name
            assert not frame['rotated'], name
            if not frame['trimmed']:
                assert trim == rect(0, 0, source['w'], source['h']), name
            for a, b, c, d in placed:
                assert x + w + GAP <= a or c + GAP <= x or y + h + GAP <= b or d + GAP <= y, name
            placed.append((x, y, x + w, y + h))
            fx, fy = frame['foot']
            assert 0 <= fx <= source['w'] and 0 <= fy, name
            # Wall pictures hang above their floor anchor, outside the rendered frame.
            assert fy <= source['h'] or name in ('painting', 'family-photos'), name
            if sheet in PEOPLE or sheet == 'standing':
                assert 0 < frame['crown'][1] < frame['chin'][1] < frame['foot'][1] <= frame['sourceSize']['h'], name
                if handed(sheet, name):
                    hx, hy = frame['hand']
                    assert 0 < hx < frame['sourceSize']['w'] and 0 < hy < frame['sourceSize']['h'], name
    # Guest looks and two loads in flight, plus the shift HUD and text.
    # The remaining guest atlases cannot all be resident at once (PeopleArt's cache).
    with Image.open(PAGE / 'hud.webp') as hud:
        textures += hud.width * hud.height
    text = 16 * 240 * 16 + 80 * 160 * 24
    # The lane is counted above, and here the whole sheet its moving parts may grow to.
    memory = 4 * (textures + LANE_MOTION_PIXELS + sum(sorted(guest_areas, reverse=True)[:LOOK_LIMIT + 2]) + room + text)
    peak = memory + 4 * (room + masks)
    print(f'Art (WebP + JSON): {art / 1e6:.2f} / 9 MB')
    print(f'Textures (resident sprites and painted room): {memory / 1e6:.2f} MB, repaint peak: {peak / 1e6:.2f} / 96 MB')
    if art > 9e6 or peak > 96e6:
        raise ValueError('Art budget exceeded')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--title', action='store_true')
    parser.add_argument('--comic', action='store_true')
    parser.add_argument('--hud', action='store_true')
    args = parser.parse_args()
    try:
        if args.check:
            check_packing()
            check_sheets()
        elif args.title:
            pack_title()
        elif args.comic:
            pack_comic()
        elif args.hud:
            pack_hud()
        else:
            pack(OUT, DEST)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
