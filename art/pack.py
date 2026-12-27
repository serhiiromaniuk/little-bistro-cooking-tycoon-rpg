"""Turns the renders of art/game.py into the game's sprites: a soft contact shadow under each station and figure,
1x and 2x PNG for those, 1x WebP for the rooms."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).parent
SPRITES = ROOT.parent / 'src' / 'scene' / 'art'
SHADOW = (0x41, 0x35, 0x2B)

SPRITES.mkdir(exist_ok=True)
for name, spec in json.loads((ROOT / 'out' / 'manifest.json').read_text()).items():
    (width, height), source = spec['size'], spec['scale']
    render = Image.open(ROOT / 'out' / f'{name}@{source}x.png').convert('RGBA')
    assert render.size == (width * source, height * source), name
    if spec['shadow'] is None:
        render.resize((width, height), Image.LANCZOS).save(SPRITES / f'{name}@1x.webp', quality=88, method=6)
        continue
    (x, y), (rx, ry) = spec['shadow']
    alpha = Image.new('L', render.size, 0)
    ImageDraw.Draw(alpha).ellipse([(x - rx) * 4, (y - ry) * 4, (x + rx) * 4, (y + ry) * 4], fill=72)
    shadow = Image.new('RGBA', render.size, SHADOW + (0,))
    shadow.putalpha(alpha.filter(ImageFilter.GaussianBlur(8)))
    sprite = Image.alpha_composite(shadow, render)
    for scale in (1, 2):
        sprite.resize((width * scale, height * scale), Image.LANCZOS).save(SPRITES / f'{name}@{scale}x.png', optimize=True)
