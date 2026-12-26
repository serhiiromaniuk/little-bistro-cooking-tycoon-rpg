// Building projects (GDD §3, §10; TR §3.3 «T27 rooms»). Money and times are TUNE.
// Node runs this file directly for validate:content.
import { startLayout, type Cell, type Layout, type LayoutEntry, type Size, type ZoneId } from './layout.ts';

export interface Project {
  id: string;
  name: string;
  /** What the player gets, said before buying. */
  about: string;
  /** Paid once, at the start. */
  priceMinor: number;
  /** Open days of work. */
  days: number;
  /** How many percent of the shift the works take. */
  shiftCutPercent: number;
  /** What the finished rooms cost a day. */
  upkeepMinor: number;
  /** How many percent of the usual visitors the finished project draws; more than 100 is a gain. */
  demandPercent: number;
  /** What the finished project adds to the layout. It moves nothing that is there. */
  adds: {
    /** New floor. With what its zone already has, it makes a rectangle again. */
    floor: Cell & Size & { zone: ZoneId };
    /** New stations and tables, all standing on the new floor. */
    entries: readonly LayoutEntry[];
    /** Where the guest of each new table sits. */
    seats: Readonly<Record<string, Cell>>;
    /** New places at the end of the queue, in order. */
    queue: readonly Cell[];
  };
}

const table = (number: number, x: number, y: number, anchorX: number): LayoutEntry =>
  ({ id: `table-${number}`, name: `Стіл ${number}`, zone: 'dining', position: { x, y }, footprint: { w: 1, h: 1 }, anchors: [{ x: anchorX, y }] });

export const projects: readonly Project[] = [
  {
    id: 'larger-hall', name: 'Більша зала', about: 'Ще чотири столики та два місця в черзі.',
    priceMinor: 350_000, days: 5, shiftCutPercent: 25, upkeepMinor: 8_000, demandPercent: 150,
    adds: {
      // The hall grows away from the door, which stays on its outer wall.
      floor: { zone: 'dining', x: 6, y: 8, w: 6, h: 3 },
      entries: [table(3, 7, 8, 6), table(4, 10, 8, 11), table(5, 7, 10, 6), table(6, 10, 10, 11)],
      seats: { 'table-3': { x: 8, y: 8 }, 'table-4': { x: 9, y: 8 }, 'table-5': { x: 8, y: 10 }, 'table-6': { x: 9, y: 10 } },
      queue: [{ x: 11, y: 0 }, { x: 10, y: 0 }],
    },
  },
];

export const findProject = (projectId: string) => projects.find(({ id }) => id === projectId);

/** The start layout with these projects finished. */
export function layoutWith(finished: readonly Project[]): Layout {
  const layout = structuredClone(startLayout) as Layout & { entries: LayoutEntry[]; guestCells: { queue: Cell[] } };
  for (const { adds } of finished) {
    const { zone: id, ...floor } = adds.floor;
    const zone = layout.zones[id];
    const x = Math.min(zone.x, floor.x), y = Math.min(zone.y, floor.y);
    const right = Math.max(zone.x + zone.w, floor.x + floor.w), bottom = Math.max(zone.y + zone.h, floor.y + floor.h);
    layout.zones[id] = { x, y, w: right - x, h: bottom - y };
    layout.size = { w: Math.max(layout.size.w, right), h: Math.max(layout.size.h, bottom) };
    layout.entries.push(...structuredClone(adds.entries));
    Object.assign(layout.guestCells.seats, structuredClone(adds.seats));
    layout.guestCells.queue.push(...structuredClone(adds.queue));
  }
  return layout;
}
