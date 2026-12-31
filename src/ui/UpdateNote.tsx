import { Button } from './parts';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { offline } from '../platform/offline';

/**
 * Offers a new version that has downloaded. It is put only on the title, in the evening and at
 * night (TR §5.4): nothing else activates a version or reloads. `save` commits the game on screen.
 */
export function UpdateNote({ save }: { save?: () => Promise<boolean> }) {
  const ready = useSyncExternalStore(offline.subscribe, offline.updateReady, offline.updateReady);
  const [state, setState] = useState<'idle' | 'applying' | 'failed'>('idle');
  // The browser looks for a new version on every page load; a page left open asks again in the
  // evening and at night. Not on the title: without a network WebKit logs each failed look.
  const inGame = save !== undefined;
  useEffect(() => { if (inGame) void offline.check(); }, [inGame]);
  if (state === 'applying') return <div className="update-cover" role="status"><p>Оновлюємо гру…</p></div>;
  if (!ready) return null;
  const apply = () => {
    setState('applying');
    void offline.update(save).then((ok) => { if (!ok) setState('failed'); });
  };
  return <div className="update-note" role="status">
    <p>{state === 'failed' ? 'Оновити не вдалося. Гра працює, як раніше.' : 'Є нова версія гри'}</p>
    <Button onClick={apply}>Оновити гру</Button>
  </div>;
}
