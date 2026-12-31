import { Button } from './parts';

export function FullscreenNote({ dismiss }: { dismiss: () => void }) {
  return <div className="fullscreen-note" role="note">
    <span>Повний горизонтальний екран недоступний. Спробуйте додати гру на головний екран.</span>
    <Button onClick={dismiss}>Зрозуміло</Button>
  </div>;
}
