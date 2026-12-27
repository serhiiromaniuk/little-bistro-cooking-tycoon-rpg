// The art of docs/art/Style_Guide.md, rendered by `art/game.py`. What has no file here stays graybox.
import type Phaser from 'phaser';

const urls = import.meta.glob<string>('./art/*.{png,webp}', { eager: true, query: '?url', import: 'default' });
const files = new Map<string, Partial<Record<1 | 2, string>>>();
for (const [path, url] of Object.entries(urls)) {
  const [, id, scale] = /([^/]+)@([12])x\.\w+$/.exec(path)!;
  files.set(id!, { ...files.get(id!), [Number(scale)]: url });
}

/** Every table is the same piece of furniture. */
const artId = (id: string) => id.startsWith('table-') ? 'table-1' : id;

export const artIds = () => [...files.keys()];
export const artKey = (id: string) => `art-${artId(id)}`;

/** Only the fixed 1080p trial loads 2x sprites. Automatic canvases can also be 1920 wide. */
export const artScale = (scene: Phaser.Scene): 1 | 2 => scene.scale.height === 1080 ? 2 : 1;

export function loadArt(scene: Phaser.Scene) {
  const scale = artScale(scene);
  // The rooms have no 2x file.
  for (const [id, url] of files) scene.load.image(artKey(id), url[scale] ?? url[1]!);
}

/** The loaded picture of a frame; none when it has no art or the file failed to load. */
export const artImage = (scene: Phaser.Scene, id: string) =>
  files.has(artId(id)) && scene.textures.exists(artKey(id)) ? scene.textures.get(artKey(id)).getSourceImage() as HTMLImageElement : null;

/** Whether the trial has a picture of its own, twice the size, for this frame. */
export const hasLargeArt = (scene: Phaser.Scene, id: string) => artScale(scene) === 2 && !!files.get(artId(id))?.[2] && !!artImage(scene, id);
