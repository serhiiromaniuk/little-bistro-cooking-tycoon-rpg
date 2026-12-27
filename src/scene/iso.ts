// Pure isometric math (TR §3.3). No Phaser import.

export interface Point {
  x: number;
  y: number;
}

export interface IsoView {
  tileW: number;
  tileH: number;
  /** Screen position of the world origin. */
  offsetX: number;
  offsetY: number;
  zoom: number;
}

/** The world of the game, 960×540 units. The art is rendered on this grid. */
export const view: IsoView = { tileW: 64, tileH: 32, offsetX: 400, offsetY: 105, zoom: 1 };

export function project(world: Point, view: IsoView): Point {
  return {
    x: view.offsetX + ((world.x - world.y) * view.tileW / 2) * view.zoom,
    y: view.offsetY + ((world.x + world.y) * view.tileH / 2) * view.zoom,
  };
}

export function unproject(screen: Point, view: IsoView): Point {
  const across = (screen.x - view.offsetX) / view.zoom / (view.tileW / 2); // x - y
  const down = (screen.y - view.offsetY) / view.zoom / (view.tileH / 2); // x + y
  return { x: (down + across) / 2, y: (down - across) / 2 };
}

export interface DepthKey {
  depth: number;
  id: string;
}

export function depthKey(foot: Point, id: string): DepthKey {
  return { depth: foot.x + foot.y, id };
}

/** Back to front. Equal depths are ordered by ID so the result never depends on input order. */
export function compareDepth(a: DepthKey, b: DepthKey): number {
  if (a.depth !== b.depth) return a.depth - b.depth;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}
