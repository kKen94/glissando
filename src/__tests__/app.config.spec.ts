import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { LanguageService } from '@services';
import { WelcomeComponent } from '@views';

import { appConfig } from '../app/app.config';
import { routes } from '../app/app.routes';
import { useBrowserLanguages } from './helpers/browser';
import { TRANSLATIONS } from './helpers/translations';

describe('Given the application configuration', () => {
  afterEach(() => {
    localStorage.clear();
  });

  describe('When the app starts', () => {
    it('Then it loads the browser language, and English for missing keys, from the files next to the page', async () => {
      expect.assertions(1);

      useBrowserLanguages('fr-FR');
      TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
      const http = TestBed.inject(HttpTestingController);
      const started = TestBed.inject(ApplicationInitStatus).donePromise;

      http.expectOne('./i18n/fr.json').flush(TRANSLATIONS.fr);
      http.expectOne('./i18n/en.json').flush(TRANSLATIONS.en);
      await started;

      expect(TestBed.inject(LanguageService).current()).toBe('fr');
      http.verify();
    });
  });

  describe('When an address is opened', () => {
    it('Then the root opens the welcome screen, and an unknown address goes back to it', async () => {
      expect.assertions(2);

      useBrowserLanguages('en');
      TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
      TestBed.inject(HttpTestingController).expectOne('./i18n/en.json').flush(TRANSLATIONS.en);
      await TestBed.inject(ApplicationInitStatus).donePromise;
      const router = TestBed.inject(Router);

      await router.navigateByUrl('/no/such/page');

      expect(router.url).toBe('/');
      const root = routes.find(route => route.path === '');
      expect(await root?.loadComponent?.()).toBe(WelcomeComponent);
    });
  });
});
