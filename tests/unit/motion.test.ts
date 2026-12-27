import { describe, expect, it } from 'vitest';
import { artPlace } from '../../src/scene/art';
import { personFrame } from '../../src/scene/motion';

describe('character poses', () => {
  it('uses the interpolated distance, with two complete strides per cell', () => {
    for (const [dx, dy, direction, flip] of [
      [1, 0, 'front', false], [0, 1, 'front', true], [0, -1, 'back', false], [-1, 0, 'back', true],
    ] as const) {
      for (let i = 0; i < 16; i++) {
        const step = { dx, dy, distance: i / 16 };
        const index = 1 + i % 8;
        for (const [person, clip] of [['lev', 'walk'], ['lev', 'carry'], ['student-1', 'walk'], ['student-2', 'walk'],
          ['student-3', 'walk'], ['student-4', 'walk']] as const) {
          const pose = personFrame(person, step, 999, { carrying: clip === 'carry' });
          expect(pose).toEqual({ frame: `${person}-${clip}-${direction}-0${index}`, flip });
          const { sheet, frame } = artPlace(pose.frame)!;
          expect(sheet).toBe(person);
          expect(frame.foot).toEqual([96, 201]);
          if (clip === 'carry') expect(frame.hand).toBeDefined();
        }
      }
    }
  });

  it('keeps the last facing at rest and holds the first pose in reduced motion', () => {
    const step = { dx: -1, dy: 0, distance: 0.3 };
    const walking = personFrame('lev', step, 4, { reduced: true });
    expect(walking).toEqual({ frame: 'lev-walk-back-01', flip: true });
    expect(personFrame('lev', null, 4, { previous: walking })).toEqual({ frame: 'lev-idle-back-02', flip: true });
    expect(personFrame('lev', null, 4, { reduced: true, previous: walking }).frame).toBe('lev-idle-back-01');
    for (const student of ['student-1', 'student-2', 'student-3', 'student-4']) {
      for (const reduced of [false, true]) {
        const { frame } = personFrame(student, null, 4, { seated: true, reduced });
        expect(frame).toBe(`${student}-sit-front-0${reduced ? 1 : 2}`);
        expect(artPlace(frame)?.sheet).toBe(student);
      }
    }
  });
});
