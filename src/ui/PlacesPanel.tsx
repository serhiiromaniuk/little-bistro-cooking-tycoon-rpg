import { useRef, useSyncExternalStore } from 'react';
import type { PlaceRow } from '../app/places';
import { heroRoles } from '../content/heroes';
import type { HeroId } from '../core/state';
import { Button, Panel } from './parts';

export interface Places { subscribe: (listener: () => void) => () => void; snapshot: () => string; tap: (targetId: string) => void }

/**
 * «Місця й дії»: the full-size way to tap any place (Playtest2 §5). It stays open from step to step, so
 * what the room would answer with is said here: the toasts behind a modal panel cannot be reached.
 */
export function PlacesPanel({ places, activeHero, selectHero, said, switchPrompt, shelve, close }: {
  places: Places; activeHero: string; selectHero: (id: string) => void; said: string; switchPrompt: HeroId | null; shelve: (() => void) | null; close: () => void;
}) {
  const rows = JSON.parse(useSyncExternalStore(places.subscribe, places.snapshot)) as PlaceRow[];
  const list = useRef<HTMLUListElement>(null);
  const tapped = useRef('');
  // A button that goes away with its press gives the focus back to the row that brought it.
  const then = (run: () => void) => () => {
    list.current?.querySelector<HTMLButtonElement>(`[data-place="${tapped.current}"]`)?.focus();
    run();
  };
  return <Panel trapFocus className="places-panel" title="Місця й дії" close={close}>
    <div className="places-heroes">{(['hero-1', 'hero-2'] as const).map(id =>
      <Button key={id} aria-pressed={activeHero === id} onClick={() => selectHero(id)}>{heroRoles[id].name} · {activeHero === id ? 'Обрано' : 'Обрати'}</Button>)}
    </div>
    <div className="places-said">
      <p role="status">{switchPrompt ? `Це робота ${heroRoles[switchPrompt].genitive}.` : said}</p>
      {switchPrompt && <Button onClick={then(() => selectHero(switchPrompt))}>Перемкнути</Button>}
      {shelve && <Button onClick={then(shelve)}>Відкласти й зняти</Button>}
    </div>
    <ul className="places-list" ref={list}>{rows.map(({ id, name, text, ready }) => <li key={id}>
      <Button data-place={id} data-ready={ready || undefined} onClick={() => { tapped.current = id; places.tap(id); }}>
        <strong>{name}</strong><span>{ready && <span aria-hidden="true">▸ </span>}{text}</span>
      </Button>
    </li>)}</ul>
  </Panel>;
}
