import { describe, expect, it } from 'vitest';

import { addressPath } from '@helpers';

describe('Given an address of the app', () => {
  it.each([
    ['/', ''],
    ['', ''],
    ['?from=/it', ''],
    ['/genres?x=1', 'genres'],
    ['/it#key=1', 'it'],
    ['/done/', 'done'],
    ['/no/such/page', 'no/such/page'],
  ])('Then the path of "%s" is "%s"', (url, path) => {
    expect(addressPath(url)).toBe(path);
  });
});
