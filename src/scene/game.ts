import Phaser from 'phaser';
import { PerfSampler } from '../platform/perf';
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
    const sampler = new PerfSampler();
    const input = () => sampler.input(performance.now());
    game.canvas.addEventListener('pointerdown', input);
    game.events.on(Phaser.Core.Events.POST_RENDER, () => sampler.draw(performance.now()));
    window.__bistro.loopCounts = () => ({ draws: sampler.draws, callbacks: game.loop.frame });
    window.__bistro.perf = () => ({
      commit: window.__bistro?.commit ?? 'unknown', renderer: window.__bistro?.renderer ?? null,
      size: `${profile.width}x${profile.height}`, cap: profile.fps,
      scene: new URLSearchParams(location.search).get('scene') === 'stress' ? 'stress' : 'base',
      userAgent: navigator.userAgent, ...sampler.summary(), draws: sampler.draws, callbacks: game.loop.frame,
      liveObjects: game.scene.getScenes(true).reduce((total, scene) => total + scene.children.length, 0),
      textures: Object.keys(game.textures.list).length,
      tickMs: null, saveMs: null, audioActive: null, activeTasks: null, phase: null, tick: null,
    });
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      game.canvas.removeEventListener('pointerdown', input);
      if (window.__bistro) { window.__bistro.loopCounts = undefined; window.__bistro.perf = undefined; }
    });
  }
  return game;
}
