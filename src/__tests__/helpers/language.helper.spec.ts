import { describe, expect, it } from 'vitest';

import { isLanguage } from '@helpers';

describe('Given a value checked as an interface language', () => {
  it.each(['it', 'en', 'de', 'es', 'fr'])('Then %s is a language', value => {
    expect(isLanguage(value)).toBe(true);
  });

  it.each(['', 'EN', 'pt', 'en-GB', null, undefined])('Then %s is not', value => {
    expect(isLanguage(value)).toBe(false);
  });
});
