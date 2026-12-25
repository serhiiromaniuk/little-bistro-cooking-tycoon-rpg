import Phaser from 'phaser';
import { graphics } from '../platform/settings';
import { createLoopHold } from '../platform/loopHold';
import { PerfSampler } from '../platform/perf';
import { PerfRun, runMinutes, watchVisibility, type RunReport } from '../platform/perfRun';
import { BistroScene } from './BistroScene';
import type { RenderProfile } from './profile';
import type { Session } from '../app/session';

export type RendererKind = 'webgl' | 'canvas';

export function createGame(parent: HTMLElement, renderer: RendererKind, profile: RenderProfile, session: Session, onRunDone?: (report: RunReport) => void): Phaser.Game {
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
    scene: [new BistroScene(session)],
  });
  const override = __HARNESS__ && ['30', '60'].includes(new URLSearchParams(location.search).get('fps') ?? '');
  const unsettings = graphics.subscribe(() => {
    const cap = override ? profile.fps : graphics.get().fps;
    if (game.loop.fpsLimit !== cap) game.loop.setFPSLimit(cap);
  });
  game.events.once(Phaser.Core.Events.DESTROY, unsettings);
  const hold = createLoopHold(game);
  // A long gap pauses inside PRE_STEP: the scene sees it before its update, and that step still draws.
  game.events.on(Phaser.Core.Events.PRE_STEP, () => session.frame(performance.now()));
  const applyPause = () => {
    // On both edges: a frame drawn after the pause began must not be measured against the resume.
    game.events.emit('session-pause-change');
    hold(session.worldHeld());
  };
  const unsubscribe = session.subscribe(applyPause);
  applyPause();
  game.events.once(Phaser.Core.Events.DESTROY, unsubscribe);
  if (__HARNESS__ && window.__bistro) {
    window.__bistro.session = () => session.snapshot();
    // Test-only clock: bounded frames exercise the real driver and stop at critical commits.
    window.__bistro.advanceFrames = (count) => {
      let now = performance.now();
      session.frame(now);
      for (let i = 0; i < count && !session.worldHeld(); i++) session.frame(now += 100);
    };
    // Count real draws here: `game.loop.actualFps` counts rAF callbacks even when capped.
    const sampler = new PerfSampler();
    const minutes = runMinutes(location.search);
    const run = minutes === null ? null : new PerfRun(minutes * 60_000);
    let started: { at: string; frame: number } | undefined;
    const details = () => ({
      commit: window.__bistro?.commit ?? 'unknown', renderer: window.__bistro?.renderer ?? null,
      size: `${profile.width}x${profile.height}`, cap: game.loop.fpsLimit,
      scene: new URLSearchParams(location.search).get('scene') === 'stress' ? 'stress' : 'base',
      userAgent: navigator.userAgent,
      liveObjects: game.scene.getScenes(true).reduce((total, scene) => total + scene.children.length, 0),
      textures: Object.keys(game.textures.list).length,
      tickMs: null, saveMs: null, audioActive: null,
    });
    const input = () => {
      const now = performance.now();
      sampler.input(now);
      run?.input(now);
    };
    game.canvas.addEventListener('pointerdown', input);
    // The time asleep is neither a frame interval nor an input delay.
    const resetSamples = () => { sampler.pause(); run?.pause(); };
    game.events.on('session-pause-change', resetSamples);
    const unwatch = watchVisibility(document, window, {
      hide: () => { sampler.pause(); run?.hide(performance.now()); },
      show: () => run?.show(performance.now()),
    });
    game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      const now = performance.now();
      sampler.draw(now);
      if (!run || run.done) return;
      started ??= { at: new Date().toISOString(), frame: game.loop.frame };
      run.draw(now);
      if (run.done) onRunDone?.({ ...details(), startedAt: started.at, finishedAt: new Date().toISOString(), callbacks: game.loop.frame - started.frame, ...run.result() });
    });
    window.__bistro.loopCounts = () => ({ draws: sampler.draws, callbacks: game.loop.frame });
    window.__bistro.perf = () => ({
      ...details(), ...sampler.summary(), draws: sampler.draws, callbacks: game.loop.frame,
      activeTasks: null, phase: session.snapshot().phase, tick: session.snapshot().tick,
    });
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      game.canvas.removeEventListener('pointerdown', input);
      unwatch();
      if (window.__bistro) { window.__bistro.loopCounts = undefined; window.__bistro.perf = undefined; window.__bistro.session = undefined; window.__bistro.advanceFrames = undefined; }
    });
  }
  return game;
}
