import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { LanguageService, SpotifyKeyService } from '@services';
import { SCREEN_ROUTES, ShellComponent } from '@views';

import { appConfig } from '../app/app.config';
import { routes } from '../app/app.routes';
import { useBrowserLanguages } from './helpers/browser';
import { clearStorage } from './helpers/dom';
import { CLIENT_ID } from './helpers/spotify';
import { TRANSLATIONS } from './helpers/translations';

const startApp = async (language: 'en' | 'fr' = 'en'): Promise<void> => {
  useBrowserLanguages(language);
  TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
  const http = TestBed.inject(HttpTestingController);
  const started = TestBed.inject(ApplicationInitStatus).donePromise;
  if (language !== 'en') {
    http.expectOne(`./i18n/${language}.json`).flush(TRANSLATIONS[language]);
  }
  http.expectOne('./i18n/en.json').flush(TRANSLATIONS.en);
  await started;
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
