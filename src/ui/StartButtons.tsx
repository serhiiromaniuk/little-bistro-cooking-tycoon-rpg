import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { money } from '../content/money';
import { offline } from '../platform/offline';
import { readCopy, SaveConflictError } from '../platform/save';
import type { SaveEnvelope } from '../platform/snapshot';
import { SaveError, type SaveErrorActions } from './SaveError';

/** `loading` until the slot is read, `saved` when it holds a game to continue. */
export type SlotStatus = 'loading' | 'empty' | 'saved' | 'unavailable' | 'unsaved' | 'corrupt' | 'unsupported-version' | 'mixed';
export type StartChoice = 'continue' | 'new';

/** `keep` downloads what the slot holds; `open` puts a chosen copy in its place. */
export type Copies = { keep: () => Promise<void>; open: (copy: SaveEnvelope) => Promise<void>; keepIncompatible: () => Promise<void>; recover: () => Promise<void> };

const refusals = {
  corrupt: 'Це не копія гри, або файл пошкоджений. Нічого не змінено.',
  'unsupported-version': 'Ця копія з іншої версії гри, і відкрити її не можна. Нічого не змінено.',
};
const savedOn = (savedAt: string) => new Date(savedAt).toLocaleString('uk-UA', { dateStyle: 'long', timeStyle: 'short' });
const DATA_NOTE_SEEN = 'little-bistro-data-note';

/** The title's way into the game. A saved game is replaced only after a second tap. */
export function StartButtons({ slot, play, retryRead, unsaved, restart, copies }: { slot: SlotStatus; play: (choice: StartChoice) => void; retryRead: () => void; unsaved?: SaveErrorActions; restart: () => Promise<void>; copies?: Copies }) {
  const [confirming, setConfirming] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [chosen, setChosen] = useState<SaveEnvelope>();
  const [failure, setFailure] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  if (slot === 'unsaved' && unsaved) return <div className="start-buttons" role="alert"><SaveError {...unsaved} /></div>;
  if (slot === 'unavailable') return <div className="start-buttons" role="alert">
    <p>Сховище недоступне. Не вдалося завантажити збереження.</p>
    <button type="button" onClick={retryRead}>Спробувати ще раз</button>
  </div>;
  const unreadable = slot === 'corrupt' || slot === 'unsupported-version';

  async function choose(file: File) {
    const read = readCopy(await file.text().catch(() => ''));
    setFailure(read.ok ? '' : refusals[read.reason]);
    setChosen(read.ok ? read.snapshot : undefined);
  }
  function openChosen(copy: SaveEnvelope) {
    setChosen(undefined);
    setConfirming(false);
    void copies!.open(copy).catch((error: unknown) => setFailure(error instanceof SaveConflictError
      ? 'Збереження щойно змінилося, можливо в іншій вкладці. Копію не відкрито.'
      : 'Не вдалося записати копію. Збереження не змінено.'));
  }
  function keep() {
    setFailure('');
    void copies!.keep().catch(() => setFailure('Не вдалося прочитати збереження.'));
  }

  if (chosen) return <div className="start-buttons">
    <p>Копія: день {chosen.state.day}, у касі {money(chosen.state.cashMinor)}, записана {savedOn(chosen.savedAt)}</p>
    {(slot === 'saved' || slot === 'mixed') && <p>Вона замінить нинішню гру.{slot === 'mixed' && ' Несумісне збереження буде видалено, а нинішню гру збережено в резервній копії.'}</p>}
    {unreadable && <p>{slot === 'corrupt' ? 'Нечитабельне' : 'Старе'} збереження буде видалено.</p>}
    <button type="button" disabled={slot === 'loading'} onClick={() => openChosen(chosen)}>{slot === 'empty' ? 'Відкрити цю гру' : 'Замінити збереження'}</button>
    <button type="button" onClick={() => setChosen(undefined)}>Скасувати</button>
  </div>;

  const copyButtons = copies && slot !== 'loading' && <div className="copy-actions">
    {slot !== 'empty' && <button type="button" onClick={keep}>Зберегти копію</button>}
    <button type="button" onClick={() => picker.current!.click()}>Відкрити копію</button>
    <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(event) => {
      const file = event.target.files?.[0];
      // So that the same file can be chosen again.
      event.target.value = '';
      if (file) void choose(file);
    }} />
    {failure && <p role="alert">{failure}</p>}
  </div>;

  if (slot === 'mixed') return <div className="start-buttons" role="alert">
    <p>Одна копія гри сумісна, а інша — з несумісної версії. Перш ніж грати, оберіть, що залишити.</p>
    <button type="button" onClick={keep}>Зберегти копію гри</button>
    <button type="button" onClick={() => void copies!.keepIncompatible().catch(() => setFailure('Не вдалося прочитати збереження.'))}>Зберегти несумісну копію</button>
    {recovering ? <>
      <p>Залишити цю гру? Несумісне збереження буде видалено.</p>
      <button type="button" onClick={() => { setRecovering(false); void copies!.recover().catch(() => setFailure('Збереження змінилося або його не вдалося записати. Перевірте знову.')); }}>Підтвердити збереження гри</button>
      <button type="button" onClick={() => setRecovering(false)}>Скасувати</button>
    </> : confirming ? <>
      <p>Почати заново? Несумісне збереження буде видалено, а нинішню гру збережено в резервній копії.</p>
      <button type="button" onClick={() => { setConfirming(false); void restart(); }}>Підтвердити перезапуск</button>
      <button type="button" onClick={() => setConfirming(false)}>Скасувати</button>
    </> : <>
      <button type="button" onClick={() => setRecovering(true)}>Залишити гру</button>
      <button type="button" onClick={() => setConfirming(true)}>Почати заново</button>
      <button type="button" onClick={() => picker.current!.click()}>Відкрити копію</button>
    </>}
    <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void choose(file); }} />
    <button type="button" onClick={retryRead}>Перевірити знову</button>
    {failure && <p role="alert">{failure}</p>}
  </div>;
  if (unreadable) return <div className="start-buttons" role="alert">
    <p>{slot === 'corrupt' ? 'Збереження пошкоджене і його резервна копія нечитабельна.' : 'Це збереження зі старішої версії гри, і продовжити його не можна. Почніть нову гру.'}</p>
    {confirming ? <>
      <p>Почати заново? {slot === 'corrupt' ? 'Нечитабельне' : 'Старе'} збереження буде видалено.</p>
      <button type="button" onClick={() => { setConfirming(false); void restart(); }}>Підтвердити перезапуск</button>
      <button type="button" onClick={() => setConfirming(false)}>Скасувати</button>
    </> : <button type="button" onClick={() => setConfirming(true)}>Почати заново</button>}
    <button type="button" onClick={retryRead}>Перевірити знову</button>
    {copyButtons}
  </div>;
  if (slot !== 'saved') return <div className="start-buttons">
    <button type="button" disabled={slot === 'loading'} onClick={() => play('new')}>Грати</button>
    {copyButtons}
  </div>;
  if (confirming) return <div className="start-buttons">
    <p>Почати нову гру? Збережений прогрес буде замінено.</p>
    <button type="button" onClick={() => play('new')}>Почати заново</button>
    <button type="button" onClick={() => setConfirming(false)}>Скасувати</button>
  </div>;
  return <div className="start-buttons">
    <button type="button" onClick={() => play('continue')}>Продовжити</button>
    <button type="button" onClick={() => setConfirming(true)}>Нова гра</button>
    {copyButtons}
  </div>;
}

/** Says on the first visit, and only then, where the game is kept (TR §4.2). */
export function DataNote() {
  const [first] = useState(() => {
    try { return !localStorage.getItem(DATA_NOTE_SEEN); } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem(DATA_NOTE_SEEN, 'yes'); } catch { /* Then it is said again. */ }
  }, []);
  return first && <p className="data-note">Гра зберігається лише в цьому браузері: якщо очистити його дані, вона зникне. Час від часу зберігайте копію.</p>;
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
