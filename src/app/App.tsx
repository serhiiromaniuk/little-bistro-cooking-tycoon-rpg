import { useEffect, useReducer, useRef } from 'react';
import { renderProfile } from '../scene/profile';
import { Hud } from '../ui/Hud';
import { DevPanel } from '../ui/DevPanel';

let previousDestruction: Promise<void> = Promise.resolve();

export type Screen = 'title' | 'game';
export type Action = { type: 'play' } | { type: 'leave' };

export function screenReducer(screen: Screen, action: Action): Screen {
  switch (action.type) {
    case 'play': return screen === 'title' ? 'game' : screen;
    case 'leave': return 'title';
  }
}

function GameScreen({ leave }: { leave: () => void }) {
  const parent = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    let game: import('phaser').Game | undefined;
    void Promise.all([import('../scene/game'), previousDestruction]).then(([{ createGame }]) => {
      if (cancelled || !parent.current) return;
      const requested = __HARNESS__ && new URLSearchParams(location.search).get('renderer') === 'canvas' ? 'canvas' : 'webgl';
      game = createGame(parent.current, requested, renderProfile(__HARNESS__ ? location.search : ''));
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
        });
      }
    };
  }, []);
  return <main className="game-screen" aria-label="Ігровий екран"><div className="game-area" ref={parent} /><Hud />{__HARNESS__ && <DevPanel />}<button className="back-button" onClick={leave}>Назад</button></main>;
}

export function App() {
  const [screen, dispatch] = useReducer(screenReducer, 'title');
  if (screen === 'game') return <GameScreen leave={() => dispatch({ type: 'leave' })} />;
  return (
    <main className="title-screen">
      <div className="title-card">
        <p className="eyebrow">Сімейне бістро</p>
        <h1>Little Bistro</h1>
        <button type="button" onClick={() => dispatch({ type: 'play' })}>Грати</button>
      </div>
    </main>
  );
}
