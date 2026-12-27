// How the player makes the bistro their own (Roadmap §8, GDD §9). Numbers are TUNE.
// Node may run content files directly, so keep this one free of runtime imports.

export const DEFAULT_BISTRO_NAME = 'Маленьке бістро';

export type DecorCategory = 'green' | 'light' | 'wall' | 'comfort';

/** The most atmosphere the pieces of one category give together, however many stand. */
export const decorCategories: readonly { id: DecorCategory; name: string; cap: number }[] = [
  { id: 'green', name: 'Зелень', cap: 10 },
  { id: 'light', name: 'Світло', cap: 12 },
  { id: 'wall', name: 'Стіни', cap: 12 },
  { id: 'comfort', name: 'Затишок', cap: 16 },
];

/**
 * Each piece's own place on the dining room's back wall: how far along it, and whether it hangs on the
 * wall or stands on the floor in front. None of them blocks a cell. A floor piece looks a third of a
 * cell to the left of the wall behind it, so the window (x 8.5) keeps only low things under it, and
 * the wall's own lamps (x 7 and 9.4) stay bare.
 */
export const decorSpots: Readonly<Record<string, { x: number; wall?: true }>> = {
  plant: { x: 6.75 },
  ficus: { x: 11.6 },
  lamp: { x: 7.85 },
  sideboard: { x: 8.85 },
  'record-player': { x: 10.5 },
  garland: { x: 9, wall: true },
  painting: { x: 10.15, wall: true },
  'family-photos': { x: 6.48, wall: true },
};

/** A colour of the hall's floor or walls, as the two shades the room is painted with. */
export interface Colour { id: string; name: string; shades: readonly [string, string] }

/** The first of each is what a new game starts with. */
export const floorColours: readonly Colour[] = [
  { id: 'honey', name: 'Мед', shades: ['#cda980', '#dfbd94'] },
  { id: 'terracotta', name: 'Теракота', shades: ['#bb735a', '#cd8a6e'] },
  { id: 'walnut', name: 'Горіх', shades: ['#8f6a4f', '#a37d60'] },
  { id: 'cream', name: 'Вершки', shades: ['#ded0ae', '#ece1c4'] },
];
export const wallColours: readonly Colour[] = [
  { id: 'sage', name: 'Шавлія', shades: ['#a9c1a7', '#c4d4b8'] },
  { id: 'peach', name: 'Персик', shades: ['#dc9f7e', '#eebb9c'] },
  { id: 'sand', name: 'Пісок', shades: ['#cfb473', '#e3cc92'] },
  { id: 'rose', name: 'Троянда', shades: ['#c08a8e', '#d6a9ab'] },
];
