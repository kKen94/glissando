import { ABOUT_QUESTIONS, ABOUT_STEPS } from '@constants';
import type { AboutItem } from '@models';

import { escapeHtml } from './escape-html';
import { textOf } from './text-of';
import type { Texts } from './texts.model';
import { WORDS_CLASS } from './words-class.constants';

/**
 * The words of the welcome screen in one language, for who reads the page without running it: many search engines, the
 * assistants, a browser without JavaScript. They are the same the app shows, in the same order, and the app takes their
 * place when it starts.
 *
 * @param texts The texts of the language.
 * @returns The HTML to put inside `gls-root`.
 */
export const wordsOf = (texts: Texts): string => {
  const say = (key: string): string => escapeHtml(textOf(texts, key));
  const item = ({ title, text }: AboutItem): string => `<h3>${say(title)}</h3><p>${say(text)}</p>`;
  return [
    `<div class="${WORDS_CLASS}">`,
    `<main class="main"><h1>Glissando</h1><p class="lead">${say('welcome.text')}</p></main>`,
    `<section class="main"><h2>${say('about.title')}</h2>`,
    `<ol>${ABOUT_STEPS.map(step => `<li>${item(step)}</li>`).join('')}</ol>`,
    ...ABOUT_QUESTIONS.map(item),
    '</section></div>',
  ].join('\n');
};
