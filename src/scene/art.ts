// The trial sprites of docs/art/Style_Guide.md, rendered by `art/render.py`. Everything else is still graybox.
import type Phaser from 'phaser';
import lev1 from './art/lev@1x.png';
import lev2 from './art/lev@2x.png';
import stove1 from './art/stove@1x.png';
import stove2 from './art/stove@2x.png';
import table1 from './art/table-1@1x.png';
import table2 from './art/table-1@2x.png';

const files: Record<string, readonly [string, string]> = { lev: [lev1, lev2], stove: [stove1, stove2], 'table-1': [table1, table2] };

export const artKey = (id: string) => `art-${id}`;

/** A canvas of 1920 and wider is the 2x trial (`?art=2x`). */
export const artScale = (scene: Phaser.Scene): 1 | 2 => scene.scale.width >= 1920 ? 2 : 1;

export function loadArt(scene: Phaser.Scene) {
  const scale = artScale(scene);
  for (const [id, urls] of Object.entries(files)) scene.load.image(artKey(id), urls[scale - 1]!);
}

/** The loaded picture of a frame; none when it has no art or the file failed to load. */
export const artImage = (scene: Phaser.Scene, id: string) =>
  id in files && scene.textures.exists(artKey(id)) ? scene.textures.get(artKey(id)).getSourceImage() as HTMLImageElement : null;
