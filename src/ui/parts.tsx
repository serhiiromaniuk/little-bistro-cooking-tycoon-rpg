import { useEffect, useLayoutEffect, useRef, type ComponentProps, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import './parts.css';

type ButtonProps = ComponentProps<'button'> & { tone?: 'main' | 'quiet' | 'danger' };

export function Button({ tone = 'quiet', className = '', ...props }: ButtonProps) {
  return <button type="button" className={`ui-button ${className}`} data-tone={tone} {...props} />;
}

export function IconButton({ label, children, ...props }: ButtonProps & { label: string }) {
  return <Button {...props} aria-label={label} className={`ui-icon-button ${props.className ?? ''}`}><span aria-hidden="true">{children}</span></Button>;
}

export function Chip({ children }: { children: ReactNode }) {
  return <span className="ui-chip">{children}</span>;
}

/** A length, so it reads without its colour; whoever shows it also says the number. */
export function Meter({ value }: { value: number }) {
  return <span className="ui-meter" aria-hidden="true"><i style={{ width: `${value}%` }} /></span>;
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="ui-card">{children}</div>;
}

export function TabRail<T extends string>({ label, tabs, active, hinted, select }: {
  label: string;
  tabs: { id: T; name: string; icon: ReactNode; isNew: boolean }[];
  active: T;
  hinted: T | null;
  select: (id: T) => void;
}) {
  return <nav className="ui-rail night-tabs" aria-label={label}>
    {tabs.map(({ id, name, icon, isNew }) => <Button key={id} aria-label={name} aria-pressed={id === active}
      aria-describedby={isNew ? `new-${id}` : undefined}
      data-hinted={(hinted === id && active !== id) || undefined} onClick={() => select(id)}>
      {icon}{name}
      {isNew && <small id={`new-${id}`} className="tab-new"><span aria-hidden="true">★</span>Нове</small>}
    </Button>)}
  </nav>;
}

/** Tab and Shift+Tab go round inside what covers the screen, never to what lies behind it. */
export function trapTab(event: KeyboardEvent<HTMLElement>, scope = '') {
  if (event.key !== 'Tab') return;
  const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), summary, select:not(:disabled), input:not(:disabled), [tabindex="0"]')]
    .filter(control => control.checkVisibility() && (!scope || control.matches(scope)));
  const first = controls[0], last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}

/**
 * A control that goes away takes the focus with it, and the next Tab may then leave the page and pause the
 * game: give the focus to the first way on. Only while the player is on the keys, so that a tap draws no ring.
 */
export function useKeptFocus(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current!;
    let keyed = false, held = document.activeElement;
    const key = () => { keyed = true; };
    const pointer = () => { keyed = false; };
    const focus = () => { held = document.activeElement; };
    // A change of the screen may come long after the press, as after the save that opens the bistro.
    const watch = new MutationObserver(() => {
      if (keyed && held && !held.isConnected && document.activeElement === document.body) {
        const fromBistro = held.closest('.night-screen[aria-labelledby="bistro-title"]');
        const returnTo = fromBistro && element.querySelector<HTMLElement>('.view-bistro:enabled');
        (returnTo || element.querySelector<HTMLElement>('.hud-info:enabled, .pause-actions button, #day-title, #night-title, #bistro-title'))?.focus();
      }
    });
    watch.observe(element, { childList: true, subtree: true });
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', pointer, true);
    window.addEventListener('focusin', focus);
    return () => {
      watch.disconnect();
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', pointer, true);
      window.removeEventListener('focusin', focus);
    };
  }, [root]);
}

/** Native modal focus and return, with the room still visible around the paper. Tab goes round inside it. */
export function Panel({ title, className, close, children }: { title: string; className: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className={`ui-panel ${className}`} aria-label={title} onCancel={close}
    onKeyDown={event => {
      if (event.key === 'Escape') close();
      trapTab(event);
    }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) close();
    }}>
    <header><h2>{title}</h2><IconButton label="Закрити" onClick={close}>✕</IconButton></header>
    <div className="ui-panel-body">{children}</div>
  </dialog>;
}

export function Toast({ children, className }: { children: ReactNode; className: string }) {
  return <div className={`ui-toast ${className}`} role="status">{children}</div>;
}
