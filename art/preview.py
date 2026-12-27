"""Review the full cast in Blender, or make contact sheets of the packed sprites at phone size:
-- phone for the cast, -- food for the dishes."""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from game import PEOPLE, OUT, SCALE, figure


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
    from pack import DEST

    # Smallest focused view of the enlarged hall, with the cast on both floor colours.
    zoom = 0.78 * 0.86
    sheet = Image.new('RGB', (667, 320), '#DED9CD')
    sheet.paste('#B59A7C', (0, 80, 667, 160))
    for index, name in enumerate(PEOPLE):
        row, column = divmod(index, 8)
        frame = json.loads((DEST / f'{name}.json').read_text())['frames'][name]
        with Image.open(DEST / f'{name}.webp') as art:
            box = frame['frame']
            piece = art.crop((box['x'], box['y'], box['x'] + box['w'], box['y'] + box['h']))
            sprite = piece.resize(tuple(round(n * zoom / SCALE) for n in piece.size), Image.Resampling.LANCZOS)
        x_offset = frame['spriteSourceSize']['x'] * zoom / SCALE
        y_offset = frame['spriteSourceSize']['y'] * zoom / SCALE
        x = round((column + 0.5) * sheet.width / 8 - frame['foot'][0] * zoom / SCALE)
        y = 66 + row * 80 - round(frame['foot'][1] * zoom / SCALE)
        sheet.paste(sprite, (x + round(x_offset), y + round(y_offset)), sprite)
    sheet.paste(ImageOps.grayscale(sheet.crop((0, 0, 667, 160))), (0, 160))
    sheet.save(OUT / 'phone.png')


def food():
    from PIL import Image, ImageOps
    from game import STAGES
    from pack import DEST

    # The smallest focused view of the enlarged hall, with a dish as large as on the pass (BistroScene).
    zoom = 0.78 * 0.86 * 0.9
    frames = json.loads((DEST / 'food.json').read_text())['frames']
    sheet = Image.new('RGB', (667, 320), '#B59A7C')
    with Image.open(DEST / 'food.webp') as art:
        for index, dish in enumerate(STAGES):
            row, column = divmod(index, 8)
            box = frames[f'food-{dish}']['frame']
            piece = art.crop((box['x'], box['y'], box['x'] + box['w'], box['y'] + box['h']))
            sprite = piece.resize(tuple(round(n * zoom / SCALE) for n in piece.size), Image.Resampling.LANCZOS)
            x = round((column + 0.5) * sheet.width / 8 - sprite.width / 2)
            sheet.paste(sprite, (x, 40 + row * 70 - sprite.height // 2), sprite)
    sheet.paste(ImageOps.grayscale(sheet.crop((0, 0, 667, 160))), (0, 160))
    sheet.save(OUT / 'food.png')


if __name__ == '__main__':
    if 'food' in sys.argv:
        food()
    elif 'phone' in sys.argv:
        phone()
    else:
        lineup()
