import { describe, expect, it } from 'vitest';

import { chunked, isList, toggled } from '@helpers';

describe('Given a list', () => {
  it('Then an item is added, or taken away when it is there', () => {
    expect(toggled(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggled(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('Then a value read from outside is told apart from a list', () => {
    expect(isList([1])).toBe(true);
    expect(isList({ length: 1 })).toBe(false);
    expect(isList(null)).toBe(false);
  });

  it('Then it is cut into pieces of a size, the last one shorter', () => {
    expect(chunked([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunked([], 40)).toEqual([]);
  });
});
