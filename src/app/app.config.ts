import { provideHttpClient } from '@angular/common/http';
import {
  type ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { DEFAULT_LANGUAGE } from '@constants';
import { LanguageService, SpotifyAuthService, SpotifyKeyService } from '@services';

import { routes } from './app.routes';

/**
 * The application's providers. There is no zone.js: Angular 22 detects changes without it, from signals and events.
 * The translations are files next to the page (`public/i18n`), fetched relative to `<base href>`, so the same build
 * works at `/` in development and at `/glissando/` on GitHub Pages. They are asked for fresh at every start
 * (`enforceLoading` adds the time to their address): GitHub Pages lets the browser keep any file for 10 minutes, and
 * right after a deploy a reload got the new code with the texts from before, which showed the keys of the new ones.
 *
 * Before the first screen, the page takes from its address a friend's key (`#key=…`) and Spotify's answer to a
 * sign-in (`?code=…&state=…`), and removes them from the address, so neither stays in the history.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
    provideTranslateService({
      loader: provideTranslateHttpLoader({ prefix: './i18n/', suffix: '.json', enforceLoading: true }),
      fallbackLang: DEFAULT_LANGUAGE,
    }),
    provideAppInitializer(() => {
      inject(SpotifyKeyService).takeSharedKey();
      inject(SpotifyAuthService).takeCallback();
      return inject(LanguageService).start();
    }),
  ],
};
