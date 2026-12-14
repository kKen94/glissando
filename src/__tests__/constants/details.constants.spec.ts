import { describe, expect, expectTypeOf, it } from 'vitest';

import { DECADES, LYRICS } from '@constants';
import type { Decade, Lyrics } from '@models';

describe('Given the tastes a person can prefer', () => {
  it('Then DECADES and LYRICS have every decade and every language of the lyrics of the models, each once', () => {
    expectTypeOf<(typeof DECADES)[number]['id']>().toEqualTypeOf<Decade>();
    expectTypeOf<(typeof LYRICS)[number]['id']>().toEqualTypeOf<Lyrics>();
    expect(new Set(DECADES.map(decade => decade.id)).size).toBe(DECADES.length);
    expect(new Set(LYRICS.map(lyrics => lyrics.id)).size).toBe(LYRICS.length);
  });
});
