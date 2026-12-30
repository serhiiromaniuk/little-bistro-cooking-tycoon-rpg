import { describe, expect, it } from 'vitest';
import { guestTypes } from '../../src/content/guests';
import { lookOf } from '../../src/content/looks';
import { planDay } from '../../src/core/guests';
import { createGameState } from '../../src/core/state';
import { heroRoles } from '../../src/content/heroes';
import { startLayout } from '../../src/content/layout';
import { operations } from '../../src/content/operations';
import { worksAt } from '../../src/core/state';
import { findDish } from '../../src/content/dishes';
import { artPlace, SCALE, sheets } from '../../src/scene/art';
import { project, view } from '../../src/scene/iso';
import { cast, clipFrames, clips, facesLeft, fallbackPose, guestClips, hasBack, playClip, seatClip, standsBefore, taskWork, workClip, type ClipId } from '../../src/scene/motion';

const station = (id: string) => startLayout.entries.find(entry => entry.id === id)!;

describe('clips', () => {
  it('has every frame of every clip in the sheet, standing on the same foot', () => {
    for (const [person, played] of Object.entries(cast)) {
      const frames = new Set([person]);
      for (const clip of played) {
        const count = clipFrames(person, clip);
        for (const direction of hasBack(person, clip) ? ['front', 'back'] : ['front']) for (let i = 1; i <= count; i++) {
          if (clip !== 'idle' || direction !== 'front' || i > 1) frames.add(`${person}-${clip}-${direction}-0${i}`);
        }
      }
      expect([...frames].sort()).toEqual(Object.keys(sheets.get(person)!.frames).sort());
      for (const id of frames) expect(artPlace(id)!.frame.foot).toEqual([96, 201]);
    }
  });

  it('walks by the distance covered, with two complete strides per cell', () => {
    for (const [dx, dy, direction, flip] of [
      [1, 0, 'front', false], [0, 1, 'front', true], [0, -1, 'back', false], [-1, 0, 'back', true],
    ] as const) {
      for (let i = 0; i < 16; i++) {
        const step = { dx, dy, distance: i / 16 };
        for (const [person, clip] of [['lev', 'walk'], ['lev', 'carry'], ['mira', 'walk'], ['mira', 'carry'], ['student-1', 'walk'], ['student-4', 'walk']] as const) {
          const pose = playClip(person, 999, { step, carrying: clip === 'carry' });
          expect(pose).toEqual({ frame: `${person}-${clip}-${direction}-0${1 + i % 8}`, flip });
          // A guest may have ware for the hatch in the hand they walk with.
          if (clip === 'carry' || person.startsWith('student')) expect(artPlace(pose.frame)!.frame.hand).toBeDefined();
        }
      }
    }
  });

  it('gives Lev the clip of each of his operations', () => {
    const his = operations.filter(({ stationIds }) => stationIds.some(id => worksAt('hero-1', id))).map(({ id }) => id);
    const wanted: Record<string, ClipId> = { chop: 'chop', wash: 'wash', stack: 'reach', mix: 'stir', assemble: 'stir', heat: 'stir', put: 'reach', take: 'reach', pass: 'reach', gather: 'gather', pour: 'pour' };
    expect(his.sort()).toEqual(['assemble', 'chop', 'mix', 'stack', 'take', 'wash']);
    for (const [operationId, clip] of Object.entries(wanted)) {
      expect(workClip('lev', operationId)).toBe(clip);
      const { ticks } = { ticks: 1, ...clips[clip] };
      const played = clip === 'pour' ? [1, 2, 1, 2] : clip === 'reach' || clip === 'gather' ? [1, 2, 3, 3, 2, 1] : [1, 2, 3, 4, 5, 6];
      const shown = played.map((_, i) => playClip('lev', i * ticks, { work: { operationId, left: false } }).frame);
      expect(shown).toEqual(played.map(n => `lev-${clip}-front-0${n}`));
      for (const frame of shown) expect(artPlace(frame)?.frame.hand).toBeDefined();
      expect(playClip('lev', 3 * ticks, { work: { operationId, left: true }, reduced: true })).toEqual({ frame: `lev-${clip}-front-01`, flip: true });
    }
    expect(workClip('mira', 'chop')).toBeNull();
  });

  it('gives Mira her operations and handoffs in both facings', () => {
    const hers = operations.filter(({ stationIds }) => stationIds.some(id => worksAt('hero-2', id))).map(({ id }) => id);
    expect(hers.sort()).toEqual(['board', 'clear', 'warn']);
    for (const [operationId, clip] of Object.entries({ board: 'write', order: 'write', clear: 'clear', warn: 'talk', greeting: 'talk', pickup: 'reach', deliver: 'reach', return: 'reach', pass: 'reach', payment: 'reach' })) {
      expect(workClip('mira', operationId)).toBe(clip);
      for (const left of [false, true]) for (let tick = 0; tick < (clip === 'reach' ? 6 : 4); tick++) {
        const pose = playClip('mira', tick, { work: { operationId, left } });
        expect(pose).toEqual({ frame: `mira-${clip}-front-0${clip === 'reach' ? [1, 2, 3, 3, 2, 1][tick] : tick + 1}`, flip: left });
        if (clip === 'reach') expect(artPlace(pose.frame)!.frame.hand).toBeDefined();
      }
    }
    expect(heroRoles['hero-2'].frame).toBe('mira');
  });

  it('holds the tub in both hands for dirty ware, walking or standing', () => {
    for (const person of ['lev', 'mira', 'helper']) {
      expect(playClip(person, 0, { step: { dx: 1, dy: 0, distance: 0.25 }, loaded: true })).toEqual({ frame: `${person}-haul-front-03`, flip: false });
      expect(playClip(person, 0, { step: { dx: -1, dy: 0, distance: 0 }, loaded: true })).toEqual({ frame: `${person}-haul-back-01`, flip: true });
      // Taking off the rack is not a reach with one hand while the tub is held.
      for (const operationId of ['take', 'put']) expect(playClip(person, 7, { loaded: true, work: { operationId, left: true } })).toEqual({ frame: `${person}-haul-front-01`, flip: true });
      for (const frame of ['front-01', 'back-01']) expect(artPlace(`${person}-haul-${frame}`)!.frame.hand).toBeDefined();
      // Both hands are on the tub at a second dirty table too.
      if (person !== 'lev') expect(playClip(person, 2, { loaded: true, work: { operationId: 'clear', left: false } }).frame).toBe(`${person}-haul-front-01`);
    }
    expect(playClip('lev', 0, { carrying: true }).frame).toBe('lev-carry-front-01');
  });

  it('keeps a standing guest’s own ware in the raised hand', () => {
    for (const person of ['grandma-1', 'couple-3']) {
      expect(playClip(person, 9, { carrying: true })).toEqual({ frame: `${person}-walk-front-01`, flip: false });
      expect(playClip(person, 9, { carrying: true, previous: { frame: `${person}-walk-back-05`, flip: true } })).toEqual({ frame: `${person}-walk-back-01`, flip: true });
      expect(artPlace(`${person}-walk-front-01`)!.frame.hand).toBeDefined();
    }
  });

  it('turns Lev to the station he stands at', () => {
    for (const [id, left] of [['cutting-board', false], ['stove', false], ['stove2', false], ['pass', false], ['sink', true], ['counter', true]] as const) {
      const { anchors: [cell], position, footprint } = station(id);
      expect(facesLeft(cell!, station(id)), id).toBe(left);
      const middle = project({ x: position.x + footprint.w / 2, y: position.y + footprint.h / 2 }, view);
      expect(middle.x < project(cell!, view).x, id).toBe(left);
    }
    expect(heroRoles['hero-1'].frame).toBe('lev');
  });

  it('keeps the last facing at rest and holds the first frame in reduced motion', () => {
    const step = { dx: -1, dy: 0, distance: 0.3 };
    const walking = playClip('lev', 4, { step, reduced: true });
    expect(walking).toEqual({ frame: 'lev-walk-back-01', flip: true });
    expect(playClip('lev', 4, { previous: walking })).toEqual({ frame: 'lev-idle-back-02', flip: true });
    expect(playClip('lev', 4, { reduced: true, previous: walking }).frame).toBe('lev-idle-back-01');
    expect(playClip('lev', 4, { carrying: true, previous: walking })).toEqual({ frame: 'lev-carry-back-01', flip: true });
    // After work he stays turned to the station.
    const washed = playClip('lev', 2, { work: { operationId: 'wash', left: true } });
    expect(playClip('lev', 0, { previous: washed })).toEqual({ frame: 'lev', flip: true });
  });

  it('gives every phase of a visit its clip, facing the table and held in reduced motion', () => {
    const wanted: Record<keyof typeof guestClips, { clip: ClipId; seated: boolean }> = {
      queue: { clip: 'idle', seated: false }, 'to-table': { clip: 'walk', seated: false },
      ordering: { clip: 'sit', seated: true }, 'waiting-food': { clip: 'sit', seated: true }, eating: { clip: 'eat', seated: true },
      'to-desk': { clip: 'walk', seated: false }, paying: { clip: 'idle', seated: false }, leaving: { clip: 'walk', seated: false },
    };
    expect(Object.keys(cast).filter(person => cast[person]!.includes('sit'))).toEqual([...['student', 'grandma', 'office', 'freelancer', 'gourmet', 'couple'].flatMap(type => [1, 2, 3, 4].map(n => `${type}-${n}`)), 'regular', 'oksana', 'critic', 'taras']);
    for (const person of Object.keys(cast).filter(person => cast[person]!.includes('sit'))) for (const [phase, { clip, seated }] of Object.entries(wanted) as [keyof typeof guestClips, { clip: ClipId; seated: boolean }][]) {
      expect(guestClips[phase]).toBe(clip);
      expect(seatClip({ phase, smiling: false }), phase).toBe(seated ? clip : null);
      expect(seatClip({ phase, smiling: true }), phase).toBe(seated ? 'pleased' : null);
      const { ticks } = { ticks: 1, ...clips[clip] };
      for (const left of [false, true]) for (let i = 0; i < clips[clip].frames; i++) {
        const step = clip === 'walk' ? { dx: left ? 0 : 1, dy: left ? 1 : 0, distance: i / 16 } : null;
        const state = { step, seat: seated ? { clip, left } : null, previous: { frame: `${person}-walk-back-03`, flip: left } };
        const first = clip === 'idle' ? person : `${person}-${clip}-front-01`;
        expect(playClip(person, i * ticks, state), phase).toEqual({ frame: i ? `${person}-${clip}-front-0${i + 1}` : first, flip: left });
        expect(playClip(person, i * ticks, { ...state, reduced: true }), phase).toEqual({ frame: first, flip: left });
      }
    }
  });

  it('plays each planned guest of thirty days in the clip of every phase, mirrored and held in reduced motion', () => {
    const looks = new Set<string>();
    let arrivals = 0;
    for (let day = 1; day <= 30; day++) {
      const state = createGameState(1);
      state.day = day;
      state.phase = 'service';
      planDay(state);
      for (const guest of state.arrivals) {
        const person = lookOf(guest.type, guest.id);
        looks.add(person);
        arrivals++;
        for (const phase of Object.keys(guestClips) as (keyof typeof guestClips)[]) for (const smiling of [false, true]) for (const left of [false, true]) {
          const seat = seatClip({ phase, smiling }), played = seat ?? guestClips[phase];
          const step = played === 'walk' ? { dx: left ? 0 : 1, dy: left ? 1 : 0, distance: 0.25 } : null;
          const posed = { step, seat: seat ? { clip: seat, left } : null, previous: { frame: person, flip: left } };
          for (const reduced of [false, true]) {
            const pose = playClip(person, 7, { ...posed, reduced }), what = `day ${day} ${guest.id} ${person} ${phase}`;
            // Never the bare standing picture, save where it is the first idle.
            expect(pose.frame, what).toMatch(new RegExp(played === 'idle' ? `^${person}(-idle-front-02)?$` : `^${person}-${played}-front-0\\d$`));
            if (reduced) expect(pose.frame, what).toBe(played === 'idle' ? person : `${person}-${played}-front-01`);
            expect(pose.flip, what).toBe(left);
            expect(artPlace(pose.frame)!.frame.foot, what).toEqual([96, 201]);
          }
        }
      }
    }
    expect(arrivals).toBeGreaterThan(30);
    expect(looks.size).toBeGreaterThan(12);
  });

  it('plays every staff errand, with a held pose for handoffs without reach', () => {
    const jobs = {
      helper: { clear: 'clear', wash: 'wash' },
      waiter: { order: 'write', pickup: 'reach', deliver: 'reach', return: 'reach' },
      cook: { chop: 'chop', mix: 'stir', assemble: 'stir', heat: 'stir', gather: 'gather', pour: 'pour', pass: 'carry' },
      assistant: { chop: 'chop', wash: 'wash', stack: 'reach', gather: 'carry' },
    } as const;
    for (const [person, errands] of Object.entries(jobs)) {
      for (const [operationId, clip] of Object.entries(errands)) {
        for (const left of [false, true]) for (let i = 0; i < 4; i++) {
          const { ticks } = { ticks: 1, ...clips[clip] };
          const pose = playClip(person, i * ticks, { work: { operationId, left }, carrying: operationId === 'gather' });
          const n = clip === 'carry' ? 1 : clip === 'pour' ? 1 + i % 2 : clip === 'reach' || clip === 'gather' ? [1, 2, 3, 3][i] : i + 1;
          expect(pose).toEqual({ frame: `${person}-${clip}-front-0${n}`, flip: left });
        }
      }
      for (const [dx, dy, direction, flip] of [[1, 0, 'front', false], [0, 1, 'front', true], [0, -1, 'back', false], [-1, 0, 'back', true]] as const) {
        for (let i = 0; i < 4; i++) {
          // The helper carries no food: his load is the tub.
          const hauls = person === 'helper';
          const pose = playClip(person, 0, { step: { dx, dy, distance: i / 8 }, carrying: !hauls, loaded: hauls });
          expect(pose).toEqual({ frame: `${person}-${hauls ? 'haul' : 'carry'}-${direction}-0${i + 1}`, flip });
          expect(artPlace(pose.frame)!.frame.hand).toBeDefined();
        }
      }
    }
  });

  it('gathers products at every source and pours tea and soup, but lays the rest out', () => {
    for (const source of ['fridge', 'dry-shelf', 'tea-corner']) expect(operations.find(({ id }) => id === 'take')!.stationIds).toContain(source);
    expect(taskWork('take', { dishId: 'pasta', stepsDone: 1 })).toBe('gather');
    const plating = (dishId: string) => taskWork('assemble', { dishId, stepsDone: findDish(dishId)!.steps.length - 1 });
    expect(['tea', 'soup', 'soup-water-milk', 'fried-eggs', 'pasta', 'hot-sandwich'].map(plating)).toEqual(['pour', 'pour', 'pour', 'assemble', 'assemble', 'assemble']);
    // The sandwich is put together two steps before it is on its plate.
    expect(taskWork('assemble', { dishId: 'hot-sandwich', stepsDone: 2 })).toBe('assemble');
    expect(taskWork('chop', { dishId: 'soup', stepsDone: 1 })).toBe('chop');
    expect(taskWork('wash', null)).toBe('wash');
  });

  it('holds the load on the hand of each facing, before the body, and pours over the counter', () => {
    /** The hand from the foot, in units of the world. */
    const hand = ({ frame, flip }: { frame: string; flip: boolean }) => {
      const { hand, foot } = artPlace(frame)!.frame;
      return { x: (hand![0] - foot[0]) / SCALE * (flip ? -1 : 1), up: (foot[1] - hand![1]) / SCALE };
    };
    for (const person of ['lev', 'cook']) for (const operationId of ['gather', 'pour']) {
      const seen = [false, true].map(left => Array.from({ length: 12 }, (_, tick) => hand(playClip(person, tick, { work: { operationId, left } }))));
      expect(seen[1]!.map(({ x, up }) => ({ x: -x, up }))).toEqual(seen[0]);
      for (const { x, up } of seen[0]!) {
        expect(x).toBeGreaterThan(8);
        // The vessel is over the cup on the top, the tray at the waist.
        if (operationId === 'pour') expect(up).toBeGreaterThan(26);
        else expect(up).toBeLessThan(24);
      }
      // The tray stays level while the other hand goes for the products.
      if (operationId === 'gather') expect(Math.max(...seen[0]!.map(({ up }) => up)) - Math.min(...seen[0]!.map(({ up }) => up))).toBeLessThan(3);
    }
  });

  it('stores the hand of every standing figure, on the side nearer the camera in each direction', () => {
    const standing = Object.entries(sheets.get('standing')!.frames).filter(([name]) => !name.includes('-sit-'));
    expect(standing).toHaveLength(28);
    for (const [name, { hand, foot, chin }] of standing) {
      expect(hand![0], name).toBeGreaterThan(foot[0]);
      expect(hand![1], name).toBeGreaterThan(chin![1]);
    }
  });

  it('seats every fallback type in all seated poses and mirrors it on either side', () => {
    for (const { id } of guestTypes) for (const clip of ['sit', 'eat', 'pleased'] as const) for (const left of [false, true]) {
      const person = `standing-${id}-front`;
      const pose = fallbackPose(person, { clip, left }, null, { frame: person, flip: false });
      expect(pose).toEqual({ frame: `standing-${id}-sit-front`, flip: left });
      expect(artPlace(pose.frame)?.sheet).toBe('standing');
      expect(artPlace(pose.frame)?.frame.foot).toEqual([96, 201]);
      expect(fallbackPose(person, { clip, left }, { dx: -1, dy: 0, distance: 0 }, pose))
        .toEqual({ frame: `standing-${id}-back`, flip: true });
    }
  });

  it('leaves a standing figure in the one picture it has', () => {
    const step = { dx: 0, dy: 1, distance: 0.5 };
    for (const state of [{}, { step }, { seat: { clip: 'eat' as const, left: false } }, { carrying: true }, { work: { operationId: 'wash', left: true } }]) {
      expect(playClip('standing-couple-front', 7, state)).toEqual({ frame: 'standing-couple-front', flip: false });
    }
  });
});

describe('who is in front of the furniture', () => {
  const covering = (x: number, y: number) => startLayout.entries.filter(entry => standsBefore({ x, y }, entry)).map(({ id }) => id);

  it('puts a person on the open side of the left wall over the sink and the drainer beside them', () => {
    // Lev with the tub, a cell along from the sink: by near corners it would be painted over his body.
    expect(covering(1.5, 1.5)).toContain('sink');
    expect(covering(1.5, 2.5)).toEqual(expect.arrayContaining(['sink', 'drainer']));
  });

  it('leaves the pass, a wall piece and a table over whoever stands behind them', () => {
    expect(covering(4.5, 2.5)).not.toContain('pass');
    expect(covering(6.5, 2.5)).toContain('pass');
    // In the sink's own column but behind it, the sink stays over them.
    expect(covering(0.5, 1.5)).toEqual(['dry-shelf', 'fridge']);
    expect(covering(7.5, 2.5)).not.toContain('table-1');
  });
});
