// Start layout (GDD §4) on a square grid: x grows to screen right-down, y to left-down.
// Node runs this file directly for validate:content, so keep it free of runtime imports but JSON.
import kitchenProps from './props.json' with { type: 'json' };

export type ZoneId = 'kitchen' | 'dining';

/** The places a pan can go; the second is there only once its burner is bought. */
export const STOVE_SLOTS = ['stove', 'stove2'] as const;
export type StoveSlot = typeof STOVE_SLOTS[number];

export interface Cell {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface LayoutEntry {
  id: string;
  /** What it is called when the active hero arrives, and by hints. */
  name: string;
  /** The name in the list «Місця й дії», where two places share one. */
  listName?: string;
  /** What a tap says when the hero has nothing to do there. */
  idle?: string;
  zone: ZoneId;
  /** Cell of the footprint with the lowest x and y. */
  position: Cell;
  footprint: Size;
  /** Free cells where an actor stands to use the entry. */
  anchors: readonly Cell[];
  /** The equipment that puts it in the room; without it the entry is neither seen nor used. */
  item?: string;
}

export type ChairSide = 'left' | 'right';

export interface Layout {
  size: Size;
  zones: Record<ZoneId, Cell & Size>;
  /** Open floor outside, beyond the hall's own rectangle. It belongs to the hall. */
  terrace?: Cell & Size;
  entries: readonly LayoutEntry[];
  /** Crates, sacks and the like baked into the room's picture (art/rooms.py). Nobody sets foot on their cells. */
  props: readonly (Cell & { kind: string })[];
  guestCells: { door: Cell; queue: readonly Cell[]; /** The chair of each table: furniture, so only its own guest sets foot there. */ seats: Readonly<Record<string, Cell>>; chairSides: Readonly<Record<string, ChairSide>>; desk: Cell; /** Where the next payers stand, in order, while the desk is taken. */ deskNext: readonly Cell[]; /** The way from the door up beside the line: nobody is left to rest on it. */ aisle: readonly Cell[] };
}

/** Whether a cell is floor of this zone, built or not as the layout has it. */
export function inArea({ zones, terrace }: Pick<Layout, 'zones' | 'terrace'>, zone: ZoneId, { x, y }: Cell): boolean {
  const holds = (area: Cell & Size) => x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h;
  return holds(zones[zone]) || (zone === 'dining' && terrace !== undefined && holds(terrace));
}

const one: Size = { w: 1, h: 1 };

export const startLayout: Layout = {
  size: { w: 12, h: 8 },
  props: kitchenProps,
  zones: {
    kitchen: { x: 0, y: 0, w: 6, h: 8 },
    dining: { x: 6, y: 0, w: 6, h: 8 },
  },
  guestCells: { door: { x: 10, y: 3 }, queue: [{ x: 10, y: 2 }, { x: 10, y: 1 }, { x: 11, y: 1 }, { x: 11, y: 0 }, { x: 10, y: 0 }], seats: { 'table-1': { x: 8, y: 1 }, 'table-2': { x: 8, y: 4 } }, chairSides: { 'table-1': 'right', 'table-2': 'right' }, desk: { x: 9, y: 6 }, deskNext: [{ x: 9, y: 7 }, { x: 8, y: 7 }], aisle: [{ x: 9, y: 3 }, { x: 9, y: 2 }, { x: 9, y: 1 }, { x: 9, y: 0 }] },
  entries: [
    // Food along the back wall, then the left wall in one run: sink, drainer, counter, tea corner, shelf.
    { id: 'dry-shelf', name: 'Продукти', listName: 'Продукти · полиці', idle: 'Тут беруть продукти для замовлення', zone: 'kitchen', position: { x: 0, y: 0 }, footprint: one, anchors: [{ x: 0, y: 1 }] },
    { id: 'fridge', name: 'Продукти', listName: 'Продукти · холодильник', idle: 'Тут беруть продукти для замовлення', zone: 'kitchen', position: { x: 1, y: 0 }, footprint: one, anchors: [{ x: 1, y: 1 }] },
    { id: 'cutting-board', name: 'Дошка', idle: 'Тут нарізають. Зараз нічого різати', zone: 'kitchen', position: { x: 2, y: 0 }, footprint: one, anchors: [{ x: 2, y: 1 }] },
    { id: 'stove', name: 'Плита', idle: 'Тут готують гаряче', zone: 'kitchen', position: { x: 3, y: 0 }, footprint: one, anchors: [{ x: 3, y: 1 }] },
    { id: 'stove2', name: 'Плита 2', idle: 'Тут готують гаряче', zone: 'kitchen', position: { x: 4, y: 0 }, footprint: one, anchors: [{ x: 4, y: 1 }], item: 'second-burner' },
    { id: 'sink', name: 'Мийка', idle: 'Тут миють брудний посуд', zone: 'kitchen', position: { x: 0, y: 2 }, footprint: one, anchors: [{ x: 1, y: 2 }] },
    { id: 'drainer', name: 'Сушарка', idle: 'Тут сохне помитий посуд', zone: 'kitchen', position: { x: 0, y: 3 }, footprint: one, anchors: [{ x: 1, y: 3 }] },
    { id: 'counter', name: 'Стільниця', idle: 'Тут збирають страву й викладають на тарілку', zone: 'kitchen', position: { x: 0, y: 4 }, footprint: one, anchors: [{ x: 1, y: 4 }] },
    { id: 'tea-corner', name: 'Чай', idle: 'Чайний куток: чайник і заварка', zone: 'kitchen', position: { x: 0, y: 5 }, footprint: one, anchors: [{ x: 1, y: 5 }] },
    { id: 'shelf', name: 'Полиця', idle: 'Сюди можна відкласти ще не викладену страву', zone: 'kitchen', position: { x: 0, y: 6 }, footprint: one, anchors: [{ x: 1, y: 6 }] },
    // The pass and the rack stand on the shared border: kitchen-side anchors first, then the dining side.
    { id: 'pass', name: 'Видача', idle: 'Сюди Лев ставить готове, звідси забирає Міра', zone: 'kitchen', position: { x: 5, y: 2 }, footprint: { w: 1, h: 2 }, anchors: [{ x: 4, y: 2 }, { x: 4, y: 3 }, { x: 6, y: 2 }, { x: 6, y: 3 }] },
    { id: 'rack', name: 'Брудне', idle: 'Гості лишають тут посуд', zone: 'kitchen', position: { x: 5, y: 4 }, footprint: one, anchors: [{ x: 4, y: 4 }, { x: 6, y: 4 }] },
    { id: 'table-1', name: 'Стіл 1', zone: 'dining', position: { x: 8, y: 2 }, footprint: one, anchors: [{ x: 7, y: 2 }] },
    { id: 'table-2', name: 'Стіл 2', zone: 'dining', position: { x: 8, y: 5 }, footprint: one, anchors: [{ x: 7, y: 5 }, { x: 8, y: 6 }] },
    // The door's cell (10,3) is only walked through: Mira greets from beside it.
    { id: 'entrance', name: 'Вхід', zone: 'dining', position: { x: 11, y: 3 }, footprint: one, anchors: [{ x: 9, y: 3 }] },
    { id: 'cash-desk', name: 'Каса', zone: 'dining', position: { x: 10, y: 6 }, footprint: one, anchors: [{ x: 10, y: 5 }] },
  ],
};
