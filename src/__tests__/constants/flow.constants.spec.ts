import { describe, expect, it } from 'vitest';

import { FLOWS, SCREENS, screenOf } from '@constants';

describe('Given the screens and the ways through them', () => {
  it('Then an address names its screen, with or without query, fragment and slashes', () => {
    expect(screenOf('/')).toBe(SCREENS.welcome);
    expect(screenOf('')).toBe(SCREENS.welcome);
    expect(screenOf('/genres?x=1')).toBe(SCREENS.genres);
    expect(screenOf('/playlist#top')).toBe(SCREENS.playlist);
    expect(screenOf('/done/')).toBe(SCREENS.done);
    expect(screenOf('/no/such/page')).toBeUndefined();
  });

  it('Then every way ends on the playlist, through both moods', () => {
    for (const steps of Object.values(FLOWS)) {
      expect(steps.slice(-3)).toEqual([SCREENS.feel, SCREENS.goal, SCREENS.playlist]);
    }
  });
});
