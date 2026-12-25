/** Guest tuning from GDD §6. Budgets are in minor currency units; `likes` are dish tags. */
export const guestTypes = [
  { id: 'student', weight: 55, patienceSeconds: 90, budgetMin: 4000, budgetMax: 8000, returnChance: 70, likes: ['hearty'] },
  { id: 'grandma', weight: 45, patienceSeconds: 120, budgetMin: 5000, budgetMax: 9500, returnChance: 20, likes: ['homely', 'traditional'] },
] as const;
/** Ticks a served guest eats before walking to the desk. TUNE. */
export const EATING_TICKS = 100;
export type GuestTypeId = typeof guestTypes[number]['id'];
