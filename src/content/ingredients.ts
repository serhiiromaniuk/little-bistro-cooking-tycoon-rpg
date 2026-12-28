// Ingredient units and costs (TR §3.3). Each recipe uses one unit of each ingredient. `shelfDays` is how
// many days after the night it was bought a unit can still be used (§3.3 «T25 expiry»); null keeps forever.
export const ingredients = [
  { id: 'tea', name: 'Чай', unitCostMinor: 500, shelfDays: null },
  { id: 'water', name: 'Вода', unitCostMinor: 100, shelfDays: null },
  { id: 'bread', name: 'Хліб', unitCostMinor: 700, shelfDays: 2 },
  { id: 'cheese', name: 'Сир', unitCostMinor: 1100, shelfDays: 7 },
  { id: 'eggs', name: 'Яйця', unitCostMinor: 1800, shelfDays: 7 },
  { id: 'butter', name: 'Масло', unitCostMinor: 600, shelfDays: 10 },
  { id: 'tomato', name: 'Томат', unitCostMinor: 1200, shelfDays: 4 },
  { id: 'cucumber', name: 'Огірок', unitCostMinor: 900, shelfDays: 4 },
  { id: 'oil', name: 'Олія', unitCostMinor: 500, shelfDays: null },
  { id: 'pasta', name: 'Паста', unitCostMinor: 1800, shelfDays: null },
  { id: 'carrot', name: 'Морква', unitCostMinor: 700, shelfDays: 8 },
  { id: 'potato', name: 'Картопля', unitCostMinor: 800, shelfDays: 10 },
  { id: 'broth', name: 'Бульйон', unitCostMinor: 1300, shelfDays: 5 },
  { id: 'flour', name: 'Борошно', unitCostMinor: 400, shelfDays: null },
  { id: 'milk', name: 'Молоко', unitCostMinor: 400, shelfDays: 3 },
  { id: 'mozzarella', name: 'Моцарела', unitCostMinor: 1200, shelfDays: 12 },
  { id: 'basil', name: 'Базилік', unitCostMinor: 200, shelfDays: 12 },
  { id: 'mushrooms', name: 'Печериці', unitCostMinor: 900, shelfDays: 12 },
  { id: 'cream', name: 'Вершки', unitCostMinor: 700, shelfDays: 12 },
] as const;

export type IngredientId = typeof ingredients[number]['id'];
