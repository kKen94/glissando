import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, type Language, isLanguage } from '@constants';

/**
 * The interface language: which one to start with, and the switch to another one.
 *
 * The first language is the one the person picked before, else the first of the browser's languages that the
 * interface speaks, else English. Only a language picked by hand is remembered: a browser language is read again on
 * every visit, so a person who changes it in the browser sees the change.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly translate = inject(TranslateService);
  private readonly document = inject(DOCUMENT);
  private readonly currentLanguage = signal<Language>(DEFAULT_LANGUAGE);

  /** The language the interface shows now. */
  readonly current = this.currentLanguage.asReadonly();

  /**
   * Loads the first language before the first screen, so that the screen never shows a translation key.
   *
   * @returns When the translations of that language are loaded.
   */
  async start(): Promise<void> {
    await this.show(this.storedLanguage() ?? this.browserLanguage() ?? DEFAULT_LANGUAGE);
  }

  /**
   * Switches to a language the person picked, and remembers it for the next visits.
   *
   * @param language The language picked.
   * @returns When the translations of that language are loaded.
   */
  async choose(language: Language): Promise<void> {
    await this.show(language);
    this.store(language);
  }

  private async show(language: Language): Promise<void> {
    await firstValueFrom(this.translate.use(language));
    this.currentLanguage.set(language);
    // Screen readers and the browser's hyphenation read the page language from here.
    this.document.documentElement.lang = language;
  }

  private browserLanguage(): Language | undefined {
    const tags = this.document.defaultView?.navigator.languages ?? [];
    return tags.map(tag => tag.split('-')[0]?.toLowerCase()).find(isLanguage);
  }

  private storedLanguage(): Language | undefined {
    const stored = this.storage()?.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(stored) ? stored : undefined;
  }

  private store(language: Language): void {
    try {
      this.storage()?.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // A full or blocked storage only costs the memory of the choice: the language still changes.
    }
  }

  private storage(): Storage | undefined {
    try {
      return this.document.defaultView?.localStorage;
    } catch {
      // Some browsers throw on the mere access when storage is disabled.
      return undefined;
    }
  }
}
