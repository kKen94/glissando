import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StorageService } from '@services';

import { clearStorage } from '../_dom';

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

  it('Then a change made in another tab calls back for its key and for a cleared storage, while the page is open', () => {
    const listener = vi.fn();
    TestBed.inject(StorageService).watch('a', listener);
    const otherTab = (key: string | null): void => {
      window.dispatchEvent(new StorageEvent('storage', { key }));
    };

    otherTab('a');
    otherTab('b');
    otherTab(null);
    expect(listener).toHaveBeenCalledTimes(2);

    TestBed.resetTestingModule();
    otherTab('a');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('Then a page without a window has no other tab to watch', () => {
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: { defaultView: null } }] });

    expect(() => TestBed.inject(StorageService).watch('a', vi.fn())).not.toThrow();
  });
});
