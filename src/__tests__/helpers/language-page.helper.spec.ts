import { describe, expect, it } from 'vitest';

import { DEFAULT_LANGUAGE, LANGUAGES } from '@constants';
import { languageOfPage, languagePath } from '@helpers';

const OTHERS = LANGUAGES.filter(language => language !== DEFAULT_LANGUAGE);

describe('Given the page of each language', () => {
  it('Then the default language has the root, and every other one an address of its own', () => {
    expect(languagePath(DEFAULT_LANGUAGE)).toBe('');
    expect(OTHERS.map(languagePath)).toEqual(['it', 'de', 'es', 'fr']);
  });

  it.each(OTHERS)('Then the address of the page of %s asks for it, with or without a query and slashes', language => {
    const path = languagePath(language);

    expect([path, `/${path}`, `/${path}/`, `/${path}?x=1#y`].map(languageOfPage)).toEqual(Array(4).fill(language));
  });

  it.each(['', '/', '/?from=/it', '/en', '/pt', '/IT', '/feel', '/it/feel'])('Then "%s" asks for none', url => {
    expect(languageOfPage(url)).toBeUndefined();
  });
});
