import { describe, expect, it } from 'vitest';

import { SCREENS } from '@constants';
import { screenOf } from '@helpers';

describe('Given the screens and the ways through them', () => {
  it('Then an address names its screen, with or without query, fragment and slashes', () => {
    expect(screenOf('/')).toBe(SCREENS.welcome);
    expect(screenOf('')).toBe(SCREENS.welcome);
    expect(screenOf('/genres?x=1')).toBe(SCREENS.genres);
    expect(screenOf('/playlist#top')).toBe(SCREENS.playlist);
    expect(screenOf('/done/')).toBe(SCREENS.done);
    expect(screenOf('/no/such/page')).toBeUndefined();
  });

  it('Then the page of a language is the welcome screen', () => {
    expect(['/it', '/de?x=1', '/es/', '/fr#key=1'].map(screenOf)).toEqual(Array(4).fill(SCREENS.welcome));
    expect(screenOf('/pt')).toBeUndefined();
  });
});
