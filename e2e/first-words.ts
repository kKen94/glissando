import { ABOUT_QUESTIONS, ABOUT_STEPS } from '@constants';

import { textsOf } from './translations';

/** The titles and the paragraphs of a page, in its order. */
export const TITLES_AND_TEXTS = ':is(h1, h2, h3, p)';

/**
 * The words of the first screen in a language, one for each title and paragraph, in the order of the page.
 *
 * @param language The language code, such as `it`.
 * @returns The texts.
 */
export const firstWordsIn = (language: string): string[] => {
  const texts = textsOf(language);
  const items = [...ABOUT_STEPS, ...ABOUT_QUESTIONS].flatMap(({ title, text }) => [title, text]);
  return ['Glissando', ...['welcome.text', 'about.title', ...items].map(key => texts[key] ?? `No text for ${key}`)];
};
