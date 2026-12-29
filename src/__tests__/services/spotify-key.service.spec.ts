import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { STORAGE_KEYS } from '@constants';
import { SpotifyKeyService } from '@services';

import { clearStorage } from '../_dom';
import { CLIENT_ID, FakeBrowser, ROOT, provideFakeSpotify } from '../_spotify';

const keyAt = (href = ROOT): { key: SpotifyKeyService; browser: FakeBrowser } => {
  const browser = new FakeBrowser(href);
  TestBed.configureTestingModule({ providers: provideFakeSpotify(browser) });
  return { key: TestBed.inject(SpotifyKeyService), browser };
};

describe('Given the Spotify key', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then a pasted Client ID is saved without the spaces a copy brings, and anything else is refused', () => {
    const { key } = keyAt();

    expect(key.save('0123 4567 89ab cdef\n0123456789abcdef')).toBe(true);
    expect(key.clientId()).toBe(CLIENT_ID);
    expect(key.shared()).toBe(false);
    expect(key.save('not a key')).toBe(false);
    expect(key.clientId()).toBe(CLIENT_ID);
  });

  it('Then the Redirect URI is the page root, and the friend link carries the key in the fragment', () => {
    const { key } = keyAt();

    expect(key.redirectUri()).toBe(ROOT);
    expect(key.shareLink()).toBeUndefined();
    key.save(CLIENT_ID);
    expect(key.shareLink()).toBe(`${ROOT}#key=${CLIENT_ID}`);
  });

  it('Then a forgotten key is gone from the browser too', () => {
    const { key } = keyAt();

    key.save(CLIENT_ID);
    key.forget();

    expect(key.clientId()).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEYS.key)).toBeNull();
  });

  describe('When the page opens from a friend link', () => {
    it('Then the key is kept as shared, and the address loses it so it is not shared again by mistake', () => {
      const { key, browser } = keyAt(`${ROOT}#key=${CLIENT_ID}`);

      expect(key.takeSharedKey()).toBe(true);

      expect(key.clientId()).toBe(CLIENT_ID);
      expect(key.shared()).toBe(true);
      expect(browser.address().href).toBe(ROOT);
    });

    it('Then a broken key is not kept, and the address loses it all the same', () => {
      const { key, browser } = keyAt(`${ROOT}#key=nonsense`);

      expect(key.takeSharedKey()).toBe(true);

      expect(key.clientId()).toBeUndefined();
      expect(browser.replaceAddress).toHaveBeenCalledWith(ROOT);
    });

    it('Then an address without a key changes nothing', () => {
      const { key, browser } = keyAt(`${ROOT}genres`);

      expect(key.takeSharedKey()).toBe(false);

      expect(browser.replaceAddress).not.toHaveBeenCalled();
    });
  });

  it('Then a key stored on an earlier visit is read back, and a broken one is ignored', () => {
    localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: true }));
    expect(keyAt().key.shared()).toBe(true);

    TestBed.resetTestingModule();
    localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: 'short' }));
    expect(keyAt().key.clientId()).toBeUndefined();
  });
});
