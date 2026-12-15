import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { JourneyService, LanguageService } from '@services';
import { GenresComponent } from '@views';

import { byAutomation, clearStorage, forgetMedia, hasAutomation, showScreen, tap, textOf, useMedia } from '../../_dom';
import { FakeListening, provideListening } from '../../_listening';
import { storeConnection } from '../../_spotify';
import { TRANSLATIONS, textIn } from '../../_translations';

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

  describe('When Spotify is connected', () => {
    // The listening is read only with a connection: without one the page drops the genres it suggested.
    beforeEach(() => {
      storeConnection();
    });

    it('Then the families of the listening are picked when nothing is, and the screen says so', async () => {
      expect.assertions(3);

      const listening = new FakeListening().ready({ families: ['rock', 'jazz'] });
      const { page } = await showScreen(GenresComponent, { providers: [provideListening(listening)] });

      expect(TestBed.inject(JourneyService).genres()).toEqual({ rock: 'all', jazz: 'all' });
      expect(textOf(page, 'listening-picked')).toBe(TRANSLATIONS.en['listening.picked']);
      expect(byAutomation<HTMLButtonElement>(page, 'next').disabled).toBe(false);
    });

    it('Then genres picked before stay, and the families of the listening wait for "Use these"', async () => {
      expect.assertions(4);

      const listening = new FakeListening().ready({ families: ['rock', 'jazz'] });
      const { fixture, page } = await showScreen(GenresComponent, {
        providers: [provideListening(listening)],
        setUp: () => TestBed.inject(JourneyService).toggleFamily('classical'),
      });

      expect(TestBed.inject(JourneyService).genres()).toEqual({ classical: 'all' });
      expect(textOf(page, 'listening-suggested')).toContain(
        textIn('en', 'listening.suggested').replace('{{families}}', 'Rock · Jazz'),
      );
      await tap(fixture, 'listening-use');
      expect(TestBed.inject(JourneyService).genres()).toEqual({ rock: 'all', jazz: 'all' });
      expect(hasAutomation(page, 'listening-picked')).toBe(true);
    });

    it('Then a listening read while the screen is open is used when it ends, and dropping it keeps it dropped', async () => {
      expect.assertions(3);

      const listening = new FakeListening().loading();
      const { fixture, page } = await showScreen(GenresComponent, { providers: [provideListening(listening)] });
      expect(textOf(page, 'listening-reading')).toBe(TRANSLATIONS.en['listening.reading']);

      listening.ready({ families: ['rock'] });
      await fixture.whenStable();
      expect(TestBed.inject(JourneyService).genres()).toEqual({ rock: 'all' });

      TestBed.inject(JourneyService).toggleFamily('rock');
      listening.ready({ families: ['rock'] });
      await fixture.whenStable();
      expect(TestBed.inject(JourneyService).genres()).toEqual({});
    });

    it('Then genres the person emptied stay empty, on the screen opened again or after a late reading', async () => {
      expect.assertions(3);

      const listening = new FakeListening().ready({ families: ['rock'] });
      await showScreen(GenresComponent, { providers: [provideListening(listening)] });
      expect(TestBed.inject(JourneyService).genres()).toEqual({ rock: 'all' });
      TestBed.inject(JourneyService).toggleFamily('rock');
      const again = TestBed.createComponent(GenresComponent);
      await again.whenStable();
      expect(TestBed.inject(JourneyService).genres()).toEqual({});

      TestBed.resetTestingModule();
      clearStorage();
      storeConnection();
      const late = new FakeListening().loading();
      const { fixture } = await showScreen(GenresComponent, { providers: [provideListening(late)] });
      TestBed.inject(JourneyService).toggleFamily('rock');
      TestBed.inject(JourneyService).toggleFamily('rock');
      late.ready({ families: ['rock'] });
      await fixture.whenStable();
      expect(TestBed.inject(JourneyService).genres()).toEqual({});
    });

    it('Then a reading that ends after the person picked, or that fails, picks nothing', async () => {
      expect.assertions(2);

      const picking = new FakeListening().loading();
      const first = await showScreen(GenresComponent, { providers: [provideListening(picking)] });
      TestBed.inject(JourneyService).toggleFamily('jazz');
      picking.ready({ families: ['rock'] });
      await first.fixture.whenStable();
      expect(TestBed.inject(JourneyService).genres()).toEqual({ jazz: 'all' });

      TestBed.resetTestingModule();
      clearStorage();
      storeConnection();
      const failing = new FakeListening().loading();
      const second = await showScreen(GenresComponent, { providers: [provideListening(failing)] });
      failing.fail();
      await second.fixture.whenStable();
      expect(TestBed.inject(JourneyService).genres()).toEqual({});
    });

    it('Then a listening the page knows nothing of leaves the choice to the person', async () => {
      expect.assertions(2);

      const listening = new FakeListening().ready();
      const { page } = await showScreen(GenresComponent, { providers: [provideListening(listening)] });

      expect(textOf(page, 'listening-unknown')).toBe(TRANSLATIONS.en['listening.unknown']);
      expect(TestBed.inject(JourneyService).genres()).toEqual({});
    });

    it('Then the families of the listening are named again in a new language', async () => {
      expect.assertions(1);

      const listening = new FakeListening().ready({ families: ['songwriters'] });
      const { fixture, page } = await showScreen(GenresComponent, {
        providers: [provideListening(listening)],
        setUp: () => TestBed.inject(JourneyService).toggleFamily('classical'),
      });
      await TestBed.inject(LanguageService).choose('it');
      await fixture.whenStable();

      expect(textOf(page, 'listening-suggested')).toContain(textIn('it', 'genres.family.songwriters'));
    });
  });
});
