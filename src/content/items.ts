import type { DecorCategory } from './decor.ts';

/** A guest tips for a dish from the containers delivered within this many active ticks. */
export const PREP_TIP = { ticks: 600, minor: 3000 };

/** Equipment available in the night shop (prices in minor currency). */
export interface Item {
  id: string;
  name: string;
  priceMinor: number;
  /** The skill needed to buy it. */
  requires?: string;
  /** What a decoration adds to the room's atmosphere, in points of the GDD §7 score. */
  atmosphere?: number;
  /** Which ceiling a decoration shares; every decoration has one. */
  category?: DecorCategory;
  /** How many percent sooner a chop is done, by hand or left alone. */
  chopCutPercent?: number;
}
export const items: readonly Item[] = [
  { id: 'breakfast-book', name: 'Книга «Домашні сніданки»', priceMinor: 30_000, requires: 'F05' },
  { id: 'italian-book', name: 'Книга італійської кухні', priceMinor: 25_000, requires: 'F05' },
  { id: 'containers', name: 'Контейнери', priceMinor: 25_000, requires: 'F07' },
  { id: 'chalkboard', name: 'Дошка', priceMinor: 25_000 },
  { id: 'auto-stop-list', name: 'Авто-стоп-лист', priceMinor: 180_000, requires: 'D12' },
  { id: 'comfy-chairs', name: 'Зручні стільці', priceMinor: 25_000 },
  { id: 'plant', name: 'Рослина', priceMinor: 8_000, category: 'green', atmosphere: 5 },
  { id: 'ficus', name: 'Великий фікус', priceMinor: 18_000, requires: 'D01', category: 'green', atmosphere: 8 },
  { id: 'lamp', name: 'Лампа', priceMinor: 12_000, category: 'light', atmosphere: 8 },
  { id: 'garland', name: 'Гірлянда', priceMinor: 15_000, requires: 'D03', category: 'light', atmosphere: 7 },
  { id: 'family-photos', name: 'Сімейні фото', priceMinor: 10_000, category: 'wall', atmosphere: 6 },
  { id: 'painting', name: 'Картина з соняхами', priceMinor: 35_000, requires: 'D02', category: 'wall', atmosphere: 10 },
  { id: 'record-player', name: 'Вініловий програвач', priceMinor: 45_000, category: 'comfort', atmosphere: 12 },
  { id: 'sideboard', name: 'Бабусин буфет', priceMinor: 40_000, requires: 'F05', category: 'comfort', atmosphere: 10 },
  { id: 'pro-knife', name: 'Професійний ніж', priceMinor: 45_000, requires: 'F01', chopCutPercent: 20 },
  { id: 'dishwasher', name: 'Посудомийка', priceMinor: 240_000, requires: 'F14' },
  { id: 'second-burner', name: 'Друга конфорка', priceMinor: 80_000 },
  { id: 'e-queue', name: 'Електронна черга', priceMinor: 120_000, requires: 'D11' },
];
