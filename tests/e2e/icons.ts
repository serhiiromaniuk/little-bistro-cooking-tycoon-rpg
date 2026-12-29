import type { Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const sheet = JSON.parse(readFileSync(new URL('../../src/ui/art/icons.json', import.meta.url), 'utf8')) as {
  frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>; meta: { size: { w: number; h: number } };
};

const hud = JSON.parse(readFileSync(new URL('../../src/ui/art/hud.json', import.meta.url), 'utf8')) as typeof sheet;

/** The frame each icon inside `within` really paints: the part of the picture under its box, looked up in the sheet.
 * A part of the sheet that is no icon, or a box that is not a readable square, is reported as such. */
export function paintedIcons(within: Locator, source: 'icons' | 'hud' = 'icons'): Promise<string[]> {
  return within.locator('.icon').evaluateAll((elements, { frames, source }) => Promise.all(elements.map(async element => {
    const { width, height } = element.getBoundingClientRect(), style = getComputedStyle(element);
    // The mark on a hero's face is a hint beside words, the rest are pictures to tell apart.
    if (width < (source === 'hud' ? 18 : 24) || Math.abs(width - height) > .5) return `${width}×${height}`;
    const image = new Image();
    image.src = /url\("(.+)"\)/.exec(style.backgroundImage)![1]!;
    if (!new RegExp(`/${source}-[^/]+\\.webp(?:[?#]|$)`).test(image.src)) return `wrong sheet: ${image.src}`;
    await image.decode();
    const [wide, high] = style.backgroundSize.split(' ').map(value => parseFloat(value) / 100) as [number, number];
    const [left, top] = style.backgroundPosition.split(' ').map(value => parseFloat(value) / 100) as [number, number];
    // Back from CSS percentages to pixels of the picture.
    const w = image.naturalWidth / wide, h = image.naturalHeight / high;
    const x = Math.round(left * (image.naturalWidth - w)), y = Math.round(top * (image.naturalHeight - h));
    const found = Object.entries(frames).find(([, { frame }]) => frame.x === x && frame.y === y && frame.w === Math.round(w) && frame.h === Math.round(h));
    return found?.[0] ?? `nothing at ${x},${y}`;
  })), { frames: (source === 'hud' ? hud : sheet).frames, source });
}
