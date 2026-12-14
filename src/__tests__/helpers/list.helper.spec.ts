import { describe, expect, it } from 'vitest';

import { isList, toggled } from '@helpers';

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
});
