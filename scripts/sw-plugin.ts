import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const template = new URL('./service-worker.js', import.meta.url);

/** The worker for what `directory` holds: its list of files, and a version that changes with them. */
export function serviceWorker(directory: string): string {
  const source = readFileSync(template, 'utf8');
  // The worker's own text is part of the version, so a changed worker gets a cache of its own.
  const hash = createHash('sha256').update(source);
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((file) => file !== 'sw.js')
    .sort();
  for (const file of files) hash.update(`\0${file}\0`).update(readFileSync(join(directory, file)));
  // Some static hosts redirect `index.html` to the folder, and a navigation refuses a redirect.
  const list = files.map((file) => file === 'index.html' ? './' : `./${file}`);
  return source
    .replace('__VERSION__', hash.digest('hex').slice(0, 12))
    .replace('__FILES__', JSON.stringify(list));
}

/** Writes `sw.js` beside the finished build. */
export function offlinePlugin(): Plugin {
  let directory = '';
  return {
    name: 'little-bistro-offline',
    apply: 'build',
    configResolved(config) { directory = join(config.root, config.build.outDir); },
    // Last, when public files and index.html are all on disk.
    writeBundle: { order: 'post', handler() { writeFileSync(join(directory, 'sw.js'), serviceWorker(directory)); } },
  };
}
