import type { Provider } from '@angular/core';
import {
  type TranslateLoader,
  type TranslationObject,
  provideTranslateLoader,
  provideTranslateService,
} from '@ngx-translate/core';
import { type Observable, of } from 'rxjs';

import { DEFAULT_LANGUAGE, type Language, isLanguage } from '@constants';

import de from '../../../public/i18n/de.json';
import en from '../../../public/i18n/en.json';
import es from '../../../public/i18n/es.json';
import fr from '../../../public/i18n/fr.json';
import it from '../../../public/i18n/it.json';

/** The real translation files, so a spec reads the texts a person reads. */
export const TRANSLATIONS: Readonly<Record<Language, TranslationObject>> = { de, en, es, fr, it };

/** Serves {@link TRANSLATIONS} without HTTP. */
class FileTranslationLoader implements TranslateLoader {
  getTranslation(language: string): Observable<TranslationObject> {
    return of(isLanguage(language) ? TRANSLATIONS[language] : {});
  }
}

/**
 * The translation service as the app configures it, with the files served from memory.
 *
 * @returns The providers to add to a TestBed or an injector.
 */
export const provideTestTranslations = (): Provider[] =>
  provideTranslateService({ loader: provideTranslateLoader(FileTranslationLoader), fallbackLang: DEFAULT_LANGUAGE });
