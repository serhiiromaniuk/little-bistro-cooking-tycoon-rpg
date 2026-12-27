import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serviceWorker } from '../../scripts/sw-plugin';
import { createOffline } from '../../src/platform/offline';

let dist: string;
beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), 'bistro-dist-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'index.html'), '<html>');
  writeFileSync(join(dist, 'assets/game-a.js'), 'game');
  writeFileSync(join(dist, 'sw.js'), 'an earlier worker');
});
afterAll(() => rmSync(dist, { recursive: true, force: true }));

const listOf = (source: string) => JSON.parse(/const FILES = (.*);/.exec(source)![1]!) as string[];
const versionOf = (source: string) => /const CACHE = 'bistro-(.*)';/.exec(source)![1]!;

describe('the built worker', () => {
  it('lists every built file but itself, with the folder for index.html', () => {
    expect(listOf(serviceWorker(dist))).toEqual(['./assets/game-a.js', './']);
  });

  it('gets a new version when a file changes, and only then', () => {
    const before = versionOf(serviceWorker(dist));
    expect(versionOf(serviceWorker(dist))).toBe(before);
    writeFileSync(join(dist, 'index.html'), '<html lang="uk">');
    expect(versionOf(serviceWorker(dist))).not.toBe(before);
  });
});

/** A worker as `register` hands it out; `answer` is its reply to «is the cache complete?». */
function fakeWorker(state: ServiceWorkerState, answer: () => boolean) {
  const target = new EventTarget();
  const worker = Object.assign(target, {
    state,
    become(next: ServiceWorkerState) { worker.state = next; target.dispatchEvent(new Event('statechange')); },
    postMessage(_: unknown, [port]: MessagePort[]) { port!.postMessage(answer()); port!.close(); },
  });
  return worker;
}
/** A registration is an event target too: `updatefound` tells of a newer version. */
const fakeRegistration = (parts: { active?: unknown; installing?: unknown; waiting?: unknown }) =>
  Object.assign(new EventTarget(), { active: null, installing: null, waiting: null, update: async () => {} }, parts) as EventTarget & Record<string, any>;
const container = (register: () => Promise<unknown>, known: unknown = undefined) =>
  ({ register: register as ServiceWorkerContainer['register'], getRegistration: (async () => known) as ServiceWorkerContainer['getRegistration'] });

describe('offline status', () => {
  it('stays off where the page has no workers, or the test runner blocks them', async () => {
    for (const offline of [createOffline(undefined), createOffline(container(async () => undefined))]) {
      await offline.start();
      expect(offline.status()).toBe('off');
    }
  });

  it('leaves a first visit alone until it is started, and takes up what an earlier visit registered', async () => {
    let registered = 0;
    const registration = fakeRegistration({ active: fakeWorker('activated', () => true) });
    const register = async () => { registered++; return registration; };
    const first = createOffline(container(register));
    await first.resume();
    expect([registered, first.status()]).toEqual([0, 'off']);
    await first.start();
    expect([registered, first.status()]).toEqual([1, 'ready']);
    const later = createOffline(container(register, registration));
    await later.resume();
    expect([registered, later.status()]).toEqual([2, 'ready']);
  });

  it('says ready only after the install is done and the worker confirms its cache', async () => {
    const worker = fakeWorker('installing', () => true);
    const offline = createOffline(container(async () => fakeRegistration({ installing: worker })));
    const seen: string[] = [];
    offline.subscribe(() => seen.push(offline.status()));
    const started = offline.start();
    await Promise.resolve();
    worker.become('installed');
    expect(offline.status()).toBe('caching');
    worker.become('activated');
    await started;
    expect(seen).toEqual(['caching', 'ready']);
  });

  it('fails on a lost install or an incomplete cache, and tries again when asked', async () => {
    let installs = 0;
    const offline = createOffline(container(async () => {
      if (++installs === 1) {
        const worker = fakeWorker('installing', () => true);
        queueMicrotask(() => worker.become('redundant'));
        return fakeRegistration({ installing: worker });
      }
      if (installs === 2) throw new TypeError('the network is gone');
      return fakeRegistration({ active: fakeWorker('activated', () => installs === 4) });
    }));
    for (const expected of ['failed', 'failed', 'failed', 'ready']) {
      await offline.start();
      expect(offline.status()).toBe(expected);
    }
    await offline.start();
    expect(installs).toBe(4);
  });
});

describe('the offer of a new version', () => {
  /** A page that runs a version, and the registration on which a newer one turns up. */
  async function running() {
    const registration = fakeRegistration({ active: fakeWorker('activated', () => true) });
    const log: string[] = [];
    const offline = createOffline(container(async () => registration), () => log.push('reload'));
    await offline.start();
    const arrive = () => {
      const worker = fakeWorker('installing', () => true);
      worker.postMessage = (message: unknown) => { log.push(String(message)); queueMicrotask(() => worker.become('activated')); };
      registration.installing = worker;
      registration.dispatchEvent(new Event('updatefound'));
      return worker;
    };
    const install = (worker: ReturnType<typeof fakeWorker>) => {
      Object.assign(registration, { installing: null, waiting: worker });
      worker.become('installed');
    };
    return { registration, offline, log, arrive, install };
  }

  it('waits for the whole download, and drops one that was cut off', async () => {
    const { registration, offline, arrive, install } = await running();
    let told = 0;
    offline.subscribe(() => told++);
    const lost = arrive();
    expect(offline.updateReady()).toBe(false);
    registration.installing = null;
    lost.become('redundant');
    expect(offline.updateReady()).toBe(false);
    const next = arrive();
    const before = told;
    install(next);
    expect(offline.updateReady()).toBe(true);
    expect(told).toBeGreaterThan(before);
  });

  it('saves first, then activates and reloads', async () => {
    const { offline, log, arrive, install } = await running();
    install(arrive());
    expect(log).toEqual([]);
    expect(await offline.update(async () => { log.push('save'); return true; })).toBe(true);
    expect(log).toEqual(['save', 'activate-update', 'reload']);
  });

  it('is cancelled by a failed save, and offered again', async () => {
    const { offline, log, arrive, install } = await running();
    install(arrive());
    expect(await offline.update(async () => false)).toBe(false);
    expect(log).toEqual([]);
    expect(offline.updateReady()).toBe(true);
  });

  it('is not made of the first install, which has nothing to replace', async () => {
    const registration = fakeRegistration({ waiting: fakeWorker('installed', () => true) });
    const offline = createOffline(container(async () => registration), () => { throw new Error('reload'); });
    void offline.start();
    await Promise.resolve();
    await Promise.resolve();
    expect(offline.updateReady()).toBe(false);
    expect(await offline.update()).toBe(false);
  });
});

// Exercise the worker itself, including a previous build's lazy file after a claim.
describe('worker update cache safety', () => {
  it('waits until asked to activate and serves older cached files without replacing the new shell', async () => {
    const { runInNewContext } = await import('node:vm');
    const handlers: Record<string, (event: any) => void> = {};
    const old = new Map([['https://bistro.test/assets/old.js', 'old chunk'], ['https://bistro.test/', 'old shell']]);
    const current = new Map([['https://bistro.test/', 'new shell']]);
    let skipped = 0;
    const stores: Record<string, Map<string, string>> = { 'bistro-old': old, 'bistro-new': current, unrelated: new Map([['https://bistro.test/private', 'private']]) };
    const caches = {
      keys: async () => Object.keys(stores),
      open: async (name: string) => ({ match: async (request: string | { url: string }) => stores[name]?.get(typeof request === 'string' ? request : request.url) }),
    };
    const self = { location: new URL('https://bistro.test/sw.js'), clients: { claim: async () => {} }, skipWaiting: async () => { skipped++; }, addEventListener: (name: string, fn: (event: any) => void) => { handlers[name] = fn; } };
    const source = serviceWorker(dist).replace(/const CACHE = .*;/, "const CACHE = 'bistro-new';");
    runInNewContext(source, { self, caches, URL, Request, fetch: async () => 'network' });
    const fetchFromWorker = async (url: string, mode = 'cors') => {
      let response: Promise<string> | undefined;
      handlers.fetch!({ request: { method: 'GET', url, mode }, respondWith: (value: Promise<string>) => { response = value; } });
      return response;
    };
    expect(await fetchFromWorker('https://bistro.test/assets/old.js')).toBe('old chunk');
    expect(await fetchFromWorker('https://bistro.test/', 'navigate')).toBe('new shell');
    expect(await fetchFromWorker('https://bistro.test/private')).toBeUndefined();
    expect(skipped).toBe(0);
    let activation: Promise<void> | undefined;
    handlers.message!({ data: 'activate-update', waitUntil: (value: Promise<void>) => { activation = value; } });
    await activation;
    expect(skipped).toBe(1);
  });

  it('rejects an interrupted installation without activating it', async () => {
    const { runInNewContext } = await import('node:vm');
    const handlers: Record<string, (event: any) => void> = {};
    let skipped = 0;
    const self = { location: new URL('https://bistro.test/sw.js'), clients: { claim: async () => {} }, skipWaiting: async () => { skipped++; }, addEventListener: (name: string, fn: (event: any) => void) => { handlers[name] = fn; } };
    const caches = { open: async () => ({ match: async () => undefined, addAll: async () => { throw new Error('download interrupted'); } }) };
    runInNewContext(serviceWorker(dist), { self, caches, URL, Request: class { constructor(_url: string) {} } });
    let installation: Promise<void> | undefined;
    handlers.install!({ waitUntil: (value: Promise<void>) => { installation = value; } });
    await expect(installation).rejects.toThrow('download interrupted');
    expect(skipped).toBe(0);
  });

  it('keeps only the version that was in charge before it, and leaves a newer download alone', async () => {
    const { runInNewContext } = await import('node:vm');
    const handlers: Record<string, (event: any) => void> = {};
    const used = 'https://bistro.test/used-version';
    // In the order the caches were made: two that ran, a download never activated, this one, one still installing.
    const stores = new Map<string, Set<string>>([
      ['bistro-first', new Set([used])], ['other-app', new Set()], ['bistro-second', new Set([used])],
      ['bistro-skipped', new Set()], ['bistro-new', new Set()], ['bistro-next', new Set()],
    ]);
    const caches = {
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      open: async (name: string) => ({
        put: async (url: string) => { stores.get(name)!.add(url); },
        match: async (url: string) => stores.get(name)!.has(url) || undefined,
      }),
    };
    let claimed = 0;
    const self = { location: new URL('https://bistro.test/sw.js'), clients: { claim: async () => { claimed++; } }, addEventListener: (name: string, fn: (event: any) => void) => { handlers[name] = fn; } };
    const source = serviceWorker(dist).replace(/const CACHE = .*;/, "const CACHE = 'bistro-new';");
    runInNewContext(source, { self, caches, URL, Response });
    let activation: Promise<void> | undefined;
    handlers.activate!({ waitUntil: (value: Promise<void>) => { activation = value; } });
    await activation;
    expect([...stores.keys()]).toEqual(['other-app', 'bistro-second', 'bistro-new', 'bistro-next']);
    expect(stores.get('bistro-new')).toContain(used);
    expect(claimed).toBe(1);
  });
});
