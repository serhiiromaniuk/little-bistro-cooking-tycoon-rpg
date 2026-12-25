// The room as it stands: the start layout with the finished projects (TR §3.3 «T27 rooms»).
import type { Layout } from '../content/layout.ts';
import { layoutWith, projects } from '../content/projects.ts';
import { createPaths } from './paths.ts';
import type { GameState } from './state.ts';

/**
 * Everything the room can ever have. A project moves nothing and no floor changes its zone, so what
 * an entry or a cell is can be asked of this; whether it is there yet is asked of `roomOf`.
 */
export const wholeRoom: Layout = layoutWith(projects);

export const findEntry = (targetId: string) => wholeRoom.entries.find(({ id }) => id === targetId);
export const isTable = (targetId: string): boolean => Object.hasOwn(wholeRoom.guestCells.seats, targetId);

const rooms = new Map<string, { layout: Layout; paths: ReturnType<typeof createPaths> }>();

/** The layout of a state and the routes over it, made once for each set of finished projects. */
export function roomOf({ built }: Pick<GameState, 'built'>) {
  const key = built.join();
  let room = rooms.get(key);
  if (!room) {
    const layout = layoutWith(projects.filter(({ id }) => built.includes(id)));
    rooms.set(key, room = { layout, paths: createPaths(layout) });
  }
  return room;
}
