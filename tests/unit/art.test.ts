import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import type Phaser from 'phaser';
import { decorSpots } from '../../src/content/decor';
import { allDishes, findDish } from '../../src/content/dishes';
import { guestTypes } from '../../src/content/guests';
import { firstLook, lookOf, LOOK_LIMIT } from '../../src/content/looks';
import { view } from '../../src/scene/iso';
import { worldSize } from '../../src/scene/profile';
import { HERO_STATES, heroRoles } from '../../src/content/heroes';
import { ingredients } from '../../src/content/ingredients';
import { items } from '../../src/content/items';
import { modifications } from '../../src/content/modifications';
import { operations } from '../../src/content/operations';
import { skills } from '../../src/content/skills';
import { staff } from '../../src/content/staff';
import { wholeRoom } from '../../src/core/room';
import { sectionRow } from '../../src/core/story';
import { HANDS_LOAD, WARE_SUPPLY } from '../../src/core/state';
import { artFrame, artLoaded, artPlace, doorFrame, foodFrame, headroom, inIron, loadArt, panFrame, patienceMark, pourFrame, PeopleArt, SCALE, SIGN_EDGE, sheets, stackFrame, standing, tubFrame } from '../../src/scene/art';
import { startLayout } from '../../src/content/layout';
import icons from '../../src/ui/art/icons.json';
import portraits from '../../src/ui/art/portraits.json';
import hud from '../../src/ui/art/hud.json';

const runFile = promisify(execFile);
const guests = guestTypes.flatMap(({ id }) => [1, 2, 3, 4].map(n => lookOf(id, `g1-${n}`)));
const looks = ['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer'].flatMap(type => [1, 2, 3, 4].map(n => `${type}-${n}`));
const people = [...new Set([...Object.values(heroRoles).map(({ frame }) => frame), ...looks, ...guests, ...staff.map(({ frame }) => frame)])];
const stations = wholeRoom.entries.map(({ id }) => id);
/** The render's frame above the foot, which no hat leaves. */
const FIGURE_HIGH = 67;

describe('shift HUD sheet', () => {
  it('contains every dish, status and hero portrait without loading the full page sheets', () => {
    const wanted = [...Object.keys(icons.frames).filter(name => name.startsWith('dish-') || name.startsWith('status-')),
      ...Object.values(heroRoles).map(({ frame }) => `portrait-${frame}`)];
    expect(Object.keys(hud.frames).sort()).toEqual(wanted.sort());
    expect(hud.meta.size.w * hud.meta.size.h * 4).toBeLessThan(1_500_000);
  });
});

describe('guest looks', () => {
  it.each(['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer'] as const)('rotates all four %s looks by visit and day', type => {
    const visits = (day: number) => [9, 10, 11, 12, 13].map(n => lookOf(type, `g${day}-${n}`));
    const first = visits(12);
    expect(first.slice(0, 4).sort()).toEqual([1, 2, 3, 4].map(n => `${type}-${n}`));
    expect(first[4]).toBe(first[0]);
    expect(visits(13).slice(0, 4)).toEqual(first.slice(1));
    expect(visits(12)).toEqual(first);
    expect(firstLook(type)).toBe(`${type}-1`);
  });

  it('offsets types independently and keeps one face for the named people', () => {
    expect((['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer'] as const).map(type => lookOf(type, 'g1-1')))
      .toEqual(['student-1', 'grandma-2', 'office-3', 'couple-4', 'gourmet-1', 'freelancer-2']);
    for (const type of ['regular', 'oksana', 'taras', 'critic'] as const) {
      expect(lookOf(type, 'g12-9')).toBe(type);
      expect(firstLook(type)).toBe(type);
    }
  });
});

describe('pictures by need', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('needs only the heroes, objects, standing figures and current room for the first frame', () => {
    const keys = new Set<string>();
    const add = (key: string) => keys.add(key);
    const scene = { load: { atlas: add, image: add }, textures: { exists: (key: string) => keys.has(key) } } as unknown as Phaser.Scene;
    loadArt(scene, startLayout);
    expect([...keys]).toEqual(['lev', 'mira', 'stations', 'food', 'ware', 'decor', 'signals', 'standing', 'room', 'room-mask'].map(name => 'art-' + name));
    expect(artLoaded(scene, startLayout)).toBe(true);
    keys.delete('art-standing');
    expect(artLoaded(scene, startLayout)).toBe(false);
  });

  it('has both directions for each guest type and worker, shared between looks', () => {
    const frames = [...guestTypes.map(g => g.id), ...staff.map(w => w.frame)]
      .flatMap(type => [standing(type), standing(type, true)]);
    frames.push(...guestTypes.map(({ id }) => `standing-${id}-sit-front`));
    expect(Object.keys(sheets.get('standing')!.frames).sort()).toEqual(frames.sort());
    for (const look of guests) {
      expect(standing(look)).toBe(standing(look.replace(/-[1-4]$/, '')));
      expect(artPlace(standing(look, true))!.frame.foot).toEqual(artPlace(look)!.frame.foot);
    }
  });

  function loader() {
    const requests: Image[] = [];
    class Image {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(url: string) { this.url = url; requests.push(this); }
      url = '';
      removeAttribute() {}
    }
    vi.stubGlobal('Image', Image);
    const held = new Set<string>();
    const textures = { addAtlas: (key: string) => held.add(key), remove: (key: string) => held.delete(key) };
    const art = new PeopleArt(textures as unknown as Phaser.Textures.TextureManager);
    const order = () => requests.map(image => image.url.split('/').pop()!.split('.')[0]);
    return { art, held, requests, order };
  }

  it('starts staff, then present and expected guests, two at a time, retrying a failed sheet after five seconds', () => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const { art, requests, order } = loader();
    const sync = () => art.sync(['cook', 'waiter'], ['student-3', 'student-3'], ['grandma-1', 'student-3', 'office-2']);
    sync();
    sync();
    expect(order()).toEqual(['cook', 'waiter']);
    expect(art.picture('cook')).toBe('standing-cook-front');
    requests[1]!.onload!();
    expect(order()).toEqual(['cook', 'waiter', 'student-3']);
    requests[0]!.onload!();
    requests[2]!.onerror!();
    sync();
    expect(order()).toEqual(['cook', 'waiter', 'student-3', 'grandma-1', 'office-2']);
    expect(art.picture('student-3')).toBe('standing-student-front');
    expect(art.picture('cook')).toBe('cook');
    requests[3]!.onload!();
    requests[4]!.onload!();
    vi.spyOn(performance, 'now').mockReturnValue(4999);
    sync();
    expect(order()).toHaveLength(5);
    vi.spyOn(performance, 'now').mockReturnValue(5000);
    sync();
    expect(order()).toHaveLength(6);
    requests[5]!.onload!();
    expect(art.picture('student-3')).toBe('student-3');
    art.destroy();
    vi.restoreAllMocks();
  });

  it('reserves six places, protects shared looks and replaces only a departed look', () => {
    const { art, held, requests, order } = loader();
    const here = [...looks.slice(0, 6), looks[0]!];
    art.sync(['helper'], here, looks.slice(6));
    for (const image of requests) image.onload!();
    expect(order()).toEqual(['helper', ...looks.slice(0, 6)]);
    expect(art.picture('office-1')).toBe('standing-office-front');
    art.sync(['helper'], here.slice(1), ['office-1']);
    expect(requests).toHaveLength(7);
    art.sync(['helper'], here.slice(2), ['office-1']);
    expect(held.has('art-student-1')).toBe(true);
    expect(held.has('art-student-2')).toBe(false);
    expect(held.size).toBe(6);
    requests[7]!.onload!();
    expect(held.size).toBe(7);
    expect(art.picture('office-1')).toBe('office-1');
    art.destroy();
    expect(held.size).toBe(0);
  });

  it('projects the budget with the same look limit as the loader', async () => {
    const { stdout } = await runFile('python3', ['-c', 'from art.game import LOOK_LIMIT; print(LOOK_LIMIT)']);
    expect(Number(stdout)).toBe(LOOK_LIMIT);
  });
});

describe('rendered art', () => {
  it('provides all guest clips for all 28 looks', () => {
    const animated = [...looks, 'regular', 'oksana', 'critic', 'taras'];
    expect(animated).toHaveLength(28);
    for (const person of animated) {
      const wanted = [person, `${person}-idle-front-02`,
        ...['front', 'back'].flatMap(direction => Array.from({ length: 8 }, (_, i) => `${person}-walk-${direction}-0${i + 1}`)),
        ...([['sit', 2], ['eat', 4], ['pleased', 2]] as const).flatMap(([clip, count]) => Array.from({ length: count }, (_, i) => `${person}-${clip}-front-0${i + 1}`))];
      expect(Object.keys(sheets.get(person)!.frames).sort(), person).toEqual(wanted.sort());
      for (const frame of wanted.filter(id => id.includes('-walk-'))) expect(artPlace(frame)!.frame.hand, frame).toBeDefined();
    }
  });
  it('keeps every packed frame and trim within its sheet and source, including clips', () => {
    const ids = new Set<string>();
    for (const [sheet, data] of [...sheets, ['portraits', portraits] as const, ['icons', icons] as const]) {
      const size = (data as typeof icons).meta.size;
      for (const [id, frame] of Object.entries(data.frames)) {
        expect(ids.has(id), id).toBe(false);
        ids.add(id);
        const { frame: box, spriteSourceSize: trim, sourceSize: source, foot } = frame;
        expect(box.x, id).toBeGreaterThanOrEqual(0);
        expect(box.y, id).toBeGreaterThanOrEqual(0);
        expect(box.x + box.w, id).toBeLessThanOrEqual(size.w);
        expect(box.y + box.h, id).toBeLessThanOrEqual(size.h);
        expect([box.w, box.h], id).toEqual([trim.w, trim.h]);
        expect(trim.x, id).toBeGreaterThanOrEqual(0);
        expect(trim.y, id).toBeGreaterThanOrEqual(0);
        expect(trim.x + trim.w, id).toBeLessThanOrEqual(source.w);
        expect(trim.y + trim.h, id).toBeLessThanOrEqual(source.h);
        expect(foot[0], id).toBeGreaterThanOrEqual(0);
        expect(foot[0], id).toBeLessThanOrEqual(source.w);
        expect(foot[1], id).toBeGreaterThanOrEqual(0);
        if (!['painting', 'family-photos'].includes(id)) expect(foot[1], id).toBeLessThanOrEqual(source.h);
        if (sheet !== 'portraits' && sheet !== 'icons') expect(artPlace(id)?.sheet, id).toBe(sheet);
      }
    }
    for (const id of stations.filter(id => id.startsWith('table-'))) {
      expect(artFrame(id), id).toBe('table-1');
      expect(artPlace(id)).toEqual(artPlace('table-1'));
    }
  });
  it('centres the separate lane on the room and shares the grid origin at 1×', () => {
    const { sheet, frame } = artPlace('lane')!;
    expect(sheet).toBe('lane');
    expect(frame.sourceSize).toEqual({ w: 1400, h: 800 });
    expect(frame.foot).toEqual([
      view.offsetX + (frame.sourceSize.w - worldSize.width) / 2,
      view.offsetY + (frame.sourceSize.h - worldSize.height) / 2,
    ]);
  });

  it.each([['room', 1088], ['room-large', 1205]] as const)(
    'keeps the %s foundation and footing within its frame', (id, bottom) => {
      const { sourceSize, spriteSourceSize: trim } = artPlace(id)!.frame;
      expect(sourceSize).toEqual({ w: 2400, h: 1350 });
      expect(trim.y + trim.h).toBeGreaterThan(bottom);
      expect(trim.y + trim.h).toBeLessThan(sourceSize.h);
    });

  it('has a picture for everyone, every station, both rooms and both states of the terrace', () => {
    const wanted = [...people, ...stations, 'room', 'room-large', 'terrace', 'terrace-closed'];
    expect(wanted.filter(id => !artPlace(id))).toEqual([]);
  });

  it('has a whole portrait of everyone, apart from the sheets the room loads', () => {
    expect(Object.keys(portraits.frames).sort()).toEqual(people.map(id => `portrait-${id}`).sort());
    for (const [id, { frame, sourceSize }] of Object.entries(portraits.frames)) {
      expect(sourceSize, id).toEqual({ w: 64 * 3, h: 64 * 3 });
      expect({ w: frame.w, h: frame.h }, id).toEqual(sourceSize);
      expect(frame.x + frame.w, id).toBeLessThanOrEqual(portraits.meta.size.w);
      expect(frame.y + frame.h, id).toBeLessThanOrEqual(portraits.meta.size.h);
    }
    expect(sheets.has('portraits')).toBe(false);
    expect(people.filter(id => artPlace(`portrait-${id}`))).toEqual([]);
  });

  it('has its own icon of every ingredient, item, dish (the family variants too), skill, hero state and section', () => {
    const wanted = [...ingredients.map(({ id }) => `ingredient-${id}`), ...items.map(({ id }) => `item-${id}`), ...allDishes.map(({ id }) => `dish-${id}`),
      ...skills.map(({ id }) => `skill-${id}`), ...[...new Set([...HERO_STATES, ...operations.map(({ id, icon }) => icon ?? id)])].map(id => `status-${id}`), ...sectionRow.map(id => `section-${id}`)];
    expect(allDishes.filter(dish => dish.base)).not.toEqual([]);
    expect(Object.keys(icons.frames).sort()).toEqual(wanted.sort());
    const places = Object.values(icons.frames).map(({ frame, sourceSize }) => {
      expect(sourceSize).toEqual({ w: 48 * 3, h: 48 * 3 });
      expect({ w: frame.w, h: frame.h }).toEqual(sourceSize);
      expect(frame.x + frame.w).toBeLessThanOrEqual(icons.meta.size.w);
      expect(frame.y + frame.h).toBeLessThanOrEqual(icons.meta.size.h);
      return `${frame.x},${frame.y}`;
    });
    expect(new Set(places).size).toBe(wanted.length);
    expect(sheets.has('icons')).toBe(false);
  });

  it('has a picture of every dish as it is taken, after each step, served and burnt', () => {
    const wanted = allDishes.flatMap(({ id, steps, burns }) => [
      ...steps.map((_, done) => foodFrame(id, done + 1)),
      // In the pan, not ready and ready, and black once it is lost there.
      ...steps.includes('heat') ? (['heating', 'ready'] as const).map(stage => panFrame(id, steps.indexOf('heat'), stage)) : [],
      ...burns ? [panFrame(id, steps.indexOf('heat'), 'burnt')] : [],
    ]);
    expect(foodFrame('fried-eggs', 1)).toBe('food-fried-eggs-0');
    expect(wanted.filter(id => !artPlace(id))).toEqual([]);
    expect([...new Set(wanted)].sort()).toEqual(Object.keys(sheets.get('food')!.frames).sort());
    for (const id of wanted) expect(artPlace(id)!.frame.sourceSize, id).toEqual({ w: 36 * 3, h: 27 * 3 });
  });

  it('cuts no kitchen picture at the edge of its frame', async () => {
    // A picture that runs out of its render leaves solid pixels on the side of the frame it was cut at.
    const script = `import sys
sys.path.insert(0, 'art')
from preview import packed
cut = []
for sheet in ('food', 'ware', 'decor', 'stations'):
    frames, art = packed(sheet)
    for name, data in frames.items():
        box, trim, source = data['frame'], data['spriteSourceSize'], data['sourceSize']
        x, y, w, h = box['x'], box['y'], box['w'], box['h']
        alpha = art.crop((x, y, x + w, y + h)).getchannel('A')
        sides = ((trim['x'] == 0, (0, 0, 1, h)), (trim['y'] == 0, (0, 0, w, 1)),
                 (trim['x'] + w == source['w'], (w - 1, 0, w, h)), (trim['y'] + h == source['h'], (0, h - 1, w, h)))
        if any(at_edge and alpha.crop(side).getextrema()[1] > 64 for at_edge, side in sides):
            cut.append(name)
assert not cut, cut`;
    await expect(runFile('python3', ['-c', script])).resolves.toBeDefined();
  });

  it('includes every packed food frame in the stage review and rejects omissions', async () => {
    const script = `import sys
sys.path.insert(0, 'art')
from preview import packed, stage_rows
frames, _ = packed('food')
rows = stage_rows(frames)
assert len(rows) == 16
assert sum(map(len, rows.values())) == len(frames)
frames.pop('food-soup-water-milk-heating')
try:
    stage_rows(frames)
except ValueError as error:
    assert 'food-soup-water-milk-heating' in str(error)
else:
    raise AssertionError('missing lab frame accepted')`;
    await expect(runFile('python3', ['-c', script])).resolves.toBeDefined();
  });

  it('shows by the stage of a pan whether eggs, toast and tea are raw, ready or burnt', () => {
    const stages = ['heating', 'soon', 'ready', 'overcooking', 'burnt'] as const;
    const shown = (dishId: string, stepsDone: number) => stages.map(stage => panFrame(dishId, stepsDone, stage).replace(`food-${dishId}-`, ''));
    expect(shown('fried-eggs', 1)).toEqual(['heating', 'heating', '1', '1', 'burnt']);
    expect(shown('toast', 2)).toEqual(['heating', 'heating', '2', '2', 'burnt']);
    for (const dish of allDishes.filter(dish => dish.id !== 'tea' && dish.steps.includes('heat'))) {
      const heat = dish.steps.indexOf('heat');
      expect(shown(dish.id, heat), dish.id).toEqual(['heating', 'heating', String(heat), String(heat), 'burnt']);
    }
    // The kettle goes on as it was carried, comes off steaming and never burns.
    expect(shown('tea', 1).slice(0, 4)).toEqual(['0', '0', '1', '1']);
    expect([1, 2].map(done => foodFrame('tea', done))).toEqual(['food-tea-0', 'food-tea-1']);
  });

  it('knows which food is in its iron, to draw it as large in hands as on the burner', () => {
    const states = (dishId: string) => findDish(dishId)!.steps.map((_, i) => inIron(dishId, i + 1));
    expect(states('tea')).toEqual([true, true, false]);
    expect(states('fried-eggs')).toEqual([false, true, false]);
    expect(states('toast')).toEqual([false, false, true, false]);
    expect(states('salad')).toEqual([false, false, false]);
  });

  it('has clean and dirty ware for every count, on a table and while it is washed or cleared', () => {
    const kinds = ['plate', 'cup'] as const, states = ['clean', 'dirty'] as const;
    const wanted = kinds.flatMap(kind => [
      ...states.flatMap(state => Array.from({ length: WARE_SUPPLY[kind] }, (_, i) => stackFrame(state, kind, i + 1)!)),
      `dirty-${kind}`, `work-wash-${kind}`,
    ]);
    // Everything a pair of hands can hold, which is never more cups than there are.
    const loads = Array.from({ length: HANDS_LOAD }, (_, i) => i + 1).flatMap(size => Array.from({ length: Math.min(size, WARE_SUPPLY.cup) + 1 },
      (_, cups): ('plate' | 'cup')[] => [...Array(size - cups).fill('plate'), ...Array(cups).fill('cup')]));
    wanted.push(...loads.map(load => tubFrame(load)!));
    // And the vessel of every dish that is poured, once it is only to be plated.
    const poured = allDishes.flatMap(({ id, steps }) => steps.flatMap((_, done) => pourFrame(id, done) ?? []));
    expect(poured).toEqual(['tea', 'soup', 'soup-water-milk'].map(id => `pour-${id}`));
    wanted.push(...poured);
    expect(wanted.sort()).toEqual(Object.keys(sheets.get('ware')!.frames).sort());
    for (const kind of kinds) for (const state of states) expect(stackFrame(state, kind, 0)).toBeNull();
    expect(tubFrame(['cup', 'plate'])).toBe('tub-1-1');
  });

  it('has a mark for every state of a pan, of patience, of work and of a tag', () => {
    const wanted = ['burner-heat-0', 'burner-heat-1', 'sink-water-0', 'sink-water-1', 'bubble-order', 'bubble-smile', ...['heating', 'soon', 'ready', 'overcooking', 'burnt'].map(stage => `heat-${stage}`),
      'patience-track', 'patience-track-low', 'patience-good', 'patience-fair', 'patience-low', 'progress-track', 'progress-fill',
      'tag-plain', 'tag-paid', 'tag-lost', 'frame-pick', 'hint-arrow'];
    expect(Object.keys(sheets.get('signals')!.frames).sort()).toEqual(wanted.sort());
  });

  it('has bar fillings with the margin the game counts on, so that a full bar is shown whole', () => {
    for (const id of ['patience-good', 'patience-fair', 'patience-low', 'progress-fill']) {
      const { frame: { sourceSize, spriteSourceSize: { x, w } } } = artPlace(id)!;
      expect(Math.abs(x - 3), id).toBeLessThanOrEqual(1);
      expect(Math.abs(sourceSize.w - 3 - (x + w)), id).toBeLessThanOrEqual(1);
    }
  });

  it('stands each picture on the foot the game was laid out for', () => {
    for (const id of stations) {
      const { frame: { foot, sourceSize } } = artPlace(id)!;
      // The pass has a wider frame for its long top; every foot stands in the middle of its frame.
      const wide = id === 'pass' ? 116 : 96;
      expect(foot[0], id).toBe(wide / 2 * 3);
      expect(foot[1], id).toBeGreaterThanOrEqual(76 * 3);
      expect(sourceSize.w, id).toBe(wide * 3);
    }
    const open = artPlace('terrace')!.frame, closed = artPlace('terrace-closed')!.frame;
    expect(open.foot).toEqual(closed.foot);
    for (const frame of [open, closed]) {
      expect(frame.sourceSize).toEqual({ w: 792, h: 492 });
      expect(frame.foot).toEqual([12, 12]);
      expect(frame.spriteSourceSize.h).toBeLessThan(frame.sourceSize.h);
    }
  });

  it('keeps the cast on a shared baseline with room for hats and shadows', () => {
    for (const id of people) {
      const { frame: { foot, sourceSize, crown, chin, spriteSourceSize: trim } } = artPlace(id)!;
      // Five units more than the render, so the shadow fades out above the edge instead of being cut.
      expect(sourceSize, id).toEqual({ w: 64 * 3, h: 77 * 3 });
      expect(trim.y + trim.h, id).toBeLessThan(sourceSize.h);
      expect(foot, id).toEqual([32 * 3, 67 * 3]);
      expect(crown![1], id).toBeGreaterThan(0);
      expect(chin![1], id).toBeGreaterThan(crown![1]);
      expect(chin![1], id).toBeLessThan(foot[1]);
    }
  });

  it('hangs a patience bar just over each head, smaller in the line and only for those who tire of it', () => {
    // How far a bar reaches below its middle, at its own size.
    const below = (track: string) => { const { foot, spriteSourceSize: { y, h } } = artPlace(track)!.frame; return (y + h - foot[1]) / SCALE; };
    for (const queued of [false, true]) {
      for (const share of [0.4, 0.1]) {
        const { track, above, size } = patienceMark(share, queued)!;
        const gap = above - below(track) * size;
        expect(gap).toBeGreaterThan(0);
        expect(gap).toBeLessThan(3);
      }
    }
    expect(patienceMark(0.9, false)).not.toBeNull();
    expect(patienceMark(0.5, true)).toBeNull();
    expect(patienceMark(0.4, true)!.size).toBeLessThan(patienceMark(0.4, false)!.size);
    for (const id of guests) {
      expect(headroom(id), id).toBeGreaterThan(40);
      expect(headroom(id), id).toBeLessThan(FIGURE_HIGH);
    }
    // The height is the picture's own, so a short guest's bar hangs lower than a tall one's.
    expect(headroom('student-2')).toBeLessThan(headroom('student-3'));
  });

  it('has a picture for every bought piece of the hall, the knife, kettle, dishwasher, signs and fitting', () => {
    const wanted = [...items.filter(item => item.category).map(item => item.id), 'pro-knife', 'kettle', 'dishwasher', 'dishwasher-running', 'dishwasher-clean', 'italian-book', 'breakfast-book', 'auto-stop-list', 'chair', 'comfy-chairs', 'bench', 'comfy-bench', 'e-queue', 'container', 'chalkboard', 'name-sign', 'fridge-door-1', 'fridge-door-2', 'fridge-door-3', ...modifications.map(({ id }) => id)];
    expect(Object.keys(sheets.get('decor')!.frames).sort()).toEqual(wanted.sort());
  });

  it('keeps the board and the name sign to their pictures, so the game can cut them in nine', () => {
    for (const id of ['chalkboard', 'name-sign']) {
      const { frame: { foot, spriteSourceSize: { x, y, w, h } } } = artPlace(id)!;
      // Centred on the foot and solid to the trim: a margin would be stretched with the middle.
      expect(Math.abs(x + w / 2 - foot[0]), id).toBeLessThanOrEqual(2);
      expect(Math.abs(y + h / 2 - foot[1]), id).toBeLessThanOrEqual(2);
      expect(w, id).toBeGreaterThan(2 * SIGN_EDGE * 3);
      expect(h, id).toBeGreaterThan(2 * SIGN_EDGE * 3);
    }
  });

  it.each(['dishwasher', 'dishwasher-running', 'dishwasher-clean'])('keeps %s in its frame at the drainer’s floor centre', id => {
    const { sheet, frame: { foot, sourceSize, spriteSourceSize: bounds } } = artPlace(id)!;
    expect(foot).toEqual(artPlace('dishwasher')!.frame.foot);
    expect(sheet).toBe('decor');
    expect(bounds.x).toBeGreaterThan(0);
    expect(bounds.y).toBeGreaterThan(0);
    expect(bounds.x + bounds.w).toBeLessThan(sourceSize.w);
    expect(bounds.y + bounds.h).toBeLessThan(sourceSize.h);
    expect(foot[0]).toBe(sourceSize.w / 2);
    expect(bounds.y + bounds.h).toBeGreaterThan(foot[1]);
  });

  it('stands the floor pieces on the floor and hangs the wall pieces above it', () => {
    for (const [id, { wall }] of Object.entries(decorSpots)) {
      const { frame: { foot, spriteSourceSize: { y, h } } } = artPlace(id)!;
      if (wall) expect(y + h, id).toBeLessThan(foot[1]);
      else expect(y + h, id).toBeGreaterThanOrEqual(foot[1]);
    }
  });

  it('keeps every sheet but the rooms within 2048 px', () => {
    for (const [sheet, { frames }] of sheets) for (const { frame: { x, y, w, h } } of Object.values(frames)) {
      expect(y + h, sheet).toBeLessThanOrEqual(2048);
      if (!sheet.startsWith('room')) expect(x + w, sheet).toBeLessThanOrEqual(2048);
    }
  });
});

it('swings the door wider as a guest nears its cell, and only shuts or opens it under reduced motion', () => {
  const frames = (moving: boolean) => [0, 0.5, 0.7, 1].map(away => doorFrame(away, moving).slice(-1));
  expect(frames(true)).toEqual(['4', '3', '2', '1']);
  expect(frames(false)).toEqual(['4', '4', '4', '1']);
  expect(doorFrame(Infinity, true)).toBe('entrance-leaf-1');
  for (const away of [0, 0.5, 0.7, 1]) expect(artPlace(doorFrame(away, true))).toBeDefined();
});
