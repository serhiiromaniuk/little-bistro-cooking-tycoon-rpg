"""Run after npm run build. Project RL's complete release from the packed trial."""
import gzip
import json
from game import GUESTS
from pack import DEST, PAGE

DIST = DEST.parents[2] / 'dist'
MB = 1_000_000


def sheet(name, directory=DEST):
    data = json.loads((directory / f'{name}.json').read_text())
    width, height = data['meta']['size'].values()
    return (directory / f'{name}.webp').stat().st_size, width * height, list(data['frames'].values())


def sheets(names):
    """Bytes and pixels of these packed sheets together."""
    sizes = [sheet(name)[:2] for name in names]
    return sum(size for size, _ in sizes), sum(area for _, area in sizes)


def project(looks, room_scale):
    heroes, staff = sheets(('lev', 'mira')), sheets(('helper', 'waiter', 'cook', 'assistant'))
    guests = {name: sheet(name)[:2] for name in GUESTS}
    people = heroes[0] + staff[0] + sum(size for size, _ in guests.values())
    # A standing figure in each direction for every guest type and worker.
    fallback = sheet('standing')
    people += fallback[0]
    rooms = sum(sheet(name)[0] + (DEST / f'{name}-mask.webp').stat().st_size
                for name in ('room', 'room-large'))
    stations, terrace = sheet('stations'), sheet('terrace')
    # Four extra frames for each of two doors, the rest small overlays (steam, water, etc.).
    # 16 dishes with two stages each, ware, decor and signals.
    objects = 8 * 288 * 228 + 52 * 108 * 81 + 48 * 108 * 81 + 12 * 108 * 96 + 16 * 144 * 180 + 24 * 108 * 108
    # Project from the station WebP density. Allow 10% for padding and gaps.
    objects *= 1.1
    props = objects * stations[0] / stations[1]
    interface = sum(sheet(name, PAGE)[0] for name in ('icons', 'portraits', 'hud'))
    pictures = (17 * 960 * 672 + 844 * 390 * 9) * stations[0] / stations[1]
    art = people + rooms + stations[0] + terrace[0] + props + interface + pictures

    # Compressed transfer, including the atlas JSON bundled in the game. Allow 200 KB
    # for release code, 60 KB for the font and 50 bytes per future compressed frame entry.
    files = [p for p in DIST.rglob('*') if p.is_file() and p.suffix != '.webp']
    if not (DIST / 'sw.js').exists():
        raise SystemExit('Build the production game first with npm run build')
    entries = 2 * 60 + 4 * 36 + 28 * 26 + 160
    code = sum(len(gzip.compress(p.read_bytes())) for p in files) + 260_000 + 50 * entries
    cached_code = sum(p.stat().st_size for p in files) + 260_000 + 260 * entries
    # Day 1 needs both heroes, four looks each for student and grandma, the fallback,
    # the smaller room, the object sheets, the interface, title and the first comic.
    first_pictures = (960 * 672 + 844 * 390 * 9) * stations[0] / stations[1]
    due = sum(guests[f'{kind}-{n}'][0] for kind in ('student', 'grandma') for n in range(1, 5))
    start = (code + heroes[0] + due + fallback[0] + sheet('room')[0]
             + (DEST / 'room-mask.webp').stat().st_size + stations[0] + props + interface + first_pictures)
    # Only the painting stays. For a style change the old canvas goes before loading
    # the source and quarter-area mask, which coexist with the new canvas during paint.
    _, area, frames = sheet('room-large')
    room = area * (room_scale * 960 / frames[0]['sourceSize']['w']) ** 2
    sources = 4 * (room + room / 4)
    # Eight looks and two more in flight.
    largest = sum(sorted((area for _, area in guests.values()), reverse=True)[:looks + 2])
    actors = heroes[1] + staff[1] + largest + fallback[1]
    # 16 menu lines and 40 tags at 2×, plus station, staff, ware and container signs.
    text = 4 * (16 * 240 * 16 + 40 * 160 * 24 + 40 * 160 * 24)
    # Only the shift HUD's two portraits and its icon strip are present in play.
    hud = sheet('hud', PAGE)[1]
    textures = 4 * (room + actors + stations[1] + terrace[1] + objects + hud + text)
    peak = textures + sources
    sound = 3 * MB
    offline = cached_code + art + sound
    print(f'{looks} looks, {room_scale}× room')
    print(f'  Start {start/MB:.2f}/5 MB, art {art/MB:.2f}/9 MB, offline {offline/MB:.2f}/15 MB'
          f' (+{offline/MB:.2f} MB for an equally sized previous version)')
    print(f'  Textures {textures/MB:.2f}/96 MB, peak on style change {peak/MB:.2f}/96 MB')
    print(f'  Freed after paint: {sources/MB:.2f} MB (source and mask)')
    print('  Sound allowance 3/3 MB, decoded 8 + 4 + 20 = 32/32 MB')
    return start <= 5 * MB and art <= 9 * MB and offline <= 15 * MB and peak <= 96 * MB


if __name__ == '__main__':
    if not project(8, 2.5):
        raise SystemExit('Projection exceeds a release limit')
