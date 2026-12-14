import { describe, expect, it } from 'vitest';

import { isRecord, stringsOf } from '@helpers';

describe('Given a value read back from storage', () => {
  it('Then the checks of stored values tell objects and lists of strings apart', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(stringsOf(['a', 1, 'b'])).toEqual(['a', 'b']);
    expect(stringsOf('a')).toEqual([]);
  });
});
