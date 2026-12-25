import type { IngredientId } from './ingredients.ts';

/** One unit replaces one unit; loss is quality points for each unit swapped (TUNE). */
export interface Substitute {
  ingredient: IngredientId;
  replacement: IngredientId;
  loss: number;
  note: string;
}

export const substitutes: readonly Substitute[] = [
  { ingredient: 'butter', replacement: 'oil', loss: 5, note: 'Олія замість масла змінить смак.' },
  { ingredient: 'oil', replacement: 'butter', loss: 5, note: 'Масло замість олії додасть вершкового смаку.' },
  { ingredient: 'cream', replacement: 'milk', loss: 8, note: 'З молоком соус буде легшим.' },
  { ingredient: 'milk', replacement: 'cream', loss: 5, note: 'З вершками страва буде густішою.' },
  { ingredient: 'mozzarella', replacement: 'cheese', loss: 8, note: 'Звичайний сир має інший смак.' },
  { ingredient: 'cheese', replacement: 'mozzarella', loss: 5, note: 'Моцарела має ніжніший смак.' },
  { ingredient: 'broth', replacement: 'water', loss: 10, note: 'На воді суп буде менш насиченим.' },
];
