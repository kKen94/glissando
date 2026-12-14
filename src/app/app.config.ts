import { provideHttpClient } from '@angular/common/http';
import {
  type ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { DEFAULT_LANGUAGE } from '@constants';
import { LanguageService } from '@services';

import { routes } from './app.routes';

/**
 * The application's providers. There is no zone.js: Angular 22 detects changes without it, from signals and events.
 * The translations are files next to the page (`public/i18n`), fetched relative to `<base href>`, so the same build
 * works at `/` in development and at `/glissando/` on GitHub Pages.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(),
    provideTranslateService({
      loader: provideTranslateHttpLoader({ prefix: './i18n/', suffix: '.json' }),
      fallbackLang: DEFAULT_LANGUAGE,
    }),
    provideAppInitializer(() => inject(LanguageService).start()),
  ],
};
