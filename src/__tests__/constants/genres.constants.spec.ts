import { describe, expect, it } from 'vitest';

import { GENRE_FAMILIES } from '@constants';

describe('Given the families of genres', () => {
  it('Then each family has genres, and no genre is in two families', () => {
    const styles = GENRE_FAMILIES.flatMap(family => [...family.styles]);

    expect(GENRE_FAMILIES.every(family => family.styles.length > 0)).toBe(true);
    expect(new Set(styles).size).toBe(styles.length);
  });
});
