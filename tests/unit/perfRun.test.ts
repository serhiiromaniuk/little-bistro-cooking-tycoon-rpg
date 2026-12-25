import { describe, expect, it } from 'vitest';
import { PerfSampler } from '../../src/platform/perf';
import { PerfRun, runMinutes, watchVisibility } from '../../src/platform/perfRun';

/** Draw every `step` ms from `from` to `to`, both included. */
function drawEvery(run: { draw(time: number): void }, step: number, from: number, to: number) {
  for (let time = from; time <= to; time += step) run.draw(time);
}

function fakePage() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
  const win = new EventTarget();
  const set = (state: DocumentVisibilityState) => {
    doc.visibilityState = state;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return { doc, win, set };
}

describe('timed run', () => {
  it('reads the duration from the query', () => {
    expect(runMinutes('?run=10')).toBe(10);
    expect(runMinutes('?run=0.2')).toBe(0.2);
    for (const search of ['', '?run=', '?run=0', '?run=-5', '?run=abc', '?run=61', '?run=Infinity']) {
      expect(runMinutes(search)).toBeNull();
    }
  });

  it('does not record a hidden gap as a slow frame', () => {
    const page = fakePage();
    const run = new PerfRun(60_000);
    let now = 0;
    const unwatch = watchVisibility(page.doc, page.win, { hide: () => run.hide(now), show: () => run.show(now) });
    drawEvery(run, 20, 0, 1000);
    run.input(1000);
    now = 1005;
    page.set('hidden');
    page.win.dispatchEvent(new Event('pagehide')); // the same hiding, not a second one
    run.draw(1010);
    now = 301_005;
    page.set('visible');
    drawEvery(run, 20, 301_010, 302_010);
    unwatch();
    page.set('hidden');

    const result = run.result();
    expect(result).toMatchObject({ interrupted: true, hiddenCount: 1, hiddenMs: 300_000, hiddenDraws: 1 });
    expect(result.total).toMatchObject({ frames: 100, recordedMs: 2000, frameMaxMs: 20, frameP95Ms: 20, slowFrameShare: 0, framesOver100Ms: 0, inputs: 0 });
    expect(run.done).toBe(false);
  });

  it('keeps the dev panel sampler free of the gap too', () => {
    const sampler = new PerfSampler();
    sampler.draw(0); sampler.draw(20); sampler.input(25); sampler.pause(); sampler.draw(300_000); sampler.draw(300_020);
    expect(sampler.summary()).toMatchObject({ samples: 2, frameP95Ms: 20, slowFrameShare: 0, inputLatencyP95Ms: null });
  });

  it('summarizes each minute and the whole run, then stops', () => {
    const run = new PerfRun(150_000);
    drawEvery(run, 20, 0, 60_000);
    drawEvery(run, 40, 60_040, 120_000);
    run.input(120_010);
    drawEvery(run, 250, 120_250, 160_000);
    expect(run.done).toBe(true);
    const { total, minutes, interrupted } = run.result();
    expect(interrupted).toBe(false);
    expect(minutes.map(minute => [minute.minute, minute.frames, minute.frameP50Ms, minute.averageFps])).toEqual([
      [1, 3000, 20, 50], [2, 1500, 40, 25], [3, 120, 250, 4],
    ]);
    expect(minutes[2]).toMatchObject({ slowFrameShare: 1, framesOver100Ms: 120, inputs: 1, inputLatencyP95Ms: 240 });
    expect(total).toMatchObject({ frames: 4620, recordedMs: 150_000, frameP50Ms: 20, frameP95Ms: 40, frameMaxMs: 250, framesOver100Ms: 120 });
    expect(total.slowFrameShare).toBeCloseTo(120 / 4620);
  });

  it('reports no values before any frame', () => {
    const { total, minutes } = new PerfRun(1000).result();
    expect(minutes).toEqual([]);
    expect(total).toMatchObject({ frames: 0, averageFps: null, frameP50Ms: null, frameMaxMs: null, slowFrameShare: null });
  });
});

it('a portrait pause does not count the gap as a frame or a hidden page', () => {
  const run = new PerfRun(1000);
  run.draw(0);
  run.draw(20);
  run.pause();
  run.draw(5000);
  run.draw(5020);
  const result = run.result();
  expect(result.total.frameMaxMs).toBe(20);
  expect(result.total.frames).toBe(2);
  expect(result.hiddenCount).toBe(0);
});
