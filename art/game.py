"""Renders the game's art: `blender -b -P art/game.py [-- name ...]` into art/out/, then `python3 art/pack.py`.

Rooms render at 2x, stations and people at 4x of their frame."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

from corner import matte, pastel, shoot
from people import CAST, person
from render import OUT, PX
from rooms import ROOMS
from stations import STATIONS


def couple():
    for spec, x in ((dict(CAST['freelancer'], prop=None, top='#629C89', hair_color='#51403A', skin='light', style='short'), -0.19),
                    (dict(CAST['grandma'], glasses=False, scarf=None, hair_color='#A75E3E', style='bob', top='#CE8996',
                          skirt='#8E5663'), 0.19)):
        pivot = person(**spec)
        pivot.location = (x * 0.707, x * 0.707, 0)
        pivot.scale = (0.76,) * 3


def figure(name):
    def build():
        person(**CAST[name]).scale = (0.9,) * 3
    return build


def jobs():
    for name, (model, size, origin, shadow, radii) in STATIONS.items():
        yield name, model, size, origin, (shadow, radii), 4
    for name in [*CAST, 'couple']:
        yield name, couple if name == 'couple' else figure(name), (48, 54), (24, 50), ((26, 50.5), (15, 4)), 4
    for name, (model, size, origin) in ROOMS.items():
        yield name, model, size, origin, None, 2


if __name__ == '__main__':
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    manifest = {}
    for name, model, (width, height), (ox, oy), shadow, scale in jobs():
        manifest[name] = dict(size=(width, height), shadow=shadow, scale=scale)
        if wanted and name not in wanted:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        model()
        matte()
        pastel()
        # The origin of the grid lands on pixel (ox, oy) of the frame.
        shoot(100, f'{name}@{scale}x.png', width / PX, (width * scale, height * scale), (0, 0, 0),
              ((width / 2 - ox) / width, (oy - height / 2) / width), samples=32)
    with open(os.path.join(OUT, 'manifest.json'), 'w') as file:
        json.dump(manifest, file)
