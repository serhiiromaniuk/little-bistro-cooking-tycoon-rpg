"""Lays a soft contact shadow under each 4x render and writes the 1x and 2x sprites."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).parent
SPRITES = ROOT.parent / 'src' / 'scene' / 'art'
SHADOW = (0x41, 0x35, 0x2B)
# id: frame size, then the shadow's centre and radii, in 1x pixels
FRAMES = {
    'table-1': ((96, 76), (51, 61), (27, 10)),
    'stove': ((96, 76), (51, 61.5), (33, 11)),
    'lev': ((48, 54), (26, 50.5), (15, 4)),
}

SPRITES.mkdir(exist_ok=True)
for name, ((width, height), (x, y), (rx, ry)) in FRAMES.items():
    render = Image.open(ROOT / 'out' / f'{name}@4x.png').convert('RGBA')
    assert render.size == (width * 4, height * 4), name
    alpha = Image.new('L', render.size, 0)
    ImageDraw.Draw(alpha).ellipse([(x - rx) * 4, (y - ry) * 4, (x + rx) * 4, (y + ry) * 4], fill=64)
    shadow = Image.new('RGBA', render.size, SHADOW + (0,))
    shadow.putalpha(alpha.filter(ImageFilter.GaussianBlur(8)))
    sprite = Image.alpha_composite(shadow, render)
    for scale in (1, 2):
        sprite.resize((width * scale, height * scale), Image.LANCZOS).save(
            SPRITES / f'{name}@{scale}x.png', optimize=True)
