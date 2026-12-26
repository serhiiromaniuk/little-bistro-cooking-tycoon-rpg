import { describe, expect, it } from 'vitest';
import { guestTypes } from '../../src/content/guests';
import { drawCharacters } from '../../src/scene/characterArt';

function drawnFrames() {
  const frames: { name: string; x: number; y: number; w: number; h: number }[] = [];
  // Only the frames are of interest, so every drawing call does nothing.
  const context = new Proxy({}, { get: () => () => {}, set: () => true });
  drawCharacters({ context, add: (name: string, _source: number, x: number, y: number, w: number, h: number) => frames.push({ name, x, y, w, h }) } as never);
  return frames;
}

describe('character art', () => {
  it('has a frame for every guest type', () => {
    const names = drawnFrames().map(frame => frame.name);
    expect(guestTypes.map(type => type.id).filter(id => !names.includes(id))).toEqual([]);
  });

  it('gives each figure a name and a place of its own', () => {
    const frames = drawnFrames();
    expect(new Set(frames.map(frame => frame.name)).size).toBe(frames.length);
    const overlaps = frames.flatMap((a, i) => frames.slice(i + 1)
      .filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
      .map(b => `${a.name} and ${b.name}`));
    expect(overlaps).toEqual([]);
  });
});
