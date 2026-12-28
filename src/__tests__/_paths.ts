import { createRequire } from 'node:module';
import { resolve } from 'node:path';

// The files the tests read outside the app's code.

/** The repository's root. */
export const ROOT_DIR = resolve(import.meta.dirname, '../..');

/** The files the site gives as they are: the icons, the app's card and its service worker. */
export const PUBLIC_DIR = resolve(ROOT_DIR, 'public');

/** The page every address of the app opens. */
export const PAGE_FILE = resolve(ROOT_DIR, 'src/index.html');

/** What the installed app keeps on the device, from which the build writes the list of the files. */
export const WORKER_CONFIG_FILE = resolve(ROOT_DIR, 'ngsw-config.json');

/** Angular's service worker, which ours starts. */
export const ANGULAR_WORKER_FILE = createRequire(import.meta.url).resolve('@angular/service-worker/ngsw-worker.js');
