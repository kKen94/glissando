import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@constants';
import { LanguageService } from '@services';

import { useBrowserLanguages } from '../_browser';
import { clearStorage } from '../_dom';
import { provideTestTranslations, textIn } from '../_translations';

/** Opens the page at an address, as a visit or a reload does: the service starts afresh, the storage stays. */
const openAt = async (address: string): Promise<LanguageService> => {
  window.history.replaceState(null, '', address);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
  const service = TestBed.inject(LanguageService);
  await service.start();
  return service;
};

describe('Given the language service', () => {
  let service: LanguageService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
    service = TestBed.inject(LanguageService);
  });

  afterEach(() => {
    // The blocked-storage specs replace localStorage itself: put it back before cleaning it.
    vi.restoreAllMocks();
    clearStorage();
    window.history.replaceState(null, '', '/');
    document.documentElement.lang = 'en';
  });

  describe('When it starts without a stored choice', () => {
    it('Then it takes the first browser language the interface speaks', async () => {
      expect.assertions(3);

      useBrowserLanguages('pt-BR', 'de-CH', 'en');

      await service.start();

      expect(service.current()).toBe('de');
      expect(document.documentElement.lang).toBe('de');
      expect(document.title).toBe(textIn('de', 'page.title'));
    });

    it('Then it falls back to English when the browser asks for none of them', async () => {
      expect.assertions(1);

      useBrowserLanguages('pt-BR', 'ja');

      await service.start();

      expect(service.current()).toBe('en');
    });

    it('Then it does not store the browser language, so a change in the browser shows on the next visit', async () => {
      expect.assertions(2);

      useBrowserLanguages('fr');

      await service.start();

      expect(localStorage).toHaveLength(0);
      expect(sessionStorage).toHaveLength(0);
    });
  });

  describe('When it starts from the page of a language', () => {
    beforeEach(() => {
      useBrowserLanguages('de');
      localStorage.setItem(STORAGE_KEYS.language, '"es"');
    });

    it('Then the page speaks it, whatever the browser asks for and the person picked before', async () => {
      expect.assertions(2);

      const service = await openAt('/it?from=a-search');

      expect(service.current()).toBe('it');
      expect(document.title).toBe(textIn('it', 'page.title'));
    });

    it('Then a reload of another screen speaks it too, and so does the way back from the sign-in', async () => {
      expect.assertions(1);

      await openAt('/it');

      expect([(await openAt('/feel')).current(), (await openAt('/connect')).current()]).toEqual(['it', 'it']);
    });

    it('Then the page of another language, opened later in the same tab, speaks its own', async () => {
      expect.assertions(2);

      await openAt('/it');

      expect((await openAt('/fr')).current()).toBe('fr');
      expect((await openAt('/feel')).current()).toBe('fr');
    });

    it('Then the next visit speaks the language picked before again', async () => {
      expect.assertions(1);

      await openAt('/it');
      sessionStorage.clear();

      expect((await openAt('/')).current()).toBe('es');
    });
  });

  describe('When it starts with a stored choice', () => {
    it('Then the stored choice wins over the browser', async () => {
      expect.assertions(1);

      useBrowserLanguages('de');
      localStorage.setItem(STORAGE_KEYS.language, '"es"');

      await service.start();

      expect(service.current()).toBe('es');
    });

    it.each(['"klingon"', 'es', '5', 'null'])(
      'Then a stored value that is not a language, %s, is ignored',
      async stored => {
        expect.assertions(1);

        useBrowserLanguages('it');
        localStorage.setItem(STORAGE_KEYS.language, stored);

        await service.start();

        expect(service.current()).toBe('it');
      },
    );
  });

  describe('When the storage is blocked', () => {
    it('Then it starts from the browser language', async () => {
      expect.assertions(1);

      useBrowserLanguages('it');
      vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      });

      await service.start();

      expect(service.current()).toBe('it');
    });

    it('Then a choice still changes the language, without being remembered', async () => {
      expect.assertions(2);

      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      });

      await service.choose('fr');

      expect(service.current()).toBe('fr');
      expect(localStorage).toHaveLength(0);
    });
  });

  describe('When the page has no window, as when it is rendered outside a browser', () => {
    it('Then it starts in the default language', async () => {
      expect.assertions(1);

      const address = 'https://example.org/';
      const page = {
        defaultView: null,
        documentElement: document.createElement('html'),
        location: { href: address },
        baseURI: address,
      };
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideTestTranslations(), { provide: DOCUMENT, useValue: page }] });

      await TestBed.inject(LanguageService).start();

      expect(page.documentElement.lang).toBe('en');
    });
  });

  describe('When a language is chosen', () => {
    it('Then the interface switches and the choice is remembered', async () => {
      expect.assertions(3);

      await service.choose('es');

      expect(service.current()).toBe('es');
      expect(document.documentElement.lang).toBe('es');
      expect(localStorage.getItem(STORAGE_KEYS.language)).toBe('"es"');
    });

    it('Then the title of the page follows, and an address of no language stays as it is', async () => {
      expect.assertions(2);

      const service = await openAt('/feel?x=1');
      await service.choose('fr');

      expect(document.title).toBe(textIn('fr', 'page.title'));
      expect(`${window.location.pathname}${window.location.search}`).toBe('/feel?x=1');
    });

    it('Then on the page of a language the address becomes that of the new one, and a reload speaks it', async () => {
      expect.assertions(4);

      await (await openAt('/it')).choose('de');

      expect(window.location.pathname).toBe('/de');
      expect((await openAt(window.location.href)).current()).toBe('de');

      await TestBed.inject(LanguageService).choose('en');

      expect(window.location.pathname).toBe('/');
      expect((await openAt(window.location.href)).current()).toBe('en');
    });
  });

  describe('When a text is put together in code', () => {
    it('Then it reads the translation with its values, and a key that names no text comes back as it is', async () => {
      expect.assertions(5);

      await service.choose('en');

      expect(service.text('playlist.length', { count: 6, duration: '24 min' })).toBe('6 songs · 24 min');
      expect(service.text('no.such.key')).toBe('no.such.key');
      expect(service.text('moods')).toBe('moods');
      expect(service.colon()).toBe(': ');
      TestBed.inject(TranslateService).setTranslation('en', { group: { one: 'One' } }, true);
      expect(service.text('group')).toBe('group');
    });

    it('Then French puts a no-break space before the colon', async () => {
      expect.assertions(1);

      await service.choose('fr');

      expect(service.colon()).toBe('\u00a0: ');
    });
  });
});
