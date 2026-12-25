// Day 1 units and costs (GDD §5). Each recipe uses one unit of each ingredient.
export const ingredients = [
  { id: 'tea', name: 'Чай', unitCostMinor: 500 },
  { id: 'water', name: 'Вода', unitCostMinor: 100 },
  { id: 'bread', name: 'Хліб', unitCostMinor: 700 },
  { id: 'cheese', name: 'Сир', unitCostMinor: 1100 },
  { id: 'eggs', name: 'Яйця', unitCostMinor: 1800 },
  { id: 'butter', name: 'Масло', unitCostMinor: 600 },
] as const;

export type IngredientId = typeof ingredients[number]['id'];
