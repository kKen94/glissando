import { describe, expect, it } from 'vitest';

import { isFamilyId, isStyleOf } from '@helpers';

describe('Given the families of genres', () => {
  it('Then a family and its genres are recognized, and a genre of another family is not', () => {
    expect(isFamilyId('rock')).toBe(true);
    expect(isFamilyId('polka')).toBe(false);
    expect(isFamilyId(3)).toBe(false);
    expect(isStyleOf('rock', 'genres.style.grunge')).toBe(true);
    expect(isStyleOf('jazz', 'genres.style.grunge')).toBe(false);
    expect(isStyleOf('rock', 7)).toBe(false);
  });
});
