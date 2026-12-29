/**
 * Writes the pages of the site from the built `index.html`, next to it: see `site-files.ts`. The list of the files of
 * the installed app, `ngsw.json`, has the mark of each file as it was, so `npm run build` makes it again afterwards.
 *
 * Usage: `node --import ./scripts/atlas/register.ts scripts/pages/build.ts`, after `ng build`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { BROWSER_FOLDER } from './browser-folder.constants';
import { readTexts } from './read-texts';
import { siteFiles } from './site-files';

const built = readFileSync(join(BROWSER_FOLDER, 'index.html'), 'utf8');
for (const [name, text] of Object.entries(siteFiles(built, readTexts))) {
  writeFileSync(join(BROWSER_FOLDER, name), text);
}
