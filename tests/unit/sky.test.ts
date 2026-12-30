// The light and weather outside (T61): the hour's tint, what is lit from 17:00, rain and frost.
import { describe, expect, it } from 'vitest';
import { weathers } from '../../src/content/district';
import { FROST_EDGES, LIT_FROM, laneWash, lightOf } from '../../src/scene/sky';

const brightness = (color: number) => ((color >> 16 & 255) + (color >> 8 & 255) + (color & 255)) / 3;
const light = (hour: number, minute = 0, weather = 'clear') => lightOf({ minute: hour * 60 + minute, weather });

describe('the light outside', () => {
  it('matches the multiplied light on the average lane colour with a plain canvas wash', () => {
    expect(laneWash(light(13).tint).alpha).toBe(0);
    for (const weather of ['clear', 'rain']) {
      for (const hour of [9, 13, 17, 18, 19, 20]) {
        const { tint } = light(hour, 0, weather);
        const { color, alpha } = laneWash(tint);
        expect(alpha).toBeGreaterThanOrEqual(0);
        expect(alpha).toBeLessThan(1);
        for (const [shift, base] of [[16, 135], [8, 136], [0, 111]] as const) {
          const multiplied = base * (tint >> shift & 255) / 255;
          const painted = base * (1 - alpha) + (color >> shift & 255) * alpha;
          expect(Math.abs(painted - multiplied)).toBeLessThan(0.5);
        }
      }
    }
  });

  it('is warm in the morning, as rendered at noon and darker every hour of the evening', () => {
    const morning = light(9).tint;
    expect(morning >> 16).toBeGreaterThan(morning & 255);
    for (const hour of [11, 13, 15]) expect(light(hour).tint).toBe(0xffffff);
    const evening = [17, 18, 19, 20].map(hour => brightness(light(hour).tint));
    expect(evening).toEqual([...evening].sort((a, b) => b - a));
    expect(new Set(evening).size).toBe(4);
    // A late shift ends past midnight, still in the night.
    expect(light(0, 30).tint).toBe(light(22).tint);
  });

  it('changes by little from one minute of the game to the next', () => {
    for (let minute = 8 * 60 + 30; minute < 24 * 60; minute++) {
      const a = lightOf({ minute, weather: 'clear' }).tint, b = lightOf({ minute: minute + 1, weather: 'clear' }).tint;
      for (const at of [16, 8, 0]) expect(Math.abs((a >> at & 255) - (b >> at & 255)), `${minute}`).toBeLessThanOrEqual(3);
    }
  });

  it('lights windows and lamps from 17:00 and through the night', () => {
    expect(light(16, 59).glow).toBe(0);
    expect(lightOf({ minute: LIT_FROM, weather: 'clear' }).glow).toBeGreaterThan(0);
    expect(light(19).glow).toBeGreaterThan(light(17).glow);
    expect(light(1).glow).toBeGreaterThan(0);
    expect(light(9).glow).toBe(0);
  });

  it('follows the weather of the day, and only rain and frost show', () => {
    const shown = Object.fromEntries(weathers.map(({ id }) => {
      const { tint, veil, rain, frost } = light(13, 0, id);
      return [id, { dim: tint !== 0xffffff, veil: veil > 0, rain, frost }];
    }));
    const plain = { dim: false, veil: false, rain: false, frost: false };
    expect(shown).toEqual({ clear: plain, sunny: plain, heat: plain,
      rain: { ...plain, dim: true, rain: true }, frost: { ...plain, veil: true, frost: true } });
  });

  it('keeps every frosted edge within what a screen can show', () => {
    for (const [x1, y1, x2, y2] of FROST_EDGES) {
      expect(Math.max(x1, x2)).toBeGreaterThan(-260);
      expect(Math.min(x1, x2)).toBeLessThan(1340);
      expect(Math.hypot(x2 - x1, y2 - y1)).toBeGreaterThan(3);
      expect(Math.max(y1, y2)).toBeGreaterThan(-150);
    }
  });
});
