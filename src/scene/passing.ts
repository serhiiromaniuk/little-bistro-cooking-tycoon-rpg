import type { Point } from './iso';

type Walker = { id: string; foot: Point; step: { dx: number; dy: number } | null };

/** Draw opposing walkers on the right of their shared line, easing back onto it after passing. */
export function passingFeet(people: readonly Walker[]): Map<string, Point> {
  const result = new Map(people.map(({ id, foot }) => [id, { ...foot }]));
  for (const person of people) {
    const step = person.step;
    if (!step) continue;
    let weight = 0;
    for (const other of people) {
      if (!other.step || other.id === person.id || other.step.dx !== -step.dx || other.step.dy !== -step.dy) continue;
      const x = other.foot.x - person.foot.x, y = other.foot.y - person.foot.y;
      const along = x * step.dx + y * step.dy;
      const across = Math.abs(x * step.dy - y * step.dx);
      if (across > 0.05) continue;
      const t = Math.max(0, Math.min(1, (1.5 - Math.abs(along)) / 0.75));
      weight = Math.max(weight, t * t * (3 - 2 * t));
    }
    const foot = result.get(person.id)!;
    foot.x -= step.dy * weight / 4;
    foot.y += step.dx * weight / 4;
  }
  return result;
}
