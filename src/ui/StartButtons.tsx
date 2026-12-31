import { Button } from './parts';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  const root = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const step = chosen ? 'copy' : recovering ? 'recover' : confirming ? 'confirm' : 'main';
  const shownStep = useRef(step);
  // Every step swaps the buttons. A second step starts on «Скасувати», so that a second Enter replaces
  // nothing; going back returns to the button that asked; a button that goes away leaves the first one.
  useLayoutEffect(() => {
    const last = shownStep.current;
    shownStep.current = step;
    if (!held.current) return;
    const target = step === last ? null : root.current!.querySelector<HTMLElement>(step === 'main' ? `[data-opens="${last}"]:enabled` : '[data-cancel]');
    if (target) target.focus();
    else if (document.activeElement === document.body) root.current!.querySelector<HTMLElement>('button:enabled')?.focus();
  });
  const box = { ref: root, className: 'start-buttons', onFocus: () => { held.current = true; } };
  if (slot === 'unsaved' && unsaved) return <div {...box} role="alert"><SaveError {...unsaved} /></div>;
  if (slot === 'unavailable') return <div {...box} role="alert">
    <p>Сховище недоступне. Не вдалося завантажити збереження.</p>
    <Button onClick={retryRead}>Спробувати ще раз</Button>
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

  if (chosen) return <div {...box}>
    <p>Копія: день {chosen.state.day}, у касі {money(chosen.state.cashMinor)}, записана {savedOn(chosen.savedAt)}</p>
    {(slot === 'saved' || slot === 'mixed') && <p>Вона замінить нинішню гру.{slot === 'mixed' && ' Несумісне збереження буде видалено, а нинішню гру збережено в резервній копії.'}</p>}
    {unreadable && <p>{slot === 'corrupt' ? 'Нечитабельне' : 'Старе'} збереження буде видалено.</p>}
    <Button disabled={slot === 'loading'} onClick={() => openChosen(chosen)}>{slot === 'empty' ? 'Відкрити цю гру' : 'Замінити збереження'}</Button>
    <Button data-cancel onClick={() => setChosen(undefined)}>Скасувати</Button>
  </div>;

  const copyButtons = copies && slot !== 'loading' && <div className="copy-actions">
    {slot !== 'empty' && <Button onClick={keep}>Зберегти копію</Button>}
    <Button data-opens="copy" onClick={() => picker.current!.click()}>Відкрити копію</Button>
    <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(event) => {
      const file = event.target.files?.[0];
      // So that the same file can be chosen again.
      event.target.value = '';
      if (file) void choose(file);
    }} />
    {failure && <p role="alert">{failure}</p>}
  </div>;

  if (slot === 'mixed') return <div {...box} role="alert">
    <p>Одна копія гри сумісна, а інша — з несумісної версії. Перш ніж грати, оберіть, що залишити.</p>
    <Button onClick={keep}>Зберегти копію гри</Button>
    <Button onClick={() => void copies!.keepIncompatible().catch(() => setFailure('Не вдалося прочитати збереження.'))}>Зберегти несумісну копію</Button>
    {recovering ? <>
      <p>Залишити цю гру? Несумісне збереження буде видалено.</p>
      <Button onClick={() => { setRecovering(false); void copies!.recover().catch(() => setFailure('Збереження змінилося або його не вдалося записати. Перевірте знову.')); }}>Підтвердити збереження гри</Button>
      <Button data-cancel onClick={() => setRecovering(false)}>Скасувати</Button>
    </> : confirming ? <>
      <p>Почати заново? Несумісне збереження буде видалено, а нинішню гру збережено в резервній копії.</p>
      <Button onClick={() => { setConfirming(false); void restart(); }}>Підтвердити перезапуск</Button>
      <Button data-cancel onClick={() => setConfirming(false)}>Скасувати</Button>
    </> : <>
      <Button data-opens="recover" onClick={() => setRecovering(true)}>Залишити гру</Button>
      <Button data-opens="confirm" onClick={() => setConfirming(true)}>Почати заново</Button>
      <Button data-opens="copy" onClick={() => picker.current!.click()}>Відкрити копію</Button>
    </>}
    <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void choose(file); }} />
    <Button onClick={retryRead}>Перевірити знову</Button>
    {failure && <p role="alert">{failure}</p>}
  </div>;
  if (unreadable) return <div {...box} role="alert">
    <p>{slot === 'corrupt' ? 'Збереження пошкоджене і його резервна копія нечитабельна.' : 'Це збереження зі старішої версії гри, і продовжити його не можна. Почніть нову гру.'}</p>
    {confirming ? <>
      <p>Почати заново? {slot === 'corrupt' ? 'Нечитабельне' : 'Старе'} збереження буде видалено.</p>
      <Button onClick={() => { setConfirming(false); void restart(); }}>Підтвердити перезапуск</Button>
      <Button data-cancel onClick={() => setConfirming(false)}>Скасувати</Button>
    </> : <Button data-opens="confirm" onClick={() => setConfirming(true)}>Почати заново</Button>}
    <Button onClick={retryRead}>Перевірити знову</Button>
    {copyButtons}
  </div>;
  if (slot !== 'saved') return <div {...box}>
    <Button tone="main" disabled={slot === 'loading'} onClick={() => play('new')}>Грати</Button>
    {copyButtons}
  </div>;
  if (confirming) return <div {...box}>
    <p>Почати нову гру? Збережений прогрес буде замінено.</p>
    <Button onClick={() => play('new')}>Почати заново</Button>
    <Button data-cancel onClick={() => setConfirming(false)}>Скасувати</Button>
  </div>;
  return <div {...box}>
    <Button tone="main" onClick={() => play('continue')}>Продовжити</Button>
    <Button data-opens="confirm" onClick={() => setConfirming(true)}>Нова гра</Button>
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

/** How far the game is in the offline cache, on the title and in the pause menu. Nothing before the first morning. */
export function OfflineNote() {
  const status = useSyncExternalStore(offline.subscribe, offline.status, offline.status);
  if (status === 'off') return null;
  return <div className="offline-note" role="status">
    {status === 'caching' && <p>Готуємо гру для офлайну…</p>}
    {status === 'ready' && <p>Офлайн готово</p>}
    {status === 'failed' && <>
      <p>Офлайн ще не готово: не все завантажилося. Грати можна, доки є мережа.</p>
      <Button onClick={() => void offline.start()}>Спробувати ще раз</Button>
    </>}
  </div>;
}
