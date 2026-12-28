import type { Page } from '@playwright/test';

/**
 * The lines of the consent text that read badly: pushed away from its left edge, or with nothing but punctuation. It
 * happens when a button inside a sentence takes two lines, as a button is laid out as one block.
 *
 * @param page The page.
 * @returns The words of each of those lines; none where the screen has no consent text.
 */
export const brokenLines = async (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const text = document.querySelector('[data-automation="consent"]');
    if (!text) {
      return [];
    }
    const edge = text.getBoundingClientRect().left;
    const lines: { bottom: number; left: number; words: string }[] = [];
    const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      for (const { 0: word, index } of (node.textContent ?? '').matchAll(/\S+/gu)) {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
        const box = range.getBoundingClientRect();
        const line = lines.find(({ bottom }) => Math.abs(bottom - box.bottom) < box.height / 2);
        if (line) {
          line.left = Math.min(line.left, box.left);
          line.words += ` ${word}`;
        } else {
          lines.push({ bottom: box.bottom, left: box.left, words: word });
        }
      }
    }
    return lines
      .filter(({ left, words }) => Math.round(left - edge) > 0 || !/\p{L}/u.test(words))
      .map(({ words }) => words);
  });
