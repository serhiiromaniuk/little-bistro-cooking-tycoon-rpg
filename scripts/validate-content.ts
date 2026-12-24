/// <reference types="node" />
import { startLayout, type Cell, type Layout, type Size } from '../src/content/layout.ts';

function isInside(cell: Cell, area: Cell & Size): boolean {
  return cell.x >= area.x && cell.y >= area.y && cell.x < area.x + area.w && cell.y < area.y + area.h;
}

export function validateLayout(layout: Layout): string[] {
  const errors: string[] = [];
  const grid = { x: 0, y: 0, ...layout.size };
  const ids = new Set<string>();
  const occupied = new Map<string, string>();

  for (const { id, zone, position, footprint } of layout.entries) {
    if (ids.has(id)) errors.push(`${id}: duplicate ID`);
    ids.add(id);

    const area = layout.zones[zone];
    const last = { x: position.x + footprint.w - 1, y: position.y + footprint.h - 1 };
    const whole = [position.x, position.y, footprint.w, footprint.h].every(Number.isInteger);
    if (!whole || footprint.w < 1 || footprint.h < 1 || ![position, last].every((cell) => isInside(cell, area) && isInside(cell, grid))) {
      errors.push(`${id}: footprint is out of bounds of the ${zone} zone`);
      continue;
    }

    for (let x = position.x; x <= last.x; x++) {
      for (let y = position.y; y <= last.y; y++) {
        const other = occupied.get(`${x},${y}`);
        if (other !== undefined) errors.push(`${id}: footprint overlaps ${other} at ${x},${y}`);
        else occupied.set(`${x},${y}`, id);
      }
    }
  }

  // Anchors are checked after every footprint is placed.
  for (const { id, anchors } of layout.entries) {
    if (anchors.length === 0) errors.push(`${id}: no anchor`);
    for (const anchor of anchors) {
      const at = `${anchor.x},${anchor.y}`;
      if (!Number.isInteger(anchor.x) || !Number.isInteger(anchor.y) || !isInside(anchor, grid)) {
        errors.push(`${id}: anchor ${at} is off the grid`);
      } else if (occupied.has(at)) {
        errors.push(`${id}: anchor ${at} is on ${occupied.get(at)}`);
      }
    }
  }

  return errors;
}

if (import.meta.main) {
  const errors = validateLayout(startLayout);
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`Content is valid: ${startLayout.entries.length} layout entries.`);
  }
}
