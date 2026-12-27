"""Review the full cast in Blender, or look at the packed sprites at the size a phone shows them:
-- phone for the cast, -- food for the dishes, -- sheets for every frame of every sheet (art/out/contact/)."""
import json
import math
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from game import ICON_SIDE, PEOPLE, OUT, ROOM_SCALE, SCALE, figure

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
    from pack import PAGE_SHEETS, ROOMS

    if sheet in PAGE_SHEETS:
        return ICON / (ICON_SIDE * SCALE) if sheet == 'icons' else PORTRAIT / (64 * SCALE)
    return ZOOM * (LYING if sheet == 'food' else 1) / (ROOM_SCALE if sheet in ROOMS else SCALE)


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
        row, column = divmod(index, 8)
        pivot = figure(name)
        # Along the screen's own right and down, so the rows lie flat in the picture.
        across, down = (column - 3.5) * 0.92, row * 2.9 - 1.45
        pivot.location = (3 + (across + down) / math.sqrt(2), 3 + (across - down) / math.sqrt(2), 0.95)
    box((3, 3, 0.9), (14, 14, 0.04), '#CFC8B8')
    matte()
    pastel()
    shoot(75, 'people.png', 7.8, (1920, 1150), samples=24)


def phone():
    from PIL import Image, ImageOps

    # The cast on both floor colours, in colour above and in grey below.
    width, height = SCREEN
    sheet = Image.new('RGB', SCREEN, FLOORS[1])
    sheet.paste(FLOORS[0], (0, height // 4, width, height // 2))
    for index, name in enumerate(PEOPLE):
        row, column = divmod(index, 8)
        frames, art = packed(name)
        sprite, left, top = restore(art, frames[name], on_screen(name))
        foot = round((column + 0.5) * width / 8), 66 + row * height // 4
        sheet.paste(sprite, (foot[0] + left, foot[1] + top), sprite)
    sheet.paste(ImageOps.grayscale(sheet.crop((0, 0, width, height // 2))), (0, height // 2))
    sheet.save(OUT / 'phone.png')


def food():
    from PIL import Image, ImageOps

    # Every dish served and after each step, on both floor colours, in colour above and in grey below.
    width, height = SCREEN
    frames, art = packed('food')
    columns = 15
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
    """Every frame of every packed sheet at the size of the game, in colour and in grey. The carry poses
    are shown a second time mirrored, as the game turns them."""
    from PIL import Image, ImageDraw, ImageFont, ImageOps
    from pack import DEST, PAGE_SHEETS

    dest = OUT / 'contact'
    dest.mkdir(parents=True, exist_ok=True)
    for old in dest.glob('*.png'):
        old.unlink()
    font = ImageFont.load_default(size=9)
    wanted, drawn = Counter(), {'colour': Counter(), 'grey': Counter()}
    pages = 0
    for sheet in sorted([*(path.stem for path in DEST.glob('*.json')), *PAGE_SHEETS]):
        frames, art = packed(sheet)
        entries = [(name, mirrored) for name in frames for mirrored in (False, True)
                   if not mirrored or '-carry-' in name]
        wanted.update((sheet, *entry) for entry in entries)
        cells = []
        for name, mirrored in entries:
            label = f'{name} (mirrored)' if mirrored else name
            cells.append((*restore(art, frames[name], on_screen(sheet), mirrored), label))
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
    print(f'{len(wanted) - mirrored} frames and {mirrored} mirrored carry poses, each once in colour '
          f'and once in grey, on {pages} pages of each in {dest}')


if __name__ == '__main__':
    views = {'phone': phone, 'food': food, 'served': served, 'sheets': contact_sheets}
    asked = [view for name, view in views.items() if name in sys.argv]
    if asked:
        OUT.mkdir(exist_ok=True)
        for view in asked:
            view()
    else:
        lineup()
