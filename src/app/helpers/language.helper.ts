import { LANGUAGES } from '@constants';
import type { Language } from '@models';

/**
 * Narrows any string to an interface language.
 *
 * @param value A language code, such as a stored choice or the primary subtag of a browser language.
 * @returns Whether the value is one of {@link LANGUAGES}.
 */
export const isLanguage = (value: string | null | undefined): value is Language =>
  LANGUAGES.some(language => language === value);
