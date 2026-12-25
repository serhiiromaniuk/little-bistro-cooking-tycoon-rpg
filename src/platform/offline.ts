/** `off`: this page cannot work offline (dev server, plain HTTP, old browser), so nothing is claimed. */
export type OfflineStatus = 'off' | 'caching' | 'ready' | 'failed';

/** Resolves once the worker is in charge, or false if its install failed. */
function activated(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return;
      worker.removeEventListener('statechange', check);
      resolve(worker.state === 'activated');
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

/** The worker's own word that every listed file is in its cache. */
function complete(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (event) => { port1.close(); resolve(event.data === true); };
    worker.postMessage('verify', [port2]);
  });
}

export function createOffline(container: Pick<ServiceWorkerContainer, 'register'> | undefined) {
  let status: OfflineStatus = 'off';
  let busy = false;
  const listeners = new Set<() => void>();
  const set = (next: OfflineStatus) => {
    status = next;
    for (const listener of listeners) listener();
  };
  const cache = async (): Promise<OfflineStatus> => {
    const registration = await container!.register('./sw.js');
    // A test run that blocks workers resolves with nothing.
    if (!registration) return 'off';
    // The version in charge counts, not an update still on its way.
    const worker = registration.active ?? registration.installing ?? registration.waiting;
    if (!worker) return 'failed';
    set('caching');
    return await activated(worker) && await complete(worker) ? 'ready' : 'failed';
  };
  return {
    status: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    /** Registers and checks the cache. Safe to call again: after a failure it tries once more. */
    async start() {
      if (!container || busy || status === 'ready') return;
      busy = true;
      if (status === 'failed') set('caching');
      try {
        set(await cache());
      } catch {
        set('failed');
      } finally {
        busy = false;
      }
    },
  };
}

export const offline = createOffline(import.meta.env.PROD && typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined);
