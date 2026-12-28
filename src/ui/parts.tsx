import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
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

/** Native modal focus and return, with the room still visible around the paper. */
export function Panel({ title, className, close, children, trapFocus = false }: { title: string; className: string; close: () => void; children: ReactNode; trapFocus?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className={`ui-panel ${className}`} aria-label={title} onCancel={close}
    onKeyDown={event => {
      if (event.key === 'Escape') close();
      if (trapFocus && event.key === 'Tab') {
        const controls = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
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
