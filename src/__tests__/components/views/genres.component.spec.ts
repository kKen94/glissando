import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { JourneyService, LanguageService } from '@services';
import { GenresComponent } from '@views';

import {
  byAutomation,
  clearStorage,
  forgetMedia,
  hasAutomation,
  showScreen,
  tap,
  textOf,
  useMedia,
} from '../../helpers/dom';
import { TRANSLATIONS, textIn } from '../../helpers/translations';

describe('Given the screen of the genres', () => {
  afterEach(() => {
    forgetMedia();
    clearStorage();
  });

  it('Then nothing is picked at first, and the way on waits for a pick', async () => {
    expect.assertions(3);

    const { page } = await showScreen(GenresComponent);

    expect(byAutomation<HTMLButtonElement>(page, 'next').disabled).toBe(true);
    expect(textOf(page, 'genres-summary')).toBe(`${textIn('en', 'genres.chosen')}: ${textIn('en', 'genres.none')}`);
    expect(hasAutomation(page, 'styles')).toBe(false);
  });

  it('Then a family opens its genres, and a second tap closes them', async () => {
    expect.assertions(3);

    const { fixture, page } = await showScreen(GenresComponent);

    await tap(fixture, 'family-rock');
    expect(byAutomation(page, 'family-rock').getAttribute('aria-expanded')).toBe('true');
    expect(byAutomation(page, 'styles').querySelector('h2')?.textContent).toBe('Rock');
    await tap(fixture, 'family-rock');
    expect(hasAutomation(page, 'styles')).toBe(false);
  });

  it('Then a whole family and single genres show on the family, in the summary, and let the person go on', async () => {
    expect.assertions(6);

    const { fixture, page, navigate } = await showScreen(GenresComponent);

    await tap(fixture, 'family-jazz');
    await tap(fixture, 'style-all');
    expect(byAutomation(page, 'style-all').getAttribute('aria-pressed')).toBe('true');
    expect(byAutomation(page, 'family-jazz').querySelector('.count gls-icon')).not.toBeNull();
    await tap(fixture, 'family-rock');
    await tap(fixture, 'style-genres.style.grunge');
    expect(byAutomation(page, 'style-genres.style.grunge').getAttribute('aria-pressed')).toBe('true');
    expect(byAutomation(page, 'family-rock').querySelector('.count')?.textContent?.trim()).toBe('1');
    expect(textOf(page, 'genres-summary')).toBe(`${textIn('en', 'genres.chosen')}: Rock (Grunge) · Jazz`);

    await tap(fixture, 'next');
    expect(navigate).toHaveBeenCalledWith(['details']);
  });

  it('Then a wide window shows where the genres will appear, in the words of its pointer', async () => {
    expect.assertions(2);

    useMedia({ wide: true, fine: true });
    const { page } = await showScreen(GenresComponent);

    expect(page.querySelector('.panel.empty')?.textContent?.trim()).toBe(TRANSLATIONS.en['genres.pickMouse']);
    expect(page.querySelector('.sub')?.textContent).toBe(TRANSLATIONS.en['genres.textMouse']);
  });

  it('Then the summary is written again in a new language', async () => {
    expect.assertions(1);

    const { fixture, page } = await showScreen(GenresComponent, {
      setUp: () => TestBed.inject(JourneyService).toggleFamily('classical'),
    });
    await TestBed.inject(LanguageService).choose('it');
    await fixture.whenStable();

    expect(textOf(page, 'genres-summary')).toBe(`${textIn('it', 'genres.chosen')}: Classica`);
  });
});
