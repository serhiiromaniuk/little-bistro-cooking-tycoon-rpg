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
const container = (register: () => Promise<unknown>) => ({ register: register as ServiceWorkerContainer['register'] });

describe('offline status', () => {
  it('stays off where the page has no workers, or the test runner blocks them', async () => {
    for (const offline of [createOffline(undefined), createOffline(container(async () => undefined))]) {
      await offline.start();
      expect(offline.status()).toBe('off');
    }
  });

  it('says ready only after the install is done and the worker confirms its cache', async () => {
    const worker = fakeWorker('installing', () => true);
    const offline = createOffline(container(async () => ({ active: null, installing: worker })));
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
        return { active: null, installing: worker };
      }
      if (installs === 2) throw new TypeError('the network is gone');
      return { active: fakeWorker('activated', () => installs === 4), installing: null };
    }));
    for (const expected of ['failed', 'failed', 'failed', 'ready']) {
      await offline.start();
      expect(offline.status()).toBe(expected);
    }
    await offline.start();
    expect(installs).toBe(4);
  });
});
