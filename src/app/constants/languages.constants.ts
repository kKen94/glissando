/**
 * The languages the interface speaks. Each one has its translation file in `public/i18n/<code>.json`, and the
 * translation spec fails if a file is missing or if the files do not have the same keys.
 */
export const LANGUAGES = ['it', 'en', 'de', 'es', 'fr'] as const;

/** One of the interface languages, as its ISO 639-1 code. */
export type Language = (typeof LANGUAGES)[number];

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

/**
 * Narrows any string to an interface language.
 *
 * @param value A language code, such as a stored choice or the primary subtag of a browser language.
 * @returns Whether the value is one of {@link LANGUAGES}.
 */
export const isLanguage = (value: string | null | undefined): value is Language =>
  LANGUAGES.some(language => language === value);
