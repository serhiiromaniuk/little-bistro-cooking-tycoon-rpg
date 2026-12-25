import { expect, test as base, type Page } from '@playwright/test';

/** `test` that also fails on console errors, page errors and requests to another origin. */
export const test = base.extend<{ cleanBrowser: void }>({
  cleanBrowser: [
    async ({ context, baseURL }, use) => {
      const origin = new URL(baseURL!).origin;
      const problems: string[] = [];
      const checkOrigin = (url: string) => {
        const target = new URL(url);
        // data: and blob: URLs never leave the browser.
        if (target.protocol === 'data:' || target.protocol === 'blob:') return;
        if (target.protocol === 'ws:') target.protocol = 'http:';
        if (target.protocol === 'wss:') target.protocol = 'https:';
        if (target.origin !== origin) {
          problems.push(`request to another origin: ${url}`);
        }
      };

      context.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
      });
      context.on('weberror', (webError) => {
        problems.push(`page error: ${webError.error().message}`);
      });
      context.on('request', (request) => checkOrigin(request.url()));
      context.on('page', (page) => page.on('websocket', (socket) => checkOrigin(socket.url())));

      await use();

      expect(problems, 'browser problems').toEqual([]);
    },
    { auto: true },
  ],
});

/** Change what the page reports, as switching apps or locking the phone does. */
export function setHidden(page: Page, hidden: boolean) {
  return page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

/** From the title of a saved game: starts over, confirming as a player does. */
export async function startNewGame(page: Page) {
  await page.getByRole('button', { name: 'Нова гра' }).tap();
  await page.getByRole('button', { name: 'Почати заново' }).tap();
}

type Saved = { saveRevision: number; state: { tick: number } } | undefined;

/** Both stored slots. Call only once the app has opened its database. */
export function savedSlots(page: Page) {
  return page.evaluate(() => new Promise<{ primary: Saved; backup: Saved }>((resolve, reject) => {
    const open = indexedDB.open('little-bistro-save');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const store = open.result.transaction('slots').objectStore('slots');
      const primary = store.get('primary');
      const backup = store.get('backup');
      store.transaction.onerror = () => reject(store.transaction.error);
      store.transaction.oncomplete = () => {
        open.result.close();
        resolve({ primary: primary.result?.value, backup: backup.result?.value });
      };
    };
  }));
}

export { expect };
