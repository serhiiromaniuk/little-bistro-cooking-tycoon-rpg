import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { enterFullscreen, isStandalone } from '../platform/fullscreen';
import { watchViewport } from '../platform/viewport';
import { watchLifecycle } from '../platform/lifecycle';
import { FullscreenNote } from '../ui/FullscreenNote';
import { RotateHint } from '../ui/RotateHint';
import type { RunReport } from '../platform/perfRun';
import { renderProfile } from '../scene/profile';
import { Hud } from '../ui/Hud';
import { PauseOverlay } from '../ui/PauseOverlay';
import { DevPanel } from '../ui/DevPanel';
import { HarnessStart } from '../ui/HarnessStart';
import { RunResult } from '../ui/RunResult';
import { createSession } from './session';

let previousDestruction: Promise<void> = Promise.resolve();

export type Screen = 'title' | 'game';
export type Action = { type: 'play' } | { type: 'leave' };

export function screenReducer(screen: Screen, action: Action): Screen {
  switch (action.type) {
    case 'play': return screen === 'title' ? 'game' : screen;
    case 'leave': return 'title';
  }
}

function GameScreen({ fullscreen, leave, finish }: { fullscreen: Promise<boolean> | undefined; leave: () => void; finish: (report: RunReport) => void }) {
  const parent = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLElement>(null);
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  const [note, setNote] = useState(false);
  const [minute, setMinute] = useState(0);
  const [session] = useState(() => createSession(setMinute));
  const paused = useSyncExternalStore(session.subscribe, session.paused);
  // The game never waits for this: the note appears only if the browser says no.
  useEffect(() => {
    let cancelled = false;
    void fullscreen?.then((entered) => { if (!cancelled && !entered && !isStandalone()) setNote(true); });
    return () => { cancelled = true; };
  }, [fullscreen]);
  useEffect(() => {
    let cancelled = false;
    let game: import('phaser').Game | undefined;
    let drawn: import('phaser').Game | undefined;
    // Signals count from the first moment, also while the game is still loading.
    const unwatchLifecycle = watchLifecycle(session);
    const unwatchViewport = watchViewport(shell.current!, (portrait) => {
      setPortrait(portrait);
      if (portrait) session.interrupt('portrait');
      else session.clear('portrait');
      drawn?.scale.refresh();
    });
    void Promise.all([import('../scene/game'), previousDestruction]).then(([{ createGame }]) => {
      if (cancelled || !parent.current) return;
      const requested = __HARNESS__ && new URLSearchParams(location.search).get('renderer') === 'canvas' ? 'canvas' : 'webgl';
      game = createGame(parent.current, requested, renderProfile(__HARNESS__ ? location.search : ''), session, __HARNESS__ ? finish : undefined);
      const created = game;
      // The shell may have changed size since the game measured it.
      created.events.once('postrender', () => { drawn = created; created.scale.refresh(); });
      if (__HARNESS__ && window.__bistro) {
        const current = game;
        current.events.once('ready', () => {
          if (!cancelled && window.__bistro) window.__bistro.renderer = current.renderer.type === 2 ? 'webgl' : 'canvas';
        });
        window.__bistro.games++;
      }
    });
    return () => {
      cancelled = true;
      unwatchLifecycle();
      unwatchViewport();
      drawn = undefined;
      if (game) {
        const current = game;
        previousDestruction = new Promise<void>((resolve) => {
          current.events.once('destroy', () => {
            if (__HARNESS__ && window.__bistro) {
              window.__bistro.games--;
              window.__bistro.renderer = null;
            }
            resolve();
          });
          current.destroy(true);
          // Phaser destroys on its next step, which a sleeping (paused) loop never takes.
          if (current.loop.started) current.loop.wake();
        });
      }
    };
  }, [session]);
  return <main ref={shell} className="game-screen" aria-label="Ігровий екран"><div className="game-area" ref={parent} /><Hud minute={minute} pause={session.pause} />{paused && <PauseOverlay resume={session.resume} />}{__HARNESS__ && <DevPanel />}<button className="back-button" onClick={leave}>Назад</button>{note && <FullscreenNote dismiss={() => setNote(false)} />}{portrait && <RotateHint />}</main>;
}

export function App() {
  const [screen, dispatch] = useReducer(screenReducer, 'title');
  const [report, setReport] = useState<RunReport>();
  const [fullscreen, setFullscreen] = useState<Promise<boolean>>();
  const play = () => {
    setFullscreen(enterFullscreen());
    dispatch({ type: 'play' });
  };
  const leave = () => dispatch({ type: 'leave' });
  // A finished timed run leaves the game, which stops rendering, and shows its report.
  if (screen === 'game') return <GameScreen fullscreen={fullscreen} leave={leave} finish={(done) => { setReport(done); leave(); }} />;
  if (__HARNESS__) return report ? <RunResult report={report} close={() => setReport(undefined)} /> : <HarnessStart play={play} />;
  return (
    <main className="title-screen">
      <div className="title-card">
        <p className="eyebrow">Сімейне бістро</p>
        <h1>Little Bistro</h1>
        <button type="button" onClick={play}>Грати</button>
      </div>
    </main>
  );
}
