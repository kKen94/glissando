import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LANGUAGE_STORAGE_KEY } from '@constants';
import { LanguageService } from '@services';

import { useBrowserLanguages } from '../helpers/browser';
import { provideTestTranslations } from '../helpers/translations';

describe('Given the language service', () => {
  let service: LanguageService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
    service = TestBed.inject(LanguageService);
  });

  afterEach(() => {
    // The blocked-storage specs replace localStorage itself: put it back before cleaning it.
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  describe('When it starts without a stored choice', () => {
    it('Then it takes the first browser language the interface speaks', async () => {
      expect.assertions(2);

      useBrowserLanguages('pt-BR', 'de-CH', 'en');

      await service.start();

      expect(service.current()).toBe('de');
      expect(document.documentElement.lang).toBe('de');
    });

    it('Then it falls back to English when the browser asks for none of them', async () => {
      expect.assertions(1);

      useBrowserLanguages('pt-BR', 'ja');

      await service.start();

      expect(service.current()).toBe('en');
    });

    it('Then it does not store the browser language, so a change in the browser shows on the next visit', async () => {
      expect.assertions(1);

      useBrowserLanguages('fr');

      await service.start();

      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    });
  });

  describe('When it starts with a stored choice', () => {
    it('Then the stored choice wins over the browser', async () => {
      expect.assertions(1);

      useBrowserLanguages('de');
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');

      await service.start();

      expect(service.current()).toBe('es');
    });

    it('Then a stored value that is not a language is ignored', async () => {
      expect.assertions(1);

      useBrowserLanguages('it');
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'klingon');

      await service.start();

      expect(service.current()).toBe('it');
    });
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
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    });
  });

  describe('When the page has no window, as when it is rendered outside a browser', () => {
    it('Then it starts in the default language', async () => {
      expect.assertions(1);

      const page = { defaultView: null, documentElement: document.createElement('html') };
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
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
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
