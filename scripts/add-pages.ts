/**
 * Gives every screen a page of its own, such as `feel.html`, and the site its `404.html`: they are copies of the built
 * `index.html`, and `<base href>` keeps every file they load where it is. GitHub Pages answers `/glissando/feel` with
 * `feel.html`; without it, the answer would have the status 404, and a link to that screen would show no preview where
 * it is sent. Any other address gets `404.html`: being the page itself, it opens the app, which goes back to the start.
 *
 * Usage: `node --import ./scripts/atlas/register.ts scripts/add-pages.ts`, after `ng build`.
 */
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';

import { SCREENS } from '@constants';

const BROWSER = join(import.meta.dirname, '..', 'dist', 'glissando', 'browser');

const names = [...Object.values(SCREENS).filter(screen => screen !== SCREENS.welcome), '404'];
await Promise.all(names.map(async name => copyFile(join(BROWSER, 'index.html'), join(BROWSER, `${name}.html`))));
