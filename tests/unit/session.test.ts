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

test('pause and resume tell subscribers once and add no ticks for the time between', () => {
  const session = createSession(() => {});
  const changes: boolean[] = [];
  const unsubscribe = session.subscribe(() => changes.push(session.paused()));
  session.frame(0);
  session.frame(150);
  session.pause();
  session.pause();
  session.frame(10_000);
  session.resume();
  session.resume();
  // The first resumed frame is a new baseline, and the 50 ms remainder is gone.
  session.frame(20_000);
  session.frame(20_050);
  expect(session.snapshot()).toEqual({ tick: 1, phase: 'morning', paused: false, reasons: [] });
  expect(changes).toEqual([true, false]);
  unsubscribe();
  session.pause();
  expect(changes).toEqual([true, false]);
});

test('subscribers hear of a gap pause within the frame, and a known sleep is not a gap', () => {
  const session = createSession(() => {});
  let calls = 0;
  session.subscribe(() => calls++);
  session.frame(0);
  session.resetClock();
  session.frame(60_000);
  expect(session.paused()).toBe(false);
  session.frame(61_000);
  expect(session.paused()).toBe(true);
  expect(calls).toBe(1);
});
