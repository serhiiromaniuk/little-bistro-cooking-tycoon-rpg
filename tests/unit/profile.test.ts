import { describe, expect, it } from 'vitest';
import { renderProfile } from '../../src/scene/profile';

describe('renderProfile', () => {
  it('defaults to 60 FPS at 960x540', () => {
    expect(renderProfile('')).toEqual({ fps: 60, width: 960, height: 540 });
  });

  it('reads the cap and the size', () => {
    expect(renderProfile('?fps=30&size=1280x720')).toEqual({ fps: 30, width: 1280, height: 720 });
    expect(renderProfile('?fps=60&size=960x540')).toEqual({ fps: 60, width: 960, height: 540 });
  });

  it('gives the 2x art trial a canvas of its size', () => {
    expect(renderProfile('?art=2x&size=1280x720')).toEqual({ fps: 60, width: 1920, height: 1080 });
  });

  it('uses saved FPS unless a valid harness cap overrides it', () => {
    expect(renderProfile('', 30).fps).toBe(30);
    expect(renderProfile('?fps=60', 30).fps).toBe(60);
    expect(renderProfile('?fps=120', 30).fps).toBe(30);
  });

  it('ignores values outside the profiles', () => {
    for (const search of ['?fps=120&size=3840x2160', '?fps=0&size=toString', '?fps=30.5&size=__proto__']) {
      expect(renderProfile(search)).toEqual({ fps: 60, width: 960, height: 540 });
    }
  });
});
