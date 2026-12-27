// Start layout (GDD §4) on a square grid: x grows to screen right-down, y to left-down.
// Node runs this file directly for validate:content, so keep it free of runtime imports.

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
  /** What its sign says and what hints call it. */
  name: string;
  /** The sign's second line: what is done there. */
  does?: string;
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

export interface Layout {
  size: Size;
  zones: Record<ZoneId, Cell & Size>;
  /** Open floor outside, beyond the hall's own rectangle. It belongs to the hall. */
  terrace?: Cell & Size;
  entries: readonly LayoutEntry[];
  guestCells: { door: Cell; queue: readonly Cell[]; seats: Readonly<Record<string, Cell>>; desk: Cell };
}

/** Whether a cell is floor of this zone, built or not as the layout has it. */
export function inArea({ zones, terrace }: Pick<Layout, 'zones' | 'terrace'>, zone: ZoneId, { x, y }: Cell): boolean {
  const holds = (area: Cell & Size) => x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h;
  return holds(zones[zone]) || (zone === 'dining' && terrace !== undefined && holds(terrace));
}

const one: Size = { w: 1, h: 1 };

export const startLayout: Layout = {
  size: { w: 12, h: 8 },
  zones: {
    kitchen: { x: 0, y: 0, w: 6, h: 8 },
    dining: { x: 6, y: 0, w: 6, h: 8 },
  },
  guestCells: { door: { x: 10, y: 3 }, queue: [{ x: 10, y: 2 }, { x: 10, y: 1 }, { x: 11, y: 1 }, { x: 11, y: 0 }, { x: 10, y: 0 }], seats: { 'table-1': { x: 9, y: 2 }, 'table-2': { x: 9, y: 5 } }, desk: { x: 9, y: 6 } },
  entries: [
    { id: 'fridge', name: 'Холодильник', idle: 'Продукти беруться звідси самі', zone: 'kitchen', position: { x: 1, y: 0 }, footprint: one, anchors: [{ x: 1, y: 1 }] },
    { id: 'cutting-board', name: 'Дошка', does: 'нарізати', idle: 'Тут нарізають. Зараз нічого різати', zone: 'kitchen', position: { x: 2, y: 0 }, footprint: one, anchors: [{ x: 2, y: 1 }] },
    { id: 'stove', name: 'Плита', does: 'готувати', idle: 'Тут готують гаряче', zone: 'kitchen', position: { x: 3, y: 0 }, footprint: one, anchors: [{ x: 3, y: 1 }] },
    { id: 'stove2', name: 'Плита 2', does: 'готувати', idle: 'Тут готують гаряче', zone: 'kitchen', position: { x: 4, y: 0 }, footprint: one, anchors: [{ x: 4, y: 1 }], item: 'second-burner' },
    { id: 'sink', name: 'Мийка', does: 'помити', idle: 'Тут миють брудний посуд', zone: 'kitchen', position: { x: 0, y: 2 }, footprint: one, anchors: [{ x: 1, y: 2 }] },
    { id: 'counter', name: 'Стільниця', does: 'зібрати, викласти', idle: 'Тут збирають страву й викладають на тарілку', zone: 'kitchen', position: { x: 0, y: 4 }, footprint: { w: 1, h: 2 }, anchors: [{ x: 1, y: 4 }] },
    // The pass is the shared border: the first anchor is the kitchen side, the second the dining side.
    { id: 'pass', name: 'Видача', does: 'Лев → Міра', idle: 'Сюди Лев ставить готове, звідси забирає Міра', zone: 'kitchen', position: { x: 5, y: 2 }, footprint: { w: 1, h: 2 }, anchors: [{ x: 4, y: 2 }, { x: 6, y: 2 }] },
    { id: 'table-1', name: 'Стіл 1', zone: 'dining', position: { x: 8, y: 2 }, footprint: one, anchors: [{ x: 7, y: 2 }] },
    { id: 'table-2', name: 'Стіл 2', zone: 'dining', position: { x: 8, y: 5 }, footprint: one, anchors: [{ x: 8, y: 4 }] },
    { id: 'entrance', name: 'Вхід', zone: 'dining', position: { x: 11, y: 3 }, footprint: one, anchors: [{ x: 10, y: 3 }] },
    { id: 'cash-desk', name: 'Каса', zone: 'dining', position: { x: 10, y: 6 }, footprint: one, anchors: [{ x: 10, y: 5 }] },
    { id: 'dish-return', name: 'Повернення посуду', idle: 'Гості лишають тут посуд', zone: 'dining', position: { x: 6, y: 4 }, footprint: one, anchors: [{ x: 7, y: 4 }] },
  ],
};
