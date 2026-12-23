import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MOODS } from '@constants';
import { JourneyService, LanguageService, PlaylistService } from '@services';
import { MoodComponent } from '@views';

import { FakeAtlas, provideFakeAtlas } from '../../_atlas';
import { byAutomation, clearStorage, forgetMedia, showScreen, tap, textOf, useMedia } from '../../_dom';
import { TRANSLATIONS } from '../../_translations';

const SADNESS = MOODS.findIndex(mood => mood.id === 'sadness');

describe('Given the screens of the two moods', () => {
  afterEach(() => {
    forgetMedia();
    clearStorage();
  });

  describe('When the person says how they feel', () => {
    it('Then each tap on a face says how much, in words, and the way on opens', async () => {
      expect.assertions(4);

      const { fixture, page, navigate } = await showScreen(MoodComponent, { inputs: { step: 'feel' } });

      expect(byAutomation<HTMLButtonElement>(page, 'next').disabled).toBe(true);
      await tap(fixture, 'face-sadness');
      await tap(fixture, 'face-sadness');
      await tap(fixture, 'face-peace');
      expect(textOf(page, 'mood-summary')).toBe('😢 sadness: a lot · 😌 peace: a little');
      expect(byAutomation(page, 'face-sadness').getAttribute('aria-label')).toBe('sadness: a lot');
      await tap(fixture, 'next');
      expect(navigate).toHaveBeenCalledWith(['goal']);
    });

    it('Then the atlas starts to download while the person picks, and a download that fails says nothing yet', async () => {
      expect.assertions(1);

      const atlas = new FakeAtlas();
      atlas.ready.mockRejectedValue(new Error('offline'));
      await showScreen(MoodComponent, { inputs: { step: 'feel' }, providers: [...provideFakeAtlas(atlas)] });

      expect(atlas.ready).toHaveBeenCalledTimes(1);
    });

    it('Then a person as down as they can say reads where somebody listens, in their language', async () => {
      expect.assertions(5);

      const { fixture, page } = await showScreen(MoodComponent, { inputs: { step: 'feel' } });
      await tap(fixture, 'face-down');
      await tap(fixture, 'face-down');

      expect(textOf(page, 'help')).toBe('');
      await tap(fixture, 'face-down');
      const link = byAutomation<HTMLAnchorElement>(page, 'helplines');
      expect(textOf(page, 'help')).toContain(TRANSLATIONS.en['mood.help.text']);
      expect(link.href).toBe('https://findahelpline.com/');
      // The site they open is not told where they come from.
      expect(link.rel).toBe('noopener noreferrer');

      await TestBed.inject(LanguageService).choose('it');
      await fixture.whenStable();
      expect(link.href).toBe('https://findahelpline.com/it-IT');
    });

    it('Then a mouse reads "click"', async () => {
      expect.assertions(1);

      useMedia({ fine: true });
      const { page } = await showScreen(MoodComponent, { inputs: { step: 'feel' } });

      expect(page.querySelector('.sub')?.textContent).toBe(TRANSLATIONS.en['mood.feel.textMouse']);
    });

    it('Then levels that name no face or no level count as none', async () => {
      expect.assertions(1);

      const { fixture } = await showScreen(MoodComponent, { inputs: { step: 'feel' } });

      expect(fixture.componentInstance['summaryOf']([0, 4])).toBe(TRANSLATIONS.en['mood.pick']);
    });
  });

  describe('When the person says where they want to arrive', () => {
    it('Then the start is shown, and the playlist is made from the two moods', async () => {
      expect.assertions(4);

      const { fixture, page, navigate } = await showScreen(MoodComponent, {
        inputs: { step: 'goal' },
        setUp: () => TestBed.inject(JourneyService).stepFace('feel', SADNESS),
      });

      expect(textOf(page, 'from')).toBe('From: 😢 sadness: a little');
      await tap(fixture, 'face-peace');
      await tap(fixture, 'next');
      expect(navigate).toHaveBeenCalledWith(['playlist']);
      // The playlist screen shows the songs being gathered; here they come from memory at once.
      await vi.waitFor(() => {
        if (TestBed.inject(PlaylistService).status() !== 'ready') {
          throw new Error('Not made yet');
        }
      });
      expect(TestBed.inject(PlaylistService).songs()).toHaveLength(20);
      expect(localStorage.getItem('glissando.taste')).toContain('"returning":true');
    });

    it('Then French puts its space before the colon', async () => {
      expect.assertions(1);

      const { fixture, page } = await showScreen(MoodComponent, {
        inputs: { step: 'goal' },
        setUp: () => TestBed.inject(JourneyService).stepFace('feel', SADNESS),
      });
      await TestBed.inject(LanguageService).choose('fr');
      await fixture.whenStable();

      expect(textOf(page, 'from')).toBe('De : 😢 tristesse : un peu');
    });
  });
});
