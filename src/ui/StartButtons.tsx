import { useEffect, useState, useSyncExternalStore } from 'react';
import { offline } from '../platform/offline';
import { SaveError, type SaveErrorActions } from './SaveError';

/** `loading` until the slot is read, `saved` when it holds a game to continue. */
export type SlotStatus = 'loading' | 'empty' | 'saved' | 'unavailable' | 'unsaved' | 'corrupt' | 'unsupported-version';
export type StartChoice = 'continue' | 'new';

/** The title's way into the game. A saved game is replaced only after a second tap. */
export function StartButtons({ slot, play, retryRead, unsaved, restart }: { slot: SlotStatus; play: (choice: StartChoice) => void; retryRead: () => void; unsaved?: SaveErrorActions; restart: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  if (slot === 'unsaved' && unsaved) return <div className="start-buttons" role="alert"><SaveError {...unsaved} /></div>;
  if (slot === 'corrupt' || slot === 'unsupported-version') return <div className="start-buttons" role="alert">
    <p>{slot === 'corrupt' ? 'Збереження пошкоджене і його резервна копія нечитабельна.' : 'Це збереження зі старішої версії гри, і продовжити його не можна. Почніть нову гру.'}</p>
    {confirming ? <>
      <p>Почати заново? {slot === 'corrupt' ? 'Нечитабельне' : 'Старе'} збереження буде видалено.</p>
      <button type="button" onClick={() => { setConfirming(false); void restart(); }}>Підтвердити перезапуск</button>
      <button type="button" onClick={() => setConfirming(false)}>Скасувати</button>
    </> : <button type="button" onClick={() => setConfirming(true)}>Почати заново</button>}
    <button type="button" onClick={retryRead}>Перевірити знову</button>
  </div>;
  if (slot === 'unavailable') return <div className="start-buttons" role="alert">
    <p>Сховище недоступне. Не вдалося завантажити збереження.</p>
    <button type="button" onClick={retryRead}>Спробувати ще раз</button>
  </div>;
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

/** Puts the game in the offline cache from the title, and says how far that got. */
export function OfflineNote() {
  const status = useSyncExternalStore(offline.subscribe, offline.status);
  useEffect(() => {
    const start = () => { void offline.start(); };
    start();
    // A download cut short is taken up again when the network returns.
    window.addEventListener('online', start);
    return () => window.removeEventListener('online', start);
  }, []);
  return <div className="offline-note" role="status">
    {status === 'caching' && <p>Готуємо гру для офлайну…</p>}
    {status === 'ready' && <p>Офлайн готово</p>}
    {status === 'failed' && <>
      <p>Офлайн ще не готово: не все завантажилося. Грати можна, доки є мережа.</p>
      <button type="button" onClick={() => void offline.start()}>Спробувати ще раз</button>
    </>}
  </div>;
}
