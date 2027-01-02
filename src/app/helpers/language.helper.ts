import { LANGUAGES } from '@constants';
import type { Language } from '@models';

/**
 * Narrows any value to an interface language.
 *
 * @param value A language code, such as a stored choice or the primary subtag of a browser language.
 * @returns Whether the value is one of {@link LANGUAGES}.
 */
export const isLanguage = (value: unknown): value is Language => LANGUAGES.some(language => language === value);

/**
 * Names as a list, such as "ListenBrainz and ReccoBeats". A browser that cannot write lists puts commas between them:
 * Safari takes that from the system, and before macOS 11 no version of it can.
 *
 * @param names The names.
 * @param language The page's language.
 * @returns The list; an empty text for no name.
 */
export const namesText = (names: readonly string[], language: Language): string =>
  'ListFormat' in Intl ? new Intl.ListFormat(language, { type: 'conjunction' }).format(names) : names.join(', ');
