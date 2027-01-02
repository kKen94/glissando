import { afterEach, describe, expect, it, vi } from 'vitest';

import { isLanguage, namesText } from '@helpers';

describe('Given a value checked as an interface language', () => {
  it.each(['it', 'en', 'de', 'es', 'fr'])('Then %s is a language', value => {
    expect(isLanguage(value)).toBe(true);
  });

  it.each(['', 'EN', 'pt', 'en-GB', null, undefined])('Then %s is not', value => {
    expect(isLanguage(value)).toBe(false);
  });
});

describe('Given names to write as a list', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['it', 'ListenBrainz, MusicBrainz e ReccoBeats'],
    ['en', 'ListenBrainz, MusicBrainz, and ReccoBeats'],
    ['de', 'ListenBrainz, MusicBrainz und ReccoBeats'],
    ['es', 'ListenBrainz, MusicBrainz y ReccoBeats'],
    ['fr', 'ListenBrainz, MusicBrainz et ReccoBeats'],
  ] as const)('Then the list follows the language: %s', (language, text) => {
    expect(namesText(['ListenBrainz', 'MusicBrainz', 'ReccoBeats'], language)).toBe(text);
  });

  it('Then no name makes no text', () => {
    expect(namesText([], 'en')).toBe('');
  });

  it('Then commas are between them in a browser that cannot write lists', () => {
    vi.stubGlobal('Intl', {});

    expect(namesText(['ListenBrainz', 'ReccoBeats'], 'it')).toBe('ListenBrainz, ReccoBeats');
    expect(namesText([], 'it')).toBe('');
  });
});
