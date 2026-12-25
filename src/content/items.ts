/** Equipment available in the night shop (prices in minor currency). */
export interface Item { id: string; name: string; priceMinor: number }
export const items: readonly Item[] = [
  { id: 'breakfast-book', name: 'Книга «Домашні сніданки»', priceMinor: 30_000 },
  { id: 'chalkboard', name: 'Дошка', priceMinor: 25_000 },
  { id: 'comfy-chairs', name: 'Зручні стільці', priceMinor: 25_000 },
];
