// Dishes cooked over heat (TR §3.3, T12; windows from GDD §5). All numbers are TUNE.
// Node runs this file directly for validate:content, so keep it free of runtime imports.

export interface Dish {
  id: string;
  /** Shown to the player. */
  name: string;
  /** Ticks on the stove before it is ready. */
  heatingTicks: number;
  /** Ticks it then stays at full doneness. */
  readyTicks: number;
  /** Ticks it then loses doneness, before it is burnt. */
  overcookingTicks: number;
}

/** R1 has one dish, so the stove always takes the first. */
export const dishes: readonly Dish[] = [
  { id: 'fried-eggs', name: 'Яєчня', heatingTicks: 120, readyTicks: 80, overcookingTicks: 80 },
];

export function findDish(id: string): Dish | undefined {
  return dishes.find((dish) => dish.id === id);
}
