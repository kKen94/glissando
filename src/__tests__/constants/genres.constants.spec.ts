import { describe, expect, expectTypeOf, it } from 'vitest';

import { GENRE_FAMILIES } from '@constants';
import type { FamilyId } from '@models';

describe('Given the families of genres', () => {
  it('Then GENRE_FAMILIES has every family of the model, each once', () => {
    expectTypeOf<(typeof GENRE_FAMILIES)[number]['id']>().toEqualTypeOf<FamilyId>();
    expect(new Set(GENRE_FAMILIES.map(family => family.id)).size).toBe(GENRE_FAMILIES.length);
  });

  it('Then each family has genres, and no genre is in two families', () => {
    const styles = GENRE_FAMILIES.flatMap(family => [...family.styles]);

    expect(GENRE_FAMILIES.every(family => family.styles.length > 0)).toBe(true);
    expect(new Set(styles).size).toBe(styles.length);
  });
});
