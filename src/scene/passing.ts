import type { Point } from './iso';

type Walker = { id: string; type?: string; foot: Point; step: { dx: number; dy: number } | null };

/** Half the side of the square of floor a body takes, in cells. A couple is two people on one foot. */
export const halfBody = ({ type }: { type?: string }) => type === 'couple' ? 0.43 : 0.36;
/** Cells a drawn foot may move sideways in a game tick: a little faster than the easing asks for. */
const SIDESTEP = 0.3;

/** How far off their line each walker should be drawn: to their right, so that the two bodies share no floor. */
function sidesteps(people: readonly Walker[]): Map<string, Point> {
  return new Map(people.map(person => {
    const step = person.step;
    let aside = 0;
    for (const other of step ? people : []) {
      if (!other.step || other.id === person.id || other.step.dx !== -step!.dx || other.step.dy !== -step!.dy) continue;
      const x = other.foot.x - person.foot.x, y = other.foot.y - person.foot.y;
      const along = x * step!.dx + y * step!.dy;
      const across = Math.abs(x * step!.dy - y * step!.dx);
      if (across > 0.05) continue;
      // Fully aside before the two boxes can meet, back on the line well after.
      const t = Math.max(0, Math.min(1, (2.75 - Math.abs(along)) / 1.5));
      aside = Math.max(aside, t * t * (3 - 2 * t) * (halfBody(person) + halfBody(other)) / 2);
    }
    return [person.id, step && aside ? { x: -step.dy * aside, y: step.dx * aside } : { x: 0, y: 0 }];
  }));
}

/** Where walkers are drawn. It remembers the sidesteps, so a turn or a stop beside somebody does not jump. */
export class Passing {
  private offsets = new Map<string, Point>();
  private last = 0;

  /**
   * The drawn feet at this game time, in ticks and their fraction: the clock the walks run on.
   * Somebody new is drawn where they belong at once.
   */
  feet(people: readonly Walker[], time: number): Map<string, Point> {
    const reach = Math.abs(time - this.last) * SIDESTEP, targets = sidesteps(people), offsets = new Map<string, Point>();
    const result = new Map(people.map(({ id, foot }) => {
      const to = targets.get(id)!, from = this.offsets.get(id) ?? to;
      const x = to.x - from.x, y = to.y - from.y, far = Math.hypot(x, y);
      const share = far > reach ? reach / far : 1;
      const offset = { x: from.x + x * share, y: from.y + y * share };
      offsets.set(id, offset);
      return [id, { x: foot.x + offset.x, y: foot.y + offset.y }];
    }));
    this.offsets = offsets;
    this.last = time;
    return result;
  }
}
