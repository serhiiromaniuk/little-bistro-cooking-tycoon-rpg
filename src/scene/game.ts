import Phaser from 'phaser';
import { guestTypes } from '../content/guests';
import { graphics } from '../platform/settings';
import { createLoopHold } from '../platform/loopHold';
import { PerfSampler } from '../platform/perf';
import { PerfRun, runMinutes, watchVisibility, type RunReport } from '../platform/perfRun';
import { GROUND, laneUnder } from './art';
import { BistroScene, SCENE_FAILED, SCENE_READY } from './BistroScene';
import { canvasSize, slowFrames, type RenderProfile } from './profile';
import type { Session } from '../app/session';

/** Kept while the page lives: a phone that was too slow once does not start sharp again after a visit to the title. */
const slow = slowFrames();
let eased = false;

export type RendererKind = 'webgl' | 'canvas';

export type GameEvents = {
  /** The room stands on the screen and can be played. */
  ready: () => void;
  /** A picture of the room did not arrive, so there is no scene. */
  failed: () => void;
  runDone?: ((report: RunReport) => void) | undefined;
};

export function createGame(parent: HTMLElement, renderer: RendererKind, profile: RenderProfile, session: Session, { ready, failed, runDone }: GameEvents): Phaser.Game {
  let preference = graphics.get().sharpness;
  let sharpness = eased ? 'economy' as const : preference;
  slow.reset();
  const size = () => profile.size ?? canvasSize(parent.getBoundingClientRect(), sharpness);
  const game = new Phaser.Game({
    type: renderer === 'canvas' ? Phaser.CANVAS : Phaser.WEBGL,
    parent,
    // The backing canvas is exactly this size; FIT only scales it with CSS, so DPR adds no pixels.
    ...size(),
    // Phaser's own loop skips step and render between capped frames; `delta` keeps the full elapsed time.
    fps: { limit: profile.fps },
    audio: { noAudio: true },
    // Seen round the lane, and in its place until it arrives.
    backgroundColor: GROUND,
    transparent: laneUnder(renderer === 'canvas'),
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [new BistroScene(session)],
  });
  // Phaser 4.3 calls preventDefault on a lost touch that cannot be cancelled, which Chromium logs as an error.
  const lostTouch = (event: Event) => { if (!event.cancelable) event.preventDefault = () => {}; };
  parent.addEventListener('touchcancel', lostTouch, { capture: true });
  game.events.once(Phaser.Core.Events.DESTROY, () => parent.removeEventListener('touchcancel', lostTouch, { capture: true }));
  game.events.once(SCENE_READY, ready);
  game.events.once(SCENE_FAILED, failed);
  const override = __HARNESS__ && ['30', '60'].includes(new URLSearchParams(location.search).get('fps') ?? '');
  const resize = () => {
    slow.reset();
    // On leaving, the area goes before the game does; it has no size to fit any more.
    if (!parent.clientWidth || !parent.clientHeight) return;
    const { width, height } = size();
    if (game.scale.width !== width || game.scale.height !== height) game.scale.setGameSize(width, height);
  };
  const observer = new ResizeObserver(resize);
  game.events.once(Phaser.Core.Events.READY, () => observer.observe(parent));
  game.events.once(Phaser.Core.Events.DESTROY, () => observer.disconnect());
  const unsettings = graphics.subscribe(() => {
    const cap = override ? profile.fps : graphics.get().fps;
    if (game.loop.fpsLimit !== cap) {
      game.loop.setFPSLimit(cap);
      slow.reset();
    }
    if (preference !== graphics.get().sharpness) {
      preference = sharpness = graphics.get().sharpness;
      eased = false;
      resize();
    }
  });
  game.events.once(Phaser.Core.Events.DESTROY, unsettings);
  const hold = createLoopHold(game, SCENE_READY);
  // A long gap pauses inside PRE_STEP: the scene sees it before its update, and that step still draws.
  game.events.on(Phaser.Core.Events.PRE_STEP, () => {
    // Resize before the next draw, so the previous frame stays visible until then.
    if (!profile.size && game.scale.height !== (sharpness === 'high' ? 900 : 720)) resize();
    session.frame(performance.now());
  });
  let held = false;
  const applyPause = () => {
    if (held === session.worldHeld()) return;
    held = session.worldHeld();
    slow.reset();
    // On both edges: a frame drawn after the pause began must not be measured against the resume.
    game.events.emit('session-pause-change');
    hold(held);
  };
  const unsubscribe = session.subscribe(applyPause);
  applyPause();
  game.events.once(Phaser.Core.Events.DESTROY, unsubscribe);
  if (!profile.size) {
    game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      if (!held && slow.draw(performance.now(), game.loop.fpsLimit === 30 ? 30 : 60, sharpness)) {
        sharpness = 'economy';
        eased = true;
      }
    });
  }
  if (__HARNESS__ && window.__bistro) {
    window.__bistro.session = () => session.snapshot();
    // A copy of the whole state, to read what a test bot needs; nothing is changed by it.
    window.__bistro.state = () => session.exportSave().state;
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
      size: `${game.scale.width}x${game.scale.height}`, cap: game.loop.fpsLimit,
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
    // Frames of a scene that is still loading its pictures show nothing.
    game.events.once(SCENE_READY, () => game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      const now = performance.now();
      sampler.draw(now);
      if (!run || run.done) return;
      started ??= { at: new Date().toISOString(), frame: game.loop.frame };
      run.draw(now);
      if (run.done) runDone?.({ ...details(), startedAt: started.at, finishedAt: new Date().toISOString(), callbacks: game.loop.frame - started.frame, ...run.result() });
    }));
    window.__bistro.loopCounts = () => ({ draws: sampler.draws, callbacks: game.loop.frame });
    window.__bistro.perf = () => ({
      ...details(), ...sampler.summary(), draws: sampler.draws, callbacks: game.loop.frame,
      guestTextures: Object.keys(game.textures.list).filter(key =>
        guestTypes.some(({ id }) => key === `art-${id}` || key.startsWith(`art-${id}-`))).length,
      activeTasks: null, phase: session.snapshot().phase, tick: session.snapshot().tick,
    });
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      game.canvas.removeEventListener('pointerdown', input);
      unwatch();
      if (window.__bistro) { window.__bistro.loopCounts = undefined; window.__bistro.perf = undefined; window.__bistro.session = undefined; window.__bistro.state = undefined; window.__bistro.advanceFrames = undefined; }
    });
  }
  return game;
}
