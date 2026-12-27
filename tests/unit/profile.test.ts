import { describe, expect, it } from 'vitest';
import { canvasSize, renderProfile, slowFrames } from '../../src/scene/profile';

describe('renderProfile', () => {
  it('defaults to 60 FPS with automatic size', () => {
    expect(renderProfile('')).toEqual({ fps: 60, size: undefined });
  });

  it('reads the cap and the size', () => {
    expect(renderProfile('?fps=30&size=1280x720')).toEqual({ fps: 30, size: { width: 1280, height: 720 } });
    expect(renderProfile('?fps=60&size=960x540')).toEqual({ fps: 60, size: { width: 960, height: 540 } });
  });

  it('gives the 2x art trial a canvas of its size', () => {
    expect(renderProfile('?art=2x')).toEqual({ fps: 60, size: { width: 1920, height: 1080 } });
    expect(renderProfile('?art=2x&size=1280x720').size).toEqual({ width: 1280, height: 720 });
  });

  it('uses saved FPS unless a valid harness cap overrides it', () => {
    expect(renderProfile('', 30).fps).toBe(30);
    expect(renderProfile('?fps=60', 30).fps).toBe(60);
    expect(renderProfile('?fps=120', 30).fps).toBe(30);
  });

  it('ignores values outside the profiles', () => {
    for (const search of ['?fps=120&size=3840x2160', '?fps=0&size=toString', '?fps=30.5&size=__proto__']) {
      expect(renderProfile(search)).toEqual({ fps: 60, size: undefined });
    }
  });
});

describe('automatic canvas', () => {
  it.each([[640, 480, 1600, 1280], [844, 390, 1948, 1558], [2400, 900, 2000, 1600]])(
    'fits %i by %i within the aspect and resolution caps', (width, height, high, economy) => {
      expect(canvasSize({ width, height }, 'high')).toEqual({ width: high, height: 900 });
      expect(canvasSize({ width, height }, 'economy')).toEqual({ width: economy, height: 720 });
    });
});

describe('automatic drop', () => {
  it('uses ten seconds of draws, with a strict threshold and only one drop', () => {
    const slow = slowFrames();
    const draw = (time: number) => slow.draw(time, 60, 'high');
    for (let i = 0; i <= 450; i++) expect(draw(i * 10_000 / 450)).toBe(false);
    for (let i = 0; i < 400; i++) expect(draw(11_000 + i * 25)).toBe(false);
    expect(draw(21_000)).toBe(true);
    slow.reset();
    expect(draw(22_000)).toBe(false);
    expect(draw(32_000)).toBe(false);
  });

  it('restarts after interruption and ignores low cap and economy draws', () => {
    const slow = slowFrames();
    slow.draw(0, 60, 'high');
    slow.reset();
    expect(slow.draw(10_000, 60, 'high')).toBe(false);
    expect(slow.draw(20_000, 30, 'high')).toBe(false);
    expect(slow.draw(30_000, 60, 'high')).toBe(false);
    expect(slow.draw(40_000, 60, 'economy')).toBe(false);
    expect(slow.draw(50_000, 60, 'high')).toBe(false);
    expect(slow.draw(60_000, 60, 'high')).toBe(true);
  });
});
