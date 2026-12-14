import { describe, expect, expectTypeOf, it } from 'vitest';

import { FLOWS, SCREENS } from '@constants';
import type { Screen } from '@models';

describe('Given the screens and the ways through them', () => {
  it('Then SCREENS names every screen of the model, each with a path of its own', () => {
    expectTypeOf<(typeof SCREENS)[keyof typeof SCREENS]>().toEqualTypeOf<Screen>();
    expect(new Set(Object.values(SCREENS)).size).toBe(Object.keys(SCREENS).length);
  });

  it('Then every way ends on the playlist, through both moods', () => {
    for (const steps of Object.values(FLOWS)) {
      expect(steps.slice(-3)).toEqual([SCREENS.feel, SCREENS.goal, SCREENS.playlist]);
    }
  });
});
