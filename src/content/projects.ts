// Building projects (GDD §3, §10; TR §3.3 «T27 rooms»). Money and times are TUNE.
// Node runs this file directly for validate:content.
import { startLayout, type Cell, type ChairSide, type Layout, type LayoutEntry, type Size, type ZoneId } from './layout.ts';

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
  /** The weathers that close it for the day: nobody is seated there and it draws nobody. */
  closedIn?: readonly string[];
  /** What the finished project adds to the layout. It moves nothing that is there. */
  adds: {
    /** New floor. With what its zone already has, it makes a rectangle again; a terrace lies beside the hall. */
    floor: Cell & Size & { zone: ZoneId | 'terrace' };
    /** New stations and tables, all standing on the new floor. */
    entries: readonly LayoutEntry[];
    /** The chair cell of each new table, where its guest sits. */
    seats: Readonly<Record<string, Cell>>;
    chairSides: Readonly<Record<string, ChairSide>>;
  };
}

const table = (number: number, x: number, y: number, anchorX: number, name = `Стіл ${number}`): LayoutEntry =>
  ({ id: `table-${number}`, name, zone: 'dining', position: { x, y }, footprint: { w: 1, h: 1 }, anchors: [{ x: anchorX, y }] });

export const projects: readonly Project[] = [
  {
    id: 'larger-hall', name: 'Більша зала', about: 'Ще чотири столики.',
    priceMinor: 350_000, days: 5, shiftCutPercent: 25, upkeepMinor: 8_000, demandPercent: 150,
    adds: {
      // The hall grows away from the door, which stays on its outer wall.
      floor: { zone: 'dining', x: 6, y: 8, w: 6, h: 3 },
      entries: [table(3, 7, 8, 6), table(4, 10, 8, 11), table(5, 7, 10, 6), table(6, 10, 10, 11)],
      seats: { 'table-3': { x: 7, y: 7 }, 'table-4': { x: 9, y: 8 }, 'table-5': { x: 7, y: 9 }, 'table-6': { x: 9, y: 10 } },
      chairSides: { 'table-3': 'right', 'table-4': 'left', 'table-5': 'right', 'table-6': 'left' },
    },
  },
  {
    id: 'terrace', name: 'Тераса', about: 'Два столики надворі. У дощ і мороз зачинена.',
    priceMinor: 150_000, days: 3, shiftCutPercent: 10, upkeepMinor: 1_000, demandPercent: 125, closedIn: ['rain', 'frost'],
    adds: {
      // Outside the wall with the door, clear of the floor the larger hall takes.
      floor: { zone: 'terrace', x: 12, y: 3, w: 3, h: 5 },
      entries: [table(7, 13, 5, 14, 'Стіл 7'), table(8, 13, 7, 14, 'Стіл 8')],
      seats: { 'table-7': { x: 13, y: 4 }, 'table-8': { x: 12, y: 7 } },
      // Table 7's chair is past it from the hall's door, or its guest would sit in the doorway on the screen.
      chairSides: { 'table-7': 'right', 'table-8': 'left' },
    },
  },
];

export const findProject = (projectId: string) => projects.find(({ id }) => id === projectId);

/** The start layout with these projects finished. */
export function layoutWith(finished: readonly Project[]): Layout {
  const layout = structuredClone(startLayout) as Layout & { entries: LayoutEntry[] };
  for (const { adds } of finished) {
    const { zone: id, ...floor } = adds.floor;
    if (id === 'terrace') layout.terrace = floor;
    else {
      const zone = layout.zones[id];
      const x = Math.min(zone.x, floor.x), y = Math.min(zone.y, floor.y);
      const right = Math.max(zone.x + zone.w, floor.x + floor.w), bottom = Math.max(zone.y + zone.h, floor.y + floor.h);
      layout.zones[id] = { x, y, w: right - x, h: bottom - y };
    }
    layout.size = { w: Math.max(layout.size.w, floor.x + floor.w), h: Math.max(layout.size.h, floor.y + floor.h) };
    layout.entries.push(...structuredClone(adds.entries));
    Object.assign(layout.guestCells.seats, structuredClone(adds.seats));
    Object.assign(layout.guestCells.chairSides, structuredClone(adds.chairSides));
  }
  return layout;
}
