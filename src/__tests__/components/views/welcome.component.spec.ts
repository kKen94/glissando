import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LANGUAGES, LANGUAGE_STORAGE_KEY } from '@constants';
import { LanguageService } from '@services';
import { WelcomeComponent } from '@views';

import { HERO_FACES } from '../../../app/components/views/welcome/welcome-hero.constants';
import { TRANSLATIONS, provideTestTranslations } from '../../helpers/translations';

const byAutomation = <T extends Element>(root: HTMLElement, id: string): T => {
  const element = root.querySelector<T>(`[data-automation="${id}"]`);
  if (!element) {
    throw new Error(`No element with data-automation="${id}"`);
  }
  return element;
};

describe('Given the welcome screen', () => {
  let fixture: ComponentFixture<WelcomeComponent>;
  let page: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [WelcomeComponent], providers: [provideTestTranslations()] });
    await TestBed.inject(LanguageService).choose('en');
    fixture = TestBed.createComponent(WelcomeComponent);
    await fixture.whenStable();
    page = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('Then it shows the name and what the app does, in the current language', () => {
    expect(byAutomation(page, 'title').textContent).toBe('Glissando');
    expect(byAutomation(page, 'lead').textContent?.trim()).toBe(TRANSLATIONS.en['welcome.text']);
  });

  it('Then it draws the glissando for phones and for wide windows, each with every face and a description', () => {
    const heroes = [...page.querySelectorAll('svg.hero')];

    expect(heroes.map(hero => hero.getAttribute('data-hero'))).toEqual(['phone', 'desktop']);
    for (const hero of heroes) {
      expect(hero.getAttribute('role')).toBe('img');
      expect(hero.getAttribute('aria-label')).toBe(TRANSLATIONS.en['welcome.heroAlt']);
      expect([...hero.querySelectorAll('.face text')].map(text => text.textContent?.trim())).toEqual(
        HERO_FACES.map(face => face.emoji),
      );
    }
  });

  it('Then each drawing has its own gradient, so the two never share an id', () => {
    const ids = [...page.querySelectorAll('linearGradient')].map(gradient => gradient.id);
    const strokes = [...page.querySelectorAll('path.glissando')].map(path => path.getAttribute('stroke'));

    expect(ids).toEqual(['glissando-phone', 'glissando-desktop']);
    expect(strokes).toEqual(['url(#glissando-phone)', 'url(#glissando-desktop)']);
  });

  it('Then the menu lists every language in itself, with the current one selected', () => {
    const menu = byAutomation<HTMLSelectElement>(page, 'language-menu');
    const options = [...menu.options];

    expect(options.map(option => option.value)).toEqual([...LANGUAGES]);
    expect(options.map(option => option.lang)).toEqual([...LANGUAGES]);
    expect(menu.value).toBe('en');
  });

  describe('When another language is picked in the menu', () => {
    it('Then the screen speaks it, and the choice is remembered', async () => {
      expect.assertions(3);

      const menu = byAutomation<HTMLSelectElement>(page, 'language-menu');

      menu.value = 'it';
      menu.dispatchEvent(new Event('change'));
      await fixture.whenStable();

      expect(byAutomation(page, 'lead').textContent?.trim()).toBe(TRANSLATIONS.it['welcome.text']);
      expect(page.querySelector('.language-code')?.textContent).toBe('IT');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('it');
    });
  });

  describe('When the change event carries no language', () => {
    it('Then nothing changes', async () => {
      expect.assertions(2);

      const menu = byAutomation<HTMLSelectElement>(page, 'language-menu');
      const notAMenu = new Event('change');

      menu.value = 'pt';
      menu.dispatchEvent(new Event('change'));
      fixture.componentInstance['onLanguageChange'](notAMenu);
      await fixture.whenStable();

      expect(TestBed.inject(LanguageService).current()).toBe('en');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    });
  });
});
