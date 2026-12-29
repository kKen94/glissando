import { HTML_ENTITIES } from './html-entities.constants';

/**
 * Makes a text safe inside HTML, between two tags or between the quotes of an attribute.
 *
 * @param text The text.
 * @returns The text as HTML.
 */
export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, character => HTML_ENTITIES[character] ?? character);
