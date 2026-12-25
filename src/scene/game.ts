import Phaser from 'phaser';
import { BistroScene } from './BistroScene';
import type { RenderProfile } from './profile';

export type RendererKind = 'webgl' | 'canvas';

export function createGame(parent: HTMLElement, renderer: RendererKind, profile: RenderProfile): Phaser.Game {
  const game = new Phaser.Game({
    type: renderer === 'canvas' ? Phaser.CANVAS : Phaser.WEBGL,
    parent,
    // The backing canvas is exactly this size; FIT only scales it with CSS, so DPR adds no pixels.
    width: profile.width,
    height: profile.height,
    // Phaser's own loop skips step and render between capped frames; `delta` keeps the full elapsed time.
    fps: { limit: profile.fps },
    audio: { noAudio: true },
    // The room's own colour, so filtering at its edge shows no hairline when the camera zooms.
    backgroundColor: '#29343a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [BistroScene],
  });
  if (__HARNESS__ && window.__bistro) {
    // Count real draws here: `game.loop.actualFps` counts rAF callbacks even when capped.
    let draws = 0;
    game.events.on(Phaser.Core.Events.POST_RENDER, () => { draws++; });
    window.__bistro.loopCounts = () => ({ draws, callbacks: game.loop.frame });
    game.events.once(Phaser.Core.Events.DESTROY, () => { if (window.__bistro) window.__bistro.loopCounts = undefined; });
  }
  return game;
}
