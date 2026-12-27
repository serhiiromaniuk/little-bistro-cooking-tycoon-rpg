"""A line-up of figures for review: `blender -b -P art/preview.py` writes art/out/people.png."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy

from corner import matte, pastel, shoot
from people import CAST, person
from render import OUT, box

bpy.ops.wm.read_factory_settings(use_empty=True)
for index, spec in enumerate(CAST.values()):
    row, column = divmod(index, 8)
    pivot = person(**spec)
    # Along the screen's own right and down, so the rows lie flat in the picture.
    across, down = (column - 3.5) * 0.72, row * 2.4 - 1.2
    pivot.location = (3 + (across + down) / math.sqrt(2), 3 + (across - down) / math.sqrt(2), 0.95)
    pivot.rotation_euler.z = math.radians(38)
box((3, 3, 0.9), (14, 14, 0.04), '#CFC8B8')
matte()
pastel()
shoot(75, 'people.png', 6.2, (1920, 1150))
