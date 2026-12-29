import type { Language } from '@models';

import { headOf } from './head';
import { replaceOnce } from './replace-once';
import type { Texts } from './texts.model';
import { wordsOf } from './words';

/**
 * The page of one language: the built page, with its head and its words in that language.
 *
 * @param built The `index.html` that the build writes from `src/index.html`.
 * @param language The language.
 * @param texts Its texts.
 * @returns The page.
 */
export const languagePage = (built: string, language: Language, texts: Texts): string =>
  [
    ['<html lang="en"', `<html lang="${language}"`],
    ['<title>Glissando</title>', headOf(language, texts)],
    ['<gls-root></gls-root>', `<gls-root>${wordsOf(texts)}</gls-root>`],
  ].reduce((page, [part = '', replacement = '']) => replaceOnce(page, part, replacement), built);
