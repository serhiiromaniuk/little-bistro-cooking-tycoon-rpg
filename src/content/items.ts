/** A guest tips for a dish from the containers delivered within this many active ticks. */
export const PREP_TIP = { ticks: 600, minor: 2000 };

/** Equipment available in the night shop (prices in minor currency). */
export interface Item {
  id: string;
  name: string;
  priceMinor: number;
  /** The skill needed to buy it. */
  requires?: string;
  /** What a decoration adds to the room's atmosphere, in points of the GDD §7 score. */
  atmosphere?: number;
  /** How many percent sooner a chop is done, by hand or left alone. */
  chopCutPercent?: number;
}
export const items: readonly Item[] = [
  { id: 'breakfast-book', name: 'Книга «Домашні сніданки»', priceMinor: 30_000, requires: 'F05' },
  { id: 'italian-book', name: 'Книга італійської кухні', priceMinor: 30_000, requires: 'F05' },
  { id: 'containers', name: 'Контейнери', priceMinor: 25_000, requires: 'F07' },
  { id: 'chalkboard', name: 'Дошка', priceMinor: 25_000 },
  { id: 'auto-stop-list', name: 'Авто-стоп-лист', priceMinor: 180_000, requires: 'D12' },
  { id: 'comfy-chairs', name: 'Зручні стільці', priceMinor: 25_000 },
  { id: 'plant', name: 'Рослина', priceMinor: 8_000, atmosphere: 5 },
  { id: 'lamp', name: 'Лампа', priceMinor: 12_000, atmosphere: 8 },
  { id: 'record-player', name: 'Вініловий програвач', priceMinor: 45_000, atmosphere: 12 },
  { id: 'pro-knife', name: 'Професійний ніж', priceMinor: 45_000, requires: 'F01', chopCutPercent: 20 },
  { id: 'dishwasher', name: 'Посудомийка', priceMinor: 240_000, requires: 'F14' },
  { id: 'second-burner', name: 'Друга конфорка', priceMinor: 80_000 },
  { id: 'e-queue', name: 'Електронна черга', priceMinor: 120_000, requires: 'D11' },
];
