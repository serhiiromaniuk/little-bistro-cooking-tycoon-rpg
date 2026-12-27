import { describe, expect, it } from 'vitest';
import { guestTypes } from '../../src/content/guests';
import { staff } from '../../src/content/staff';
import { wholeRoom } from '../../src/core/room';
import { artPlace, sheets } from '../../src/scene/art';

const people = ['lev', 'mira', ...guestTypes.map(({ id }) => id), ...staff.map(({ frame }) => frame)];
const stations = wholeRoom.entries.map(({ id }) => id);

describe('rendered art', () => {
  it('has a picture for everyone, every station, both rooms and both states of the terrace', () => {
    const wanted = [...people, ...stations, 'room', 'room-large', 'terrace', 'terrace-closed'];
    expect(wanted.filter(id => !artPlace(id))).toEqual([]);
  });

  it('stands each picture on the foot the game was laid out for', () => {
    // The old frames: a station 96×76 and a person 48×54, both on the middle of the lower edge.
    for (const [ids, width, height] of [[stations, 96, 76], [people, 48, 54]] as const) for (const id of ids) {
      const { frame: { foot, sourceSize } } = artPlace(id)!;
      expect(foot[0], id).toBe(width * 3 / 2);
      expect(foot[1], id).toBeGreaterThanOrEqual(height * 3);
      expect(sourceSize.w, id).toBe(width * 3);
    }
    expect(artPlace('terrace')!.frame.foot).toEqual(artPlace('terrace-closed')!.frame.foot);
  });

  it('keeps every sheet but the rooms within 2048 px', () => {
    for (const [sheet, { frames }] of sheets) for (const { frame: { x, y, w, h } } of Object.values(frames)) {
      expect(y + h, sheet).toBeLessThanOrEqual(2048);
      if (!sheet.startsWith('room')) expect(x + w, sheet).toBeLessThanOrEqual(2048);
    }
  });
});
