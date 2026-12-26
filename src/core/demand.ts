/** Guests per game hour at a given minute of the day (TR §3.3 «T16 day»). */
export function flow(reputation: number, dishes: number, tables: number, minute: number, attraction = 1): number {
  const menu = Math.max(0.8, Math.min(1.3, 1 + 0.06 * (dishes - 3)));
  const wave = (minute >= 12 * 60 && minute < 14 * 60) || (minute >= 18 * 60 && minute < 20 * 60) ? 1.5 : 0.75;
  return Math.min(2 * (0.5 + reputation / 130) * menu * wave * attraction, 1.8 * tables);
}

/** Integrate flow from 09:00; emit the tick at each half-guest threshold. */
export function demandOffsets(reputation: number, dishes: number, tables: number, duration: number, attraction = 1): number[] {
  const offsets: number[] = [];
  let total = 0;
  for (let tick = 1; tick <= duration; tick++) {
    total += flow(reputation, dishes, tables, 9 * 60 + Math.floor((tick - 1) / 20), attraction) / 1200;
    if (total + 1e-10 >= offsets.length + 0.5) offsets.push(tick);
  }
  return offsets;
}
