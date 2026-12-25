export function FullscreenNote({ dismiss }: { dismiss: () => void }) {
  return <div className="fullscreen-note" role="note">
    <span>Повний горизонтальний екран недоступний. Спробуйте додати гру на головний екран.</span>
    <button type="button" onClick={dismiss}>Зрозуміло</button>
  </div>;
}
