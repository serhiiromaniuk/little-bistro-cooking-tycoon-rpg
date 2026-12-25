// Day 1 units and costs (GDD §5). Each recipe uses one unit of each ingredient.
export const ingredients = [
  { id: 'tea', unitCostMinor: 500 },
  { id: 'water', unitCostMinor: 100 },
  { id: 'bread', unitCostMinor: 700 },
  { id: 'cheese', unitCostMinor: 1100 },
  { id: 'eggs', unitCostMinor: 1800 },
  { id: 'butter', unitCostMinor: 600 },
] as const;

export type IngredientId = typeof ingredients[number]['id'];
