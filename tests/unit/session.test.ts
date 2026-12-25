import { expect, test } from 'vitest';
import { createSession } from '../../src/app/session';

test('session publishes minute changes and stops precisely at the morning boundary', () => {
  const minutes: number[] = [];
  const session = createSession(minute => minutes.push(minute));
  session.frame(0);
  for (let now = 100; now <= 1900; now += 100) session.frame(now);
  expect(session.snapshot().tick).toBe(19);
  expect(minutes).toEqual([]);
  session.frame(2000);
  expect(session.snapshot()).toEqual({ tick: 20, phase: 'morning', paused: false, reasons: [] });
  expect(minutes).toEqual([1]);
  // Frames may contain multiple steps; the boundary must hold within a frame.
  for (let now = 2250; now <= 62500; now += 250) session.frame(now);
  expect(session.snapshot().tick).toBe(600);
  expect(minutes.at(-1)).toBe(30);
  expect(createSession(() => {}).snapshot().tick).toBe(0);
});

test('a long gap latches pause without advancing the session', () => {
  const session = createSession(() => {});
  session.frame(0);
  session.frame(100);
  session.frame(300_100);
  expect(session.snapshot()).toEqual({ tick: 1, phase: 'morning', paused: true, reasons: ['unexpected-gap'] });
});
