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

export function createOffline(container: Pick<ServiceWorkerContainer, 'register' | 'getRegistration'> | undefined, reload: () => void = () => location.reload()) {
  let registration: ServiceWorkerRegistration | undefined;
  let status: OfflineStatus = 'off';
  let busy = false;
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) listener(); };
  const set = (next: OfflineStatus) => {
    status = next;
    notify();
  };
  /** A new version that is installed and waits. The first install has nothing in charge yet. */
  const waiting = () => registration?.active ? registration.waiting : null;
  let offered = false;
  const offer = () => {
    if (offered === (waiting() !== null)) return;
    offered = !offered;
    notify();
  };
  const watch = (next: ServiceWorkerRegistration) => {
    if (next === registration) return;
    registration = next;
    const follow = () => {
      // Listening twice with the same function adds it once.
      for (const worker of [next.installing, next.waiting]) worker?.addEventListener('statechange', offer);
      offer();
    };
    next.addEventListener('updatefound', follow);
    follow();
  };
  const cache = async (): Promise<OfflineStatus> => {
    const registration = await container!.register('./sw.js');
    // A test run that blocks workers resolves with nothing.
    if (!registration) return 'off';
    watch(registration);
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
    /** For a page that opens: goes on only where an earlier visit has registered. A first visit calls `start` once it can be played. */
    async resume() {
      if (await container?.getRegistration().catch(() => undefined)) await this.start();
    },
    updateReady: () => waiting() !== null,
    /** Asks the server for a newer version, which then downloads and waits. Without a network, nothing happens. */
    async check() {
      await registration?.update().catch(() => {});
    },
    /**
     * The player's tap: saves, then activates the waiting version and reloads into it.
     * False, with the old version still in charge, if the save or the activation failed.
     */
    async update(save: () => Promise<boolean> = async () => true) {
      const worker = waiting();
      if (!worker || !await save()) return false;
      worker.postMessage('activate-update');
      if (!await activated(worker)) return false;
      reload();
      return true;
    },
  };
}

export const offline = createOffline(import.meta.env.PROD && typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined);
