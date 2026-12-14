/**
 * Copies the built `index.html` to `404.html`. GitHub Pages answers an address with no file, such as
 * `/glissando/genres` opened again from the history, with the site's `404.html`: being the page itself, it opens the
 * app, and the app shows the screen of that address. `<base href>` keeps every file it loads where it is.
 *
 * Usage: `node scripts/add-404.ts`, after `ng build`.
 */
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';

const BROWSER = join(import.meta.dirname, '..', 'dist', 'glissando', 'browser');

await copyFile(join(BROWSER, 'index.html'), join(BROWSER, '404.html'));
