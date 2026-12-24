import { useReducer } from 'react';

export type Screen = 'title' | 'game';
export type Action = { type: 'play' };

export function screenReducer(screen: Screen, action: Action): Screen {
  switch (action.type) {
    case 'play':
      return screen === 'title' ? 'game' : screen;
  }
}

export function App() {
  const [screen, dispatch] = useReducer(screenReducer, 'title');

  if (screen === 'game') {
    return <main className="game-screen" aria-label="Ігровий екран" />;
  }

  return (
    <main className="title-screen">
      <div className="title-card">
        <p className="eyebrow">Сімейне бістро</p>
        <h1>Little Bistro</h1>
        <button type="button" onClick={() => dispatch({ type: 'play' })}>
          Грати
        </button>
      </div>
    </main>
  );
}
