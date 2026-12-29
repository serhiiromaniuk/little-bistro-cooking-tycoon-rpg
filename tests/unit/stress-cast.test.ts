import { describe, expect, it } from 'vitest';
import { artPlace } from '../../src/scene/art';
import { cast, playClip, type ClipId } from '../../src/scene/motion';
import { BEAT, stressCast, WAVE, type StressFigure } from '../../src/scene/stress';

/** The clip of the frame a figure is on, as the scene poses it. */
function clipOf({ person, step, seat, work, left, carrying, load, returning }: StressFigure, time: number) {
  const { frame } = playClip(person, work?.age ?? Math.floor(time), {
    step, seat, work: work && { operationId: work.operationId, left },
    carrying: !!carrying || !!returning, loaded: load.length > 0,
  });
  return frame === person ? 'idle' : frame.slice(person.length + 1).split('-')[0]!;
}

/** Every tick of four waves: both halves of the guests twice, so with empty and with full hands. */
const times = Array.from({ length: 4 * WAVE }, (_, tick) => tick);

describe('the stress scene', () => {
  it('has four staff and sixteen looks playing all their clips, eight looks at a time', () => {
    const seen = new Map<string, Set<string>>();
    for (const time of times) {
      const figures = stressCast(time);
      expect(figures.filter(figure => figure.staff && figure.live)).toHaveLength(4);
      expect(figures.filter(figure => !figure.staff && figure.live)).toHaveLength(8);
      for (const figure of figures) {
        if (figure.live) seen.set(figure.person, (seen.get(figure.person) ?? new Set()).add(clipOf(figure, time)));
      }
    }
    expect(seen.size).toBe(4 + 16);
    for (const [person, clips] of seen) expect([...clips].sort(), person).toEqual([...cast[person]!].sort());
  });

  it('walks everybody without a jump', () => {
    let previous = stressCast(0);
    for (const time of times.slice(1)) {
      const figures = stressCast(time);
      for (const [i, { foot }] of figures.entries()) {
        // A side of 0.8 cells in a beat.
        expect(Math.hypot(foot.x - previous[i]!.foot.x, foot.y - previous[i]!.foot.y)).toBeLessThanOrEqual(0.8 / BEAT + 1e-9);
      }
      previous = figures;
    }
  });

  it('keeps the foot in the middle of every frame, so neither a new frame nor the mirror moves it', () => {
    for (const person of Object.keys(cast)) {
      const first = artPlace(person)!.frame;
      expect(first.foot[0] * 2, person).toBe(first.sourceSize.w);
      for (const clip of cast[person] as ClipId[]) {
        for (const behind of ['front', 'back']) {
          const frame = artPlace(`${person}-${clip}-${behind}-01`)?.frame;
          if (!frame) continue;
          expect([frame.foot, frame.sourceSize], `${person} ${clip}`).toEqual([first.foot, first.sourceSize]);
          // Whoever has something in their hands has a hand point for it.
          if (['carry', 'haul', 'gather', 'pour', ...person in { lev: 1, mira: 1, helper: 1, waiter: 1, cook: 1, assistant: 1 } ? [] : ['walk']].includes(clip)) expect(frame.hand, `${person} ${clip}`).toBeDefined();
        }
      }
    }
  });
});
