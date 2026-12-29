import { DEFAULT_LANGUAGE, LANGUAGES } from '@constants';
import type { Language } from '@models';

import { addressPath } from './address-path.helper';

/**
 * The path of a language's page, for search engines and for the people they send. The root is the page of the default
 * language, and speaks to each person in their own; every other language has a page that always speaks it.
 *
 * @param language The language.
 * @returns The path from the page's root, such as `it`; empty for the default language.
 */
export const languagePath = (language: Language): string => (language === DEFAULT_LANGUAGE ? '' : language);

/**
 * The language an address asks for.
 *
 * @param url An address from the page's root, such as `/it?x=1`.
 * @returns The language, or undefined where the address asks for none: the root and the other screens.
 */
export const languageOfPage = (url: string): Language | undefined => {
  const path = addressPath(url);
  return LANGUAGES.find(language => path !== '' && languagePath(language) === path);
};
