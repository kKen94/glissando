import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Language } from '@models';

import { TEXTS_FOLDER } from './texts-folder.constants';
import type { Texts } from './texts.model';

/**
 * The texts of a language, from the file the app loads too.
 *
 * @param language The language.
 * @returns Its texts.
 */
export const readTexts = (language: Language): Texts =>
  JSON.parse(readFileSync(join(TEXTS_FOLDER, `${language}.json`), 'utf8')) as Texts;
