import type { Session } from '../app/session';

/**
 * Routes page and screen signals to the session's pause reasons (TR §4.1).
 * Portrait comes from `watchViewport`, which measures it.
 */
export function watchLifecycle(session: Pick<Session, 'interrupt' | 'clear'>): () => void {
  const listeners: [EventTarget, string, (event: Event) => void][] = [];
  const listen = (target: EventTarget | undefined, type: string, listener: (event: Event) => void) => {
    if (!target) return;
    target.addEventListener(type, listener);
    listeners.push([target, type, listener]);
  };

  // A visible document can still be between pagehide and pageshow.
  let pageHidden = false;
  const visibility = () => {
    if (pageHidden || document.visibilityState === 'hidden') session.interrupt('hidden');
    else session.clear('hidden');
  };
  listen(document, 'visibilitychange', visibility);
  listen(window, 'pagehide', () => {
    pageHidden = true;
    visibility();
  });
  listen(window, 'pageshow', (event) => {
    // Back from the back/forward cache: an interruption even if `pagehide` never arrived.
    if ((event as PageTransitionEvent).persisted) session.interrupt('hidden');
    pageHidden = false;
    visibility();
  });
  listen(window, 'blur', () => session.interrupt('blur'));
  listen(window, 'focus', () => session.clear('blur'));

  // The first change, if it enters fullscreen, is the «Грати» request: part of starting.
  let starting = true;
  listen(document, 'fullscreenchange', () => {
    if (!starting || !document.fullscreenElement) session.interrupt('display-change');
    starting = false;
  });

  // Turns to and from portrait are the `portrait` reason. This catches the flip between
  // the two landscape sides, which changes no size.
  const orientation = screen.orientation as ScreenOrientation | undefined;
  let type = orientation?.type;
  listen(orientation, 'change', () => {
    const previous = type;
    type = orientation!.type;
    if (previous !== type && previous?.startsWith('landscape') && type.startsWith('landscape')) {
      session.interrupt('display-change');
    }
  });

  if (document.visibilityState === 'hidden') session.interrupt('hidden');
  return () => {
    for (const [target, name, listener] of listeners) target.removeEventListener(name, listener);
  };
}
