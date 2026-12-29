import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HERO_FACES, STORAGE_KEYS } from '@constants';
import { BrowserService, SpotifyAuthService, ToastService } from '@services';
import { WelcomeComponent } from '@views';

import { byAutomation, clearStorage, hasAutomation, showScreen, tap, textOf } from '../../_dom';
import { CLIENT_ID, FakeBrowser } from '../../_spotify';
import { TRANSLATIONS, textIn } from '../../_translations';

const storeFriendKey = (): void => {
  localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: true }));
};

describe('Given the welcome screen', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then it shows the name, what the app does and how it works, in the current language', async () => {
    expect.assertions(3);

    const { page } = await showScreen(WelcomeComponent);

    expect(textOf(page, 'title')).toBe('Glissando');
    expect(textOf(page, 'lead')).toBe(TRANSLATIONS.en['welcome.text']);
    expect(hasAutomation(page, 'about')).toBe(true);
  });

  it('Then it draws the glissando for phones and for wide windows, each with every face and a description', async () => {
    expect.assertions(7);

    const { page } = await showScreen(WelcomeComponent);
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

  it('Then each drawing has its own gradient, so the two never share an id', async () => {
    expect.assertions(2);

    const { page } = await showScreen(WelcomeComponent);
    const ids = [...page.querySelectorAll('linearGradient')].map(gradient => gradient.id);
    const strokes = [...page.querySelectorAll('path.glissando')].map(path => path.getAttribute('stroke'));

    expect(ids).toEqual(['glissando-phone', 'glissando-desktop']);
    expect(strokes).toEqual(['url(#glissando-phone)', 'url(#glissando-desktop)']);
  });

  it('Then the way in leads to the choice between Spotify and the list', async () => {
    expect.assertions(3);

    const { fixture, page, navigate } = await showScreen(WelcomeComponent);
    await tap(fixture, 'start');

    expect(navigate).toHaveBeenCalledWith(['start']);
    expect(hasAutomation(page, 'connect')).toBe(false);
    expect(hasAutomation(page, 'consent')).toBe(false);
  });

  describe('When the person arrives from a friend link', () => {
    it('Then the screen says so, and connecting leaves for Spotify', async () => {
      expect.assertions(4);

      const browser = new FakeBrowser();
      const { fixture, page } = await showScreen(WelcomeComponent, {
        providers: [{ provide: BrowserService, useValue: browser }],
        setUp: storeFriendKey,
      });

      expect(textOf(page, 'lead')).toBe(TRANSLATIONS.en['welcome.friend']);
      // The sentence with the link is a button: the spaces around it count once, as the page shows them.
      expect(textOf(page, 'consent').replace(/\s+/gu, ' ')).toBe(
        `${textIn('en', 'spotify.consent')} ${textIn('en', 'spotify.agree')} ${textIn('en', 'spotify.agreeLink')}.`,
      );
      await tap(fixture, 'connect');
      await vi.waitFor(() => {
        if (browser.leave.mock.calls.length === 0) {
          throw new Error('Not left yet');
        }
      });
      expect(browser.leave).toHaveBeenCalledOnce();
      expect(byAutomation<HTMLButtonElement>(page, 'connect').disabled).toBe(true);
    });

    it('Then a sign-in that cannot start says so, and the button works again', async () => {
      expect.assertions(2);

      const { fixture, page } = await showScreen(WelcomeComponent, {
        setUp: () => {
          storeFriendKey();
          vi.spyOn(TestBed.inject(SpotifyAuthService), 'signIn').mockRejectedValue(new Error('No Web Crypto'));
        },
      });
      await tap(fixture, 'connect');
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).current()?.text).toBe('connect.unavailable');
      expect(byAutomation<HTMLButtonElement>(page, 'connect').disabled).toBe(false);
    });
  });
});
