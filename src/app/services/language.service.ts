import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { DEFAULT_LANGUAGE, STORAGE_KEYS } from '@constants';
import { isLanguage, languageOfPage, languagePath } from '@helpers';
import type { Language, StorageArea } from '@models';

import { BrowserService } from './browser.service';
import { StorageService } from './storage.service';

/**
 * The interface language: which one to start with, and the switch to another one.
 *
 * The first language is that of the page a person came in by, such as `/it`, for the whole visit: Spotify's sign-in
 * and a reload bring them back to a page with no language of its own. Else it is the one they picked before, else the
 * first of the browser's languages that the interface speaks, else English. Only a language picked by hand is
 * remembered: a browser language is read again on every visit, so a person who changes it in the browser sees the
 * change.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly translate = inject(TranslateService);
  private readonly document = inject(DOCUMENT);
  private readonly browser = inject(BrowserService);
  private readonly storage = inject(StorageService);
  private readonly currentLanguage = signal<Language>(DEFAULT_LANGUAGE);

  /** The language the interface shows now. */
  readonly current = this.currentLanguage.asReadonly();

  /** The colon between a label and its value: French writes a no-break space before it. */
  readonly colon = computed(() => (this.currentLanguage() === 'fr' ? '\u00a0: ' : ': '));

  /**
   * A text in the current language, for the few texts put together in code rather than in a template.
   *
   * @param key The translation key.
   * @param params The values of its placeholders.
   * @returns The text, or the key when there is none.
   */
  text(key: string, params?: Readonly<Record<string, string | number>>): string {
    const text: unknown = this.translate.instant(key, params);
    return typeof text === 'string' ? text : key;
  }

  /**
   * Loads the first language before the first screen, so that the screen never shows a translation key.
   *
   * @returns When the translations of that language are loaded.
   */
  async start(): Promise<void> {
    const asked = this.pageLanguage();
    if (asked) {
      this.storage.write('session', STORAGE_KEYS.visitLanguage, asked);
    }
    await this.show(
      asked ??
        this.stored('session', STORAGE_KEYS.visitLanguage) ??
        this.stored('local', STORAGE_KEYS.language) ??
        this.browserLanguage() ??
        DEFAULT_LANGUAGE,
    );
  }

  /**
   * Switches to a language the person picked, and remembers it for the next visits. On the page of another language, the
   * address becomes that of the new one, so that a reload or a link to it speaks the language on screen.
   *
   * @param language The language picked.
   * @returns When the translations of that language are loaded.
   */
  async choose(language: Language): Promise<void> {
    await this.show(language);
    this.storage.write('local', STORAGE_KEYS.language, language);
    this.storage.remove('session', STORAGE_KEYS.visitLanguage);
    if (this.pageLanguage()) {
      this.browser.replaceAddress(new URL(languagePath(language), this.browser.root()).href);
    }
  }

  private async show(language: Language): Promise<void> {
    await firstValueFrom(this.translate.use(language));
    this.currentLanguage.set(language);
    // Screen readers and the browser's hyphenation read the page language from here.
    this.document.documentElement.lang = language;
    this.document.title = this.text('page.title');
  }

  private pageLanguage(): Language | undefined {
    return languageOfPage(this.browser.address().href.slice(this.browser.root().length));
  }

  private browserLanguage(): Language | undefined {
    const tags = this.document.defaultView?.navigator.languages ?? [];
    return tags.map(tag => tag.split('-')[0]?.toLowerCase()).find(isLanguage);
  }

  private stored(area: StorageArea, key: string): Language | undefined {
    const value = this.storage.read(area, key);
    return isLanguage(value) ? value : undefined;
  }
}
