import { vi } from 'vitest';

/**
 * Makes the browser ask for these languages, in this order, as `navigator.languages` does.
 *
 * @param tags BCP 47 language tags, such as `de-CH`.
 */
export const useBrowserLanguages = (...tags: string[]): void => {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(tags);
};
