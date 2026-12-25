import { describe, expect, it, vi } from 'vitest';
import { enterFullscreen } from '../../src/platform/fullscreen';

const resolves = () => vi.fn(() => Promise.resolve());
const rejects = () => vi.fn(() => Promise.reject(new TypeError('denied')));
const throws = () => vi.fn((): Promise<void> => { throw new TypeError('broken'); });

describe('enterFullscreen', () => {
  it('requests fullscreen inside the call, then locks landscape', async () => {
    const calls: string[] = [];
    const element = { requestFullscreen: () => { calls.push('fullscreen'); return Promise.resolve(); } };
    const orientation = { lock: (value: string) => { calls.push(value); return Promise.resolve(); } };
    const result = enterFullscreen(element, orientation);
    // Synchronous, so the tap's user gesture still applies.
    expect(calls).toEqual(['fullscreen']);
    await expect(result).resolves.toBe(true);
    expect(calls).toEqual(['fullscreen', 'landscape']);
  });

  it('reports a missing fullscreen API and does not try to lock', async () => {
    const lock = resolves();
    await expect(enterFullscreen({}, { lock })).resolves.toBe(false);
    expect(lock).not.toHaveBeenCalled();
  });

  it('reports a missing orientation lock after still going fullscreen', async () => {
    const requestFullscreen = resolves();
    await expect(enterFullscreen({ requestFullscreen }, {})).resolves.toBe(false);
    expect(requestFullscreen).toHaveBeenCalledOnce();
  });

  for (const [name, broken] of [['throws', throws], ['rejects', rejects]] as const) {
    it(`resolves false when requestFullscreen ${name}`, async () => {
      const lock = resolves();
      await expect(enterFullscreen({ requestFullscreen: broken() }, { lock })).resolves.toBe(false);
      expect(lock).not.toHaveBeenCalled();
    });

    it(`resolves false when orientation.lock ${name}`, async () => {
      await expect(enterFullscreen({ requestFullscreen: resolves() }, { lock: broken() })).resolves.toBe(false);
    });
  }
});
