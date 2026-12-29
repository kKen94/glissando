import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@constants';
import type { Language } from '@models';
import { JourneyService, LanguageService, PlaylistService, SpotifyKeyService } from '@services';
import { SCREEN_ROUTES } from '@views';

import { clearStorage, provideScreenTesting } from '../../_dom';
import { CLIENT_ID, FakeBrowser, ROOT, provideFakeSpotify } from '../../_spotify';

/** Where the router lands when it is asked for an address, after the guards. */
const landing = async (url: string, setUp: () => unknown = () => undefined): Promise<string> => {
  TestBed.configureTestingModule({ providers: [...provideScreenTesting(), provideRouter(SCREEN_ROUTES)] });
  await setUp();
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  return router.url;
};

/** A person who has made a playlist before. */
const returning = (): void => localStorage.setItem(STORAGE_KEYS.taste, JSON.stringify({ returning: true }));

/** A person who sees the page in a language. */
const reading = (language: Language) => async (): Promise<void> => TestBed.inject(LanguageService).choose(language);

describe('Given what each screen needs', () => {
  afterEach(() => {
    clearStorage();
  });

  it.each<[string, string, (() => unknown) | undefined, string]>([
    ['the welcome screen', '/', undefined, '/'],
    ['the welcome screen, on a later visit', '/', returning, '/feel'],
    ['the welcome screen in Italian', '/it', reading('it'), '/it'],
    ['the welcome screen in German', '/de', reading('de'), '/de'],
    ['the welcome screen in Spanish', '/es', reading('es'), '/es'],
    ['the welcome screen in Italian, once German is picked', '/it', reading('de'), '/de'],
    ['the welcome screen in Italian, once English is picked', '/it', reading('en'), '/'],
    ['the welcome screen of no language, in German', '/', reading('de'), '/'],
    ['the welcome screen in French, on a later visit', '/fr', returning, '/feel'],
    ['a language the page does not speak', '/pt', undefined, '/'],
    ['the second mood without the first', '/goal', undefined, '/feel'],
    ['the second mood after the first', '/goal', () => TestBed.inject(JourneyService).stepFace('feel', 0), '/goal'],
    ['the playlist before it is made', '/playlist', undefined, '/feel'],
    ['the playlist once made', '/playlist', () => TestBed.inject(PlaylistService).build(), '/playlist'],
    ['the last screen before saving', '/done', () => TestBed.inject(PlaylistService).build(), '/playlist'],
    [
      'the last screen once saved',
      '/done',
      () => vi.spyOn(TestBed.inject(PlaylistService), 'saved').mockReturnValue({ name: 'n', url: 'u', count: 1 }),
      '/done',
    ],
    ['an unknown address', '/nowhere', undefined, '/'],
  ])('Then %s lands on %#', async (_, url, setUp, expected) => {
    expect.assertions(1);

    expect(await landing(url, setUp)).toBe(expected);
  });

  describe('When a friend link is opened where the welcome screen already is', () => {
    it.each([
      ['a good key is kept', CLIENT_ID, CLIENT_ID],
      ['a broken one is not', 'nonsense', undefined],
    ])('Then %s, and the router stays on the address without it', async (_, linked, kept) => {
      expect.assertions(3);

      const browser = new FakeBrowser();
      TestBed.configureTestingModule({
        providers: [...provideScreenTesting(), provideFakeSpotify(browser), provideRouter(SCREEN_ROUTES)],
      });
      const router = TestBed.inject(Router);
      await router.navigateByUrl('/');

      // The browser changes only the part after `#`, then tells the router.
      browser.replaceAddress(`${ROOT}#key=${linked}`);
      await router.navigateByUrl(`/#key=${linked}`);

      expect(TestBed.inject(SpotifyKeyService).clientId()).toBe(kept);
      expect(router.url).toBe('/');
      expect(browser.address().href).toBe(ROOT);
    });

    it('Then on the page of a language the key is kept too', async () => {
      expect.assertions(2);

      const browser = new FakeBrowser(`${ROOT}it#key=${CLIENT_ID}`);
      TestBed.configureTestingModule({
        providers: [...provideScreenTesting(), provideFakeSpotify(browser), provideRouter(SCREEN_ROUTES)],
      });
      const router = TestBed.inject(Router);
      await router.navigateByUrl(`/it#key=${CLIENT_ID}`);

      expect(TestBed.inject(SpotifyKeyService).clientId()).toBe(CLIENT_ID);
      expect(browser.address().hash).toBe('');
    });
  });
});
