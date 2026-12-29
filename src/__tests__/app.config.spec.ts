import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { LanguageService, SpotifyKeyService } from '@services';
import { SCREEN_ROUTES, ShellComponent } from '@views';

import { appConfig } from '../app/app.config';
import { routes } from '../app/app.routes';
import { useBrowserLanguages } from './_browser';
import { clearStorage } from './_dom';
import { CLIENT_ID } from './_spotify';
import { TRANSLATIONS } from './_translations';

/**
 * Starts the app in a browser language, answering its requests for the texts, and returns the addresses it asked. The
 * language it speaks is the browser's, unless the address asks for another.
 */
const startApp = async (language: 'en' | 'fr' = 'en', browserLanguage = language): Promise<string[]> => {
  useBrowserLanguages(browserLanguage);
  TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
  const http = TestBed.inject(HttpTestingController);
  const started = TestBed.inject(ApplicationInitStatus).donePromise;
  const languages: ('en' | 'fr')[] = language === 'en' ? ['en'] : [language, 'en'];
  const asked = languages.map(texts => {
    const request = http.expectOne(candidate => candidate.url.startsWith(`./i18n/${texts}.json`));
    request.flush(TRANSLATIONS[texts]);
    return request.request.url;
  });
  await started;
  return asked;
};

describe('Given the application configuration', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    clearStorage();
  });

  describe('When the app starts', () => {
    it('Then it loads the browser language, and English for missing keys, from the files next to the page', async () => {
      expect.assertions(1);

      await startApp('fr');

      expect(TestBed.inject(LanguageService).current()).toBe('fr');
    });

    it('Then on the page of a language it loads that one, whatever the browser asks for', async () => {
      expect.assertions(2);

      window.history.replaceState(null, '', '/fr');
      await startApp('fr', 'en');

      expect(TestBed.inject(LanguageService).current()).toBe('fr');
      expect(window.location.pathname).toBe('/fr');
    });

    it('Then it asks for the texts fresh at every start, so a new version never meets the texts of an old one', async () => {
      expect.assertions(1);

      const asked = await startApp('fr');

      expect(asked).toEqual([
        expect.stringMatching(/^\.\/i18n\/fr\.json\?enforceLoading=\d+$/),
        expect.stringMatching(/^\.\/i18n\/en\.json\?enforceLoading=\d+$/),
      ]);
    });

    it('Then it takes a key from a friend link before the first screen, and clears it from the address', async () => {
      expect.assertions(3);

      window.history.replaceState(null, '', `/#key=${CLIENT_ID}`);
      await startApp();

      expect(TestBed.inject(SpotifyKeyService).clientId()).toBe(CLIENT_ID);
      expect(TestBed.inject(SpotifyKeyService).shared()).toBe(true);
      expect(window.location.hash).toBe('');
    });

    it('Then it takes the answer of Spotify sign-in from the address, to the connect screen', async () => {
      expect.assertions(1);

      window.history.replaceState(null, '', '/?code=one-time&state=state');
      await startApp();

      expect(window.location.pathname).toBe('/connect');
    });
  });

  describe('When an address is opened', () => {
    it('Then the screens load inside the frame, and an unknown address goes back to the welcome screen', async () => {
      expect.assertions(3);

      await startApp();
      const router = TestBed.inject(Router);
      await router.navigateByUrl('/no/such/page');

      expect(router.url).toBe('/');
      const [root] = routes;
      expect(await root?.loadComponent?.()).toBe(ShellComponent);
      expect(await root?.loadChildren?.()).toBe(SCREEN_ROUTES);
    });
  });
});
