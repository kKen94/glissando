import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StorageService, isRecord, stringsOf } from '@services';

import { clearStorage } from '../helpers/dom';

describe('Given the browser storage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearStorage();
  });

  it('Then a value written comes back as it was, in the area it was written to', () => {
    const storage = TestBed.inject(StorageService);

    storage.write('local', 'a', { n: 1 });
    storage.write('session', 'b', ['x']);

    expect(storage.read('local', 'a')).toEqual({ n: 1 });
    expect(storage.read('session', 'b')).toEqual(['x']);
    expect(storage.read('session', 'a')).toBeUndefined();
    storage.remove('local', 'a');
    expect(storage.read('local', 'a')).toBeUndefined();
  });

  it('Then a broken value reads as missing', () => {
    localStorage.setItem('broken', '{');

    expect(TestBed.inject(StorageService).read('local', 'broken')).toBeUndefined();
  });

  it('Then a blocked or full storage never stops the page', () => {
    const storage = TestBed.inject(StorageService);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => storage.write('local', 'a', 1)).not.toThrow();
    expect(() => storage.remove('local', 'a')).not.toThrow();
  });

  it('Then the checks of stored values tell objects and lists of strings apart', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(stringsOf(['a', 1, 'b'])).toEqual(['a', 'b']);
    expect(stringsOf('a')).toEqual([]);
  });
});
