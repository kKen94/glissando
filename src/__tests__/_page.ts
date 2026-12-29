import { readFileSync } from 'node:fs';

import type { Language } from '@models';

import { languagePage } from '../../scripts/pages/language-page';
import { readTexts } from '../../scripts/pages/read-texts';
import { PAGE_FILE } from './_paths';

/**
 * The page of a language, made from the page of the repository as the build makes it.
 *
 * @param language The language.
 * @returns The page, read as a search engine or another app reads it: without running it.
 */
export const pageIn = (language: Language): Document =>
  new DOMParser().parseFromString(
    languagePage(readFileSync(PAGE_FILE, 'utf8'), language, readTexts(language)),
    'text/html',
  );
