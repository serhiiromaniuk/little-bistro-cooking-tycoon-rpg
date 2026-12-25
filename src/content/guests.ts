/** What a visit is judged by (GDD §7). */
export const factors = ['quality', 'speed', 'hospitality', 'atmosphere', 'price', 'reliability'] as const;
export type Factor = typeof factors[number];

/** Guest tuning from GDD §6. Budgets are in minor currency units; `likes` are dish tags; `weights` are percent (GDD §7). */
export const guestTypes = [
  { id: 'student', name: 'Студент', line: 'Що є ситне й недороге?', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', hearty: 'Обирає ситні страви' }, weight: 55, patienceSeconds: 90, budgetMin: 4000, budgetMax: 8000, returnChance: 70, likes: ['hearty'],
    weights: { quality: 20, speed: 15, hospitality: 10, atmosphere: 10, price: 35, reliability: 10 } },
  { id: 'grandma', name: 'Бабуся', line: 'Як пахне домашнім супом!', factLines: { returns: 'Повертає посуд до каси', leaves: 'Залишає посуд на столі', homely: 'Обирає домашні страви', traditional: 'Обирає традиційні страви' }, weight: 45, patienceSeconds: 120, budgetMin: 5000, budgetMax: 9500, returnChance: 20, likes: ['homely', 'traditional'],
    weights: { quality: 30, speed: 5, hospitality: 30, atmosphere: 15, price: 10, reliability: 10 } },
] as const;
/** Ticks a served guest eats before walking to the desk. TUNE. */
export const EATING_TICKS = 100;
export type GuestTypeId = typeof guestTypes[number]['id'];
