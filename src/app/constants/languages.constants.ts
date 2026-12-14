import type { Language } from '@models';

/**
 * The languages the interface speaks. Each one has its translation file in `public/i18n/<code>.json`, and the
 * translation spec fails if a file is missing or if the files do not have the same keys.
 */
export const LANGUAGES = ['it', 'en', 'de', 'es', 'fr'] as const satisfies readonly Language[];

/** The language used when the browser asks for none of {@link LANGUAGES}, and for any key a translation lacks. */
export const DEFAULT_LANGUAGE: Language = 'en';

/** Each language written in itself, as the language picker shows it: a reader finds their own name in any language. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = {
  it: 'Italiano',
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
};

/** Where the language a person picked is remembered, in the browser's local storage. */
export const LANGUAGE_STORAGE_KEY = 'glissando.language';
