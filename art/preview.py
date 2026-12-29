"""Review the full cast in Blender, or look at the packed sprites at the size a phone shows them:
-- phone for the cast, -- food for the dishes, -- sheets for every frame of every sheet (art/out/contact/),
-- stages for every dish on its way, one row a dish, in colour and grey (art/out/stages.png),
-- page for the title, the app icons and the comics (art/out/contact/page-*.png)."""
import json
import math
import os
import subprocess
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from game import ICON_SIDE, PEOPLE, OUT, SCALE, figure, scale_of

# CSS px for one unit of the world in the smallest focused view of the enlarged hall, at 667×320.
ZOOM = 0.78 * 0.86
# A dish on the pass or a table is smaller than its frame (FOOD.lying in BistroScene).
LYING = 0.9
# CSS px of a portrait's side in the smallest HUD (--portrait in main.css).
PORTRAIT = 32
# And of an icon in an order, the smallest place it is shown (.ticket-text > .icon).
ICON = 26
SCREEN = (667, 320)
# The hall's boards and the kitchen's floor.
FLOORS = ('#B59A7C', '#DED9CD')


def packed(sheet):
    """A packed sheet as the game reads it: its frames and its picture."""
    from PIL import Image
    from pack import home

    frames = json.loads((home(sheet) / f'{sheet}.json').read_text())['frames']
    with Image.open(home(sheet) / f'{sheet}.webp') as art:
        return frames, art.convert('RGBA')


def on_screen(sheet):
    """CSS px for one pixel of this sheet."""
    from pack import PAGE_SHEETS

    if sheet in PAGE_SHEETS:
        return ICON / (ICON_SIDE * SCALE) if sheet == 'icons' else PORTRAIT / (64 * SCALE)
    return ZOOM * (LYING if sheet == 'food' else 1) / scale_of(sheet)


def restore(art, frame, scale, mirrored=False):
    """A frame at this scale, and where its top left corner lies from its foot, with the trim put back."""
    from PIL import Image, ImageOps

    box, trim = frame['frame'], frame['spriteSourceSize']
    piece = art.crop((box['x'], box['y'], box['x'] + box['w'], box['y'] + box['h']))
    piece = piece.resize(tuple(max(1, round(n * scale)) for n in piece.size), Image.Resampling.LANCZOS)
    left, top = ((trim[axis] - foot) * scale for axis, foot in zip('xy', frame['foot']))
    if mirrored:
        piece, left = ImageOps.mirror(piece), -left - piece.width
    return piece, round(left), round(top)


def lineup():
    import bpy
    from corner import matte, pastel, shoot
    from render import box

    bpy.ops.wm.read_factory_settings(use_empty=True)
    for index, name in enumerate(PEOPLE):
        row, column = divmod(index, 12)
        pivot = figure(name)
        # Along the screen's own right and down, so the rows lie flat in the picture.
        across, down = (column - 5.5) * 0.92, (row - 1) * 2.35
        pivot.location = (3 + (across + down) / math.sqrt(2), 3 + (across - down) / math.sqrt(2), 0.95)
    box((3, 3, 0.9), (14, 14, 0.04), '#CFC8B8')
    matte()
    pastel()
    shoot(75, 'people.png', 11.6, (2560, 1550), samples=24)


def phone():
    from PIL import Image, ImageOps

    # The whole cast in grey on both floor colours, and in colour: three types of four looks to a row,
    # the named people in the last one.
    width, height = SCREEN
    columns, band = 12, height // 4
    sheet = Image.new('RGB', (width, 3 * band), FLOORS[0])
    for index, name in enumerate(PEOPLE):
        row, column = divmod(index, columns)
        if row == 1 and not column:
            sheet.paste(FLOORS[1], (0, band, width, 2 * band))
        frames, art = packed(name)
        sprite, left, top = restore(art, frames[name], on_screen(name))
        foot = round((column + 0.5) * width / columns), 66 + row * band
        sheet.paste(sprite, (foot[0] + left, foot[1] + top), sprite)
    for picture, name in ((sheet, 'phone-colour'), (ImageOps.grayscale(sheet), 'phone')):
        page = Image.new(picture.mode, SCREEN, '#808080')
        page.paste(picture, (0, (height - picture.height) // 2))
        page.save(OUT / f'{name}.png')


def food():
    from PIL import Image, ImageOps

    # Every dish served and after each step, on both floor colours, in colour above and in grey below.
    width, height = SCREEN
    frames, art = packed('food')
    columns = 25
    if len(frames) > 3 * columns:
        raise ValueError(f'No room for {len(frames)} dishes in the food view')
    sheet = Image.new('RGB', SCREEN, FLOORS[0])
    sheet.paste(FLOORS[1], (0, height // 4, width, height // 2))
    for floor in range(len(FLOORS)):
        for index, frame in enumerate(frames.values()):
            row, column = divmod(index, columns)
            sprite = restore(art, frame, on_screen('food'))[0]
            x = round((column + 0.5) * width / columns - sprite.width / 2)
            y = floor * height // 4 + 16 + row * 24 - sprite.height // 2
            sheet.paste(sprite, (x, y), sprite)
    sheet.paste(ImageOps.grayscale(sheet.crop((0, 0, width, height // 2))), (0, height // 2))
    sheet.save(OUT / 'food.png')


def stage_rows(frames):
    """All food frames once, in recipe order, including the family variants."""
    from game import HEATING, STAGES

    rows = {}
    for dish, count in STAGES.items():
        ends = [*(f'-{n}' for n in range(count))]
        if dish in HEATING:
            ends.append('-heating')
        ends.append(f'-{count}')
        if dish not in ('tea', 'salad', 'caprese', 'salad-cucumber-basil'):
            ends.append('-burnt')
        ends.append('')
        rows[dish] = [f'food-{dish}{end}' for end in ends]
    wanted = Counter(name for row in rows.values() for name in row)
    packed_frames = Counter(frames.keys())
    if wanted != packed_frames:
        raise ValueError(f'Stage sheet differs from packed food: missing {list(wanted - packed_frames)}, '
                         f'unshown {list(packed_frames - wanted)}')
    return rows


def stages():
    """One row a dish: the tray, each step, served and burnt, at game size, and again in grey."""
    from PIL import Image, ImageDraw, ImageFont, ImageOps
    frames, art = packed('food')
    rows = stage_rows(frames)
    font = ImageFont.load_default(size=11)
    wide, high, label = 112, 84, 130
    sheet = Image.new('RGB', (label + wide * max(map(len, rows.values())), high * len(rows)), FLOORS[0])
    draw = ImageDraw.Draw(sheet)
    for row, (dish, shown) in enumerate(rows.items()):
        y = row * high
        draw.rectangle((0, y, sheet.width, y + high - 1), fill=FLOORS[row % 2])
        draw.text((6, y + high // 2), dish, font=font, fill='#1F1712', anchor='lm')
        for column, name in enumerate(shown):
            sprite = restore(art, frames[name], on_screen('food'))[0]
            x = label + column * wide + wide // 2
            sheet.paste(sprite, (x - sprite.width // 2, y + (high - 10 - sprite.height) // 2), sprite)
            draw.text((x, y + high - 2), name.removeprefix(f'food-{dish}') or 'served', font=font, fill='#1F1712', anchor='mb')
    both = Image.new('RGB', (sheet.width * 2, sheet.height))
    both.paste(sheet, (0, 0))
    both.paste(ImageOps.grayscale(sheet), (sheet.width, 0))
    both.save(OUT / 'stages.png')


def served():
    """Served dishes at the actual tag and table sizes, on both surfaces in grey."""
    from PIL import Image, ImageDraw, ImageFont, ImageOps
    from game import STAGES

    frames, art = packed('food')
    sheet = Image.new('RGB', SCREEN, FLOORS[0])
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=9)
    for index, name in enumerate(STAGES):
        row, column = divmod(index, 4)
        x, y = column * 166, row * 78
        draw.text((x + 4, y + 2), name, font=font, fill='#1F1712')
        for side, factor in enumerate((0.75, LYING)):
            bg = FLOORS[side]
            draw.rectangle((x + 4 + side * 72, y + 16, x + 70 + side * 72, y + 70), fill=bg)
            sprite = restore(art, frames[f'food-{name}'], ZOOM * factor / SCALE)[0]
            sheet.paste(sprite, (x + 37 + side * 72 - sprite.width // 2, y + 43 - sprite.height // 2), sprite)
    ImageOps.grayscale(sheet).save(OUT / 'served-grey.png')


# CSS px on the smallest phone: the title has 5 of the card's 11 shares beside a 1rem gap, inside the screen's
# padding (.title-card); a comic panel takes what the 13rem column of words leaves (.comic).
TITLE_BOX = ((SCREEN[0] - 24 - 16) * 5 / 11, SCREEN[1] - 24)
COMIC_WIDTH = SCREEN[0] - 16 - 12 - 13 * 16
# file: CSS px of its side on a home screen (60 pt on iOS, 48 dp on Android), and the launcher's cut.
LAUNCHERS = {'apple-touch-icon.png': (60, 'rounded'), 'icon-192.png': (48, 'as is'), 'icon-512.png': (96, 'as is'),
             'icon-maskable-512.png': (48, 'circle')}


def both(image, name):
    """A page of the screen's size or taller, saved in colour and in grey."""
    from PIL import ImageOps

    dest = OUT / 'contact'
    dest.mkdir(parents=True, exist_ok=True)
    image.save(dest / f'{name}.png')
    ImageOps.grayscale(image).save(dest / f'{name}-grey.png')


def title_page():
    from PIL import Image
    from pack import TITLE

    with Image.open(TITLE) as art:
        art = art.convert('RGBA')
    art.thumbnail(TITLE_BOX, Image.Resampling.LANCZOS)
    page = Image.new('RGB', SCREEN, '#F4EAD8')
    page.paste(art, ((SCREEN[0] - art.width) // 2, (SCREEN[1] - art.height) // 2), art)
    both(page, 'page-title')


def icon_page():
    """Each icon as a launcher cuts it, on a light and on a dark home screen."""
    from PIL import Image, ImageDraw, ImageFont
    from pack import PUBLIC

    font = ImageFont.load_default(size=9)
    page = Image.new('RGB', SCREEN, '#E8E4DC')
    draw = ImageDraw.Draw(page)
    draw.rectangle((0, SCREEN[1] // 2, *SCREEN), fill='#1F2A33')
    for index, (file, (side, cut)) in enumerate(LAUNCHERS.items()):
        with Image.open(PUBLIC / file) as icon:
            icon = icon.convert('RGBA').resize((side, side), Image.Resampling.LANCZOS)
        if cut != 'as is':
            mask = Image.new('L', (side * 4, side * 4))
            # A maskable icon is cut to the middle 80%, then fills the same place.
            if cut == 'circle':
                edge = round(side / 10)
                icon = icon.crop((edge, edge, side - edge, side - edge)).resize((side, side), Image.Resampling.LANCZOS)
                ImageDraw.Draw(mask).ellipse((0, 0, side * 4 - 1, side * 4 - 1), fill=255)
            else:
                ImageDraw.Draw(mask).rounded_rectangle((0, 0, side * 4 - 1, side * 4 - 1), side * 0.9, fill=255)
            icon.putalpha(mask.resize((side, side), Image.Resampling.LANCZOS))
        x = round((index + 0.5) * SCREEN[0] / len(LAUNCHERS))
        for half, ink in enumerate(('#1F1712', '#F4EAD8')):
            y = half * SCREEN[1] // 2 + 72
            page.paste(icon, (x - side // 2, y - side // 2), icon)
            draw.text((x, y + 54), f'{file} {side}px, {cut}', font=font, fill=ink, anchor='ma')
    both(page, 'page-icons')


def strips():
    """The comic strips as the game reads them, so the preview letters what the page letters."""
    script = "import('./src/content/comics.ts').then(m => console.log(JSON.stringify(m.strips)))"
    run = subprocess.run(['node', '-e', script], cwd=OUT.parents[1], capture_output=True, text=True, check=True)
    return json.loads(run.stdout)


def serif(size, words):
    """The bold serif an Android phone shows for the page's Georgia, which it lacks; it is the wider one."""
    from PIL import ImageFont

    # Noto Serif has no arrow; a phone takes it from another font.
    return ImageFont.truetype('DejaVuSerif-Bold.ttf' if '→' in words else 'NotoSerif-Bold.ttf', size)


def comic_panel(panel):
    """One panel at its size on the smallest phone, with the live lettering over it (Comic.css)."""
    from PIL import Image, ImageDraw
    from pack import PAGE

    zoom = 3
    with Image.open(PAGE / panel['picture']) as art:
        picture = art.convert('RGB').resize((COMIC_WIDTH * zoom, COMIC_WIDTH * zoom * 7 // 10), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(picture)
    for words in panel.get('lettering', ()):
        caption = words.get('caption', False)
        font = serif(round(picture.width * (0.04 if caption else 0.046)), words['words'])
        at = (words['x'] / 320 * picture.width, words['y'] / 224 * picture.height)
        left, top, right, bottom = draw.textbbox(at, words['words'], font=font, anchor='mm')
        if left < 0 or top < 0 or right > picture.width or bottom > picture.height:
            raise ValueError(f"Words off the panel: {panel['picture']} {words['words']}")
        if caption:
            draw.text((at[0], at[1] + 2), words['words'], font=font, fill='#3E3028', anchor='mm')
        draw.text(at, words['words'], font=font, fill='#FFFAF0' if caption else '#3E3028', anchor='mm')
    return picture.resize((COMIC_WIDTH, COMIC_WIDTH * 7 // 10), Image.Resampling.LANCZOS)


def comic_pages():
    """A page for each panel: it fills most of the smallest screen."""
    from PIL import Image, ImageDraw, ImageFont
    from pack import COMICS

    told = {strip['id']: strip['panels'] for strip in strips()}
    if {name: len(panels) for name, panels in told.items()} != COMICS:
        raise ValueError('The strips of comics.ts and pack.py differ')
    font = ImageFont.load_default(size=9)
    for strip, panels in told.items():
        for number, panel in enumerate(panels, 1):
            if panel['picture'] != f'{strip}-{number}.webp':
                raise ValueError(f"Unexpected picture: {panel['picture']}")
            art = comic_panel(panel)
            page = Image.new('RGB', SCREEN, '#172126')
            page.paste(art, (8, (SCREEN[1] - art.height) // 2))
            ImageDraw.Draw(page).text((art.width + 20, 8), f'{strip}-{number}', font=font, fill='#FFFAF0')
            both(page, f'page-{strip}-{number}')


def page_pictures():
    """The pictures of the page at the size the smallest phone shows them."""
    for old in (OUT / 'contact').glob('page-*.png'):
        old.unlink()
    title_page()
    icon_page()
    comic_pages()


def paginate(cells, font):
    """Sets (picture, left, top, label) in rows with their feet on one line, and yields pages of the
    screen's size. A picture is never shrunk: a row too tall for the screen makes its page taller."""
    gap, caption = 4, 11
    rows, row, used = [], [], gap
    for cell in cells:
        wide = max(cell[0].width, math.ceil(font.getlength(cell[3])))
        if row and used + wide + gap > SCREEN[0]:
            rows.append(row)
            row, used = [], gap
        row.append((used, wide, cell))
        used += wide + gap
    rows.append(row)

    page, y = [], 2
    for row in rows:
        above = min(top for _, _, (_, _, top, _) in row)
        below = max(top + picture.height for _, _, (picture, _, top, _) in row)
        tall = below - above + caption
        if page and y + tall > SCREEN[1]:
            yield page, max(SCREEN[1], y)
            page, y = [], 2
        page.append((y - above, y, y - above + below, row))
        y += tall + 1
    yield page, max(SCREEN[1], y)


def contact_sheets():
    """Every frame of every packed sheet at the size of the game, in colour and in grey. The poses with
    a hand point are shown a second time mirrored, as the game turns them."""
    from PIL import Image, ImageDraw, ImageFont, ImageOps
    from pack import DEST, PAGE_SHEETS

    dest = OUT / 'contact'
    dest.mkdir(parents=True, exist_ok=True)
    for old in dest.glob('*.png'):
        if not old.name.startswith('page-'):
            old.unlink()
    font = ImageFont.load_default(size=9)
    wanted, drawn = Counter(), {'colour': Counter(), 'grey': Counter()}
    pages = 0
    for sheet in sorted([*(path.stem for path in DEST.glob('*.json')), *PAGE_SHEETS]):
        frames, art = packed(sheet)
        entries = [(name, mirrored) for name in frames for mirrored in (False, True)
                   if not mirrored or 'hand' in frames[name]]
        wanted.update((sheet, *entry) for entry in entries)
        cells = []
        for name, mirrored in entries:
            label = f'{name} (mirrored)' if mirrored else name
            picture, left, top = restore(art, frames[name], on_screen(sheet), mirrored)
            if sheet == 'lane':
                # The street fills the screen. Show the centre at game scale with the room over it.
                room, floor = packed('room')
                cutaway, dx, dy = restore(floor, room['room'], on_screen('room'))
                picture.alpha_composite(cutaway, (round(220 * ZOOM) + dx, round(130 * ZOOM) + dy))
                x, y = (picture.width - SCREEN[0] + 8) // 2, (picture.height - SCREEN[1]) // 2
                picture = picture.crop((x, y, x + SCREEN[0] - 8, y + SCREEN[1]))
                left, top = left + x, top + y
            cells.append((picture, left, top, label))
        keys = iter(entries)
        for number, (page, height) in enumerate(paginate(cells, font), 1):
            image = Image.new('RGB', (SCREEN[0], height), FLOORS[0])
            draw = ImageDraw.Draw(image)
            shown = []
            for foot_y, row_top, caption_y, row in page:
                for x, wide, (picture, left, top, label) in row:
                    at = x + (wide - picture.width) // 2
                    # A short line marks the foot. A room's is the corner of its frame, mostly off the row.
                    if row_top <= foot_y <= caption_y:
                        draw.line((max(x, at - left - 4), foot_y, min(x + wide, at - left + 4), foot_y), fill='#5A4636')
                    y = foot_y + top
                    if not (0 <= at and at + picture.width <= image.width and 0 <= y and y + picture.height <= image.height):
                        raise ValueError(f'Off the page: {sheet} {label}')
                    image.paste(picture, (at, y), picture)
                    draw.text((x + wide / 2, caption_y + 1), label, font=font, fill='#1F1712', anchor='ma')
                    shown.append((sheet, *next(keys)))
            image.save(dest / f'{sheet}-{number}.png')
            drawn['colour'].update(shown)
            ImageOps.grayscale(image).save(dest / f'{sheet}-{number}-grey.png')
            drawn['grey'].update(shown)
            pages += 1
        print(f'{sheet}: {len(frames)} frames, {len(entries) - len(frames)} mirrored, {number} page(s)')
    for mode, count in drawn.items():
        if count != wanted:
            raise ValueError(f'Not every frame once in {mode}')
    mirrored = sum(key[2] for key in wanted)
    print(f'{len(wanted) - mirrored} frames and {mirrored} mirrored poses, each once in colour '
          f'and once in grey, on {pages} pages of each in {dest}')


if __name__ == '__main__':
    views = {'phone': phone, 'food': food, 'stages': stages, 'served': served, 'sheets': contact_sheets, 'page': page_pictures}
    asked = [view for name, view in views.items() if name in sys.argv]
    if asked:
        OUT.mkdir(exist_ok=True)
        for view in asked:
            view()
    else:
        lineup()
