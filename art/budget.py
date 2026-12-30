"""Run after npm run build. Project RL's complete release from the packed trial."""
import gzip
import json
from game import GUESTS, LOOK_LIMIT
from pack import DEST, PAGE, LANE_MOTION_PIXELS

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
    # Standing figures in both directions, and a seated frame for each guest type.
    fallback = sheet('standing')
    people += fallback[0]
    rooms = sum(sheet(name)[0] + (DEST / f'{name}-mask.webp').stat().st_size
                for name in ('room', 'room-large'))
    stations, terrace = sheet('stations'), sheet('terrace')
    lane = sheets(('lane', 'lane-hall', 'lane-terrace'))
    motion = sheet('street')
    if motion[1] > LANE_MOTION_PIXELS:
        raise SystemExit('The moving sheet of the lane is over its reserve')
    # The kitchen sheets are complete. Count their packed dimensions, including padding and gaps.
    props, objects = sheets(('food', 'ware', 'decor', 'signals'))
    interface = sum(sheet(name, PAGE)[0] for name in ('icons', 'portraits', 'hud'))
    pictures = (17 * 960 * 672 + 844 * 390 * 9) * stations[0] / stations[1]
    art = people + rooms + stations[0] + terrace[0] + props + interface + pictures + lane[0] + motion[0]

    # Compressed transfer, including the atlas JSON bundled in the game. Allow 200 KB
    # for release code, 60 KB for the font and 50 bytes per future compressed frame entry.
    files = [p for p in DIST.rglob('*') if p.is_file() and p.suffix != '.webp']
    if not (DIST / 'sw.js').exists():
        raise SystemExit('Build the production game first with npm run build')
    entries = 2 * 60 + 4 * 36 + 28 * 26 + 160
    code = sum(len(gzip.compress(p.read_bytes())) for p in files) + 260_000 + 50 * entries
    cached_code = sum(p.stat().st_size for p in files) + 260_000 + 260 * entries
    # Day 1 needs both heroes, four looks each for student and grandma, the fallback,
    # the smaller room, the lane and moving sheet, the object sheets, the interface,
    # title and the first comic.
    first_pictures = (960 * 672 + 844 * 390 * 9) * stations[0] / stations[1]
    due = sum(guests[f'{kind}-{n}'][0] for kind in ('student', 'grandma') for n in range(1, 5))
    start = (code + heroes[0] + due + fallback[0] + sheet('room')[0]
             + (DEST / 'room-mask.webp').stat().st_size + stations[0] + props + interface + first_pictures
             + sheet('lane')[0] + motion[0])
    # Only the painting stays. For a style change the old canvas goes before loading
    # the source and quarter-area mask, which coexist with the new canvas during paint.
    _, area, frames = sheet('room-large')
    room = area * (room_scale * 960 / frames[0]['sourceSize']['w']) ** 2
    sources = 4 * (room + room / 4)
    # Resident looks and two more in flight.
    largest = sum(sorted((area for _, area in guests.values()), reverse=True)[:looks + 2])
    actors = heroes[1] + staff[1] + largest + fallback[1]
    # 16 menu lines and 40 tags at 2×, plus station, staff, ware and container signs.
    text = 4 * (16 * 240 * 16 + 40 * 160 * 24 + 40 * 160 * 24)
    # Only the shift HUD's two portraits and its icon strip are present in play.
    hud = sheet('hud', PAGE)[1]
    textures = 4 * (room + actors + stations[1] + terrace[1] + objects + hud + text + lane[1] + LANE_MOTION_PIXELS)
    # The lane as a resting camera has it, at most the largest canvas (BistroScene). Given back while a room loads.
    resting = 4 * 2000 * 900
    peak = max(textures + sources, textures + resting)
    textures += resting
    sound = 3 * MB
    offline = cached_code + art + sound
    print(f'{looks} looks, {room_scale}× room')
    print(f'  Lane {lane[0]/1000:.1f} KB, {4*lane[1]/MB:.2f} MB + {4*LANE_MOTION_PIXELS/MB:.2f} MB reserved for motion, whose sheet is {motion[0]/1000:.1f} KB and {4*motion[1]/MB:.2f} MB')
    print(f'  Start {start/MB:.2f}/5 MB, art {art/MB:.2f}/9 MB, offline {offline/MB:.2f}/15 MB'
          f' (+{offline/MB:.2f} MB for an equally sized previous version)')
    print(f'  Textures {textures/MB:.2f}/96 MB, peak on style change {peak/MB:.2f}/96 MB')
    print(f'  Freed after paint: {sources/MB:.2f} MB (source and mask)')
    print('  Sound allowance 3/3 MB, decoded 8 + 4 + 20 = 32/32 MB')
    return lane[0] <= 250_000 and start <= 5 * MB and art <= 9 * MB and offline <= 15 * MB and peak <= 96 * MB


if __name__ == '__main__':
    if not project(LOOK_LIMIT, 2.5):
        raise SystemExit('Projection exceeds a release limit')
