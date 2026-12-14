import { describe, expect, it } from 'vitest';

import { MOODS } from '@constants';

describe('Given the moods', () => {
  it('Then there are ten faces, each with its own emoji and color', () => {
    expect(MOODS).toHaveLength(10);
    expect(new Set(MOODS.map(mood => mood.emoji)).size).toBe(10);
    expect(new Set(MOODS.map(mood => mood.color)).size).toBe(10);
  });
});
