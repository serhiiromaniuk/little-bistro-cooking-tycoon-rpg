import { useState } from 'react';

/** `loading` until the slot is read, `saved` when it holds a game to continue. */
export type SlotStatus = 'loading' | 'empty' | 'saved';
export type StartChoice = 'continue' | 'new';

/** The title's way into the game. A saved game is replaced only after a second tap. */
export function StartButtons({ slot, play }: { slot: SlotStatus; play: (choice: StartChoice) => void }) {
  const [confirming, setConfirming] = useState(false);
  if (slot !== 'saved') return <div className="start-buttons"><button type="button" disabled={slot === 'loading'} onClick={() => play('new')}>Грати</button></div>;
  if (confirming) return <div className="start-buttons">
    <p>Почати нову гру? Збережений прогрес буде замінено.</p>
    <button type="button" onClick={() => play('new')}>Почати заново</button>
    <button type="button" onClick={() => setConfirming(false)}>Скасувати</button>
  </div>;
  return <div className="start-buttons">
    <button type="button" onClick={() => play('continue')}>Продовжити</button>
    <button type="button" onClick={() => setConfirming(true)}>Нова гра</button>
  </div>;
}
