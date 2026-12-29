/**
 * Puts a text in the place of another one, which must be there once.
 *
 * @param html The page.
 * @param part What to replace.
 * @param replacement What to write there, as it is.
 * @returns The page; the build stops when the part is missing or repeated, as after a change to `src/index.html`.
 */
export const replaceOnce = (html: string, part: string, replacement: string): string => {
  const [before, after, ...others] = html.split(part);
  if (before === undefined || after === undefined || others.length > 0) {
    throw new Error(`The built page must have this once: ${part}`);
  }
  return `${before}${replacement}${after}`;
};
