import { useState } from 'react';

export type SaveErrorActions = { retry: () => Promise<void>; exportSave: () => void };

/** A game that could not be written: try again, or keep a copy of it (TR §4.2). */
export function SaveError({ retry, exportSave }: SaveErrorActions) {
  const [retrying, setRetrying] = useState(false);
  function tryAgain() {
    setRetrying(true);
    // A failure leaves this message up; the button becomes available again.
    void retry().catch(() => {}).finally(() => setRetrying(false));
  }
  return <>
    <h2 id="save-error-title">Не вдалося зберегти</h2>
    <p>Не закривайте гру: незбережений прогрес буде втрачено. Спробуйте ще раз або експортуйте копію.</p>
    <div className="save-error-actions">
      <button type="button" disabled={retrying} onClick={tryAgain}>Спробувати ще раз</button>
      <button type="button" onClick={exportSave}>Експорт JSON</button>
    </div>
  </>;
}

/** Takes the pause screen's place: there is no way to resume until a retry succeeds. */
export function SaveErrorOverlay(actions: SaveErrorActions) {
  return <div className="pause-overlay" role="alertdialog" aria-labelledby="save-error-title">
    <SaveError {...actions} />
  </div>;
}
