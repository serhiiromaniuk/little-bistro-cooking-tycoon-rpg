"""Downloads the CC0 textures of the style render from polyhaven.com into art/textures/ (not committed)."""
import json
import urllib.request
from pathlib import Path

NAMES = ['wood_table_001', 'kitchen_wood', 'dark_wood', 'painted_plaster_wall', 'marble_01', 'red_brick_03']
MAPS = {'Diffuse': 'color', 'Rough': 'rough'}
OUT = Path(__file__).parent / 'textures'


def get(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'generic-client'})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


OUT.mkdir(exist_ok=True)
for name in NAMES:
    files = json.loads(get(f'https://api.polyhaven.com/files/{name}'))
    for key, short in MAPS.items():
        path = OUT / f'{name}-{short}.jpg'
        if not path.exists():
            path.write_bytes(get(files[key]['1k']['jpg']['url']))
