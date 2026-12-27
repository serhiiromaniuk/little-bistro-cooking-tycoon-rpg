/** P(R) is a straight line between these points of rating and factor (GDD §7, TUNE). */
const RATING_POINTS = [[0, 0.3], [50, 0.7], [65, 1], [80, 1.25], [100, 1.5]] as const;

export function ratingFactor(reputation: number): number {
  const next = RATING_POINTS.findIndex(([rating]) => rating >= reputation);
  if (next <= 0) return next ? RATING_POINTS.at(-1)![1] : RATING_POINTS[0][1];
  const [from, low] = RATING_POINTS[next - 1]!, [to, high] = RATING_POINTS[next]!;
  return low + (high - low) * (reputation - from) / (to - from);
}

/** What the rooms and the staff draw on top counts only as far as the rating lets it (TUNE). */
export const gatedAttraction = (reputation: number, attraction: number): number =>
  1 + Math.max(0, Math.min(1, (reputation - 40) / 25)) * (attraction - 1);

/**
 * Guests per game hour at a given minute of the day (TR §3.3 «T16 day»). `attraction` is the product of
 * what the open rooms and the staff on shift draw. Tables set no ceiling: the line and patience do.
 */
export function flow(reputation: number, dishes: number, minute: number, attraction = 1): number {
  const menu = Math.max(0.8, Math.min(1.3, 1 + 0.06 * (dishes - 3)));
  const wave = (minute >= 12 * 60 && minute < 14 * 60) || (minute >= 18 * 60 && minute < 20 * 60) ? 1.5 : 0.75;
  return 2 * ratingFactor(reputation) * menu * wave * gatedAttraction(reputation, attraction);
}

/** Integrate flow from 09:00; emit the tick at each half-guest threshold. */
export function demandOffsets(reputation: number, dishes: number, duration: number, attraction = 1): number[] {
  const offsets: number[] = [];
  let total = 0;
  for (let tick = 1; tick <= duration; tick++) {
    total += flow(reputation, dishes, 9 * 60 + Math.floor((tick - 1) / 20), attraction) / 1200;
    if (total + 1e-10 >= offsets.length + 0.5) offsets.push(tick);
  }
  return offsets;
}
