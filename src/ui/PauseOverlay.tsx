/** Covers the world and the HUD; «Назад» and the diagnostics stay above it. */
export function PauseOverlay({ resume }: { resume: () => void }) {
  return <div className="pause-overlay" role="dialog" aria-labelledby="pause-title">
    <h2 id="pause-title">Пауза</h2>
    <button type="button" autoFocus onClick={resume}>Продовжити</button>
  </div>;
}
