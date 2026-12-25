// Ingredient units and costs (TR §3.3). Each recipe uses one unit of each ingredient.
export const ingredients = [
  { id: 'tea', name: 'Чай', unitCostMinor: 500 },
  { id: 'water', name: 'Вода', unitCostMinor: 100 },
  { id: 'bread', name: 'Хліб', unitCostMinor: 700 },
  { id: 'cheese', name: 'Сир', unitCostMinor: 1100 },
  { id: 'eggs', name: 'Яйця', unitCostMinor: 1800 },
  { id: 'butter', name: 'Масло', unitCostMinor: 600 },
  { id: 'tomato', name: 'Томат', unitCostMinor: 1200 },
  { id: 'cucumber', name: 'Огірок', unitCostMinor: 900 },
  { id: 'oil', name: 'Олія', unitCostMinor: 500 },
  { id: 'pasta', name: 'Паста', unitCostMinor: 1800 },
  { id: 'carrot', name: 'Морква', unitCostMinor: 700 },
  { id: 'potato', name: 'Картопля', unitCostMinor: 800 },
  { id: 'broth', name: 'Бульйон', unitCostMinor: 1300 },
  { id: 'flour', name: 'Борошно', unitCostMinor: 400 },
  { id: 'milk', name: 'Молоко', unitCostMinor: 400 },
] as const;

export type IngredientId = typeof ingredients[number]['id'];
