import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@constants';
import {
  BrowserService,
  ClipboardService,
  PlaylistService,
  SpotifyAuthService,
  SpotifyKeyService,
  ToastService,
} from '@services';
import { KeyComponent } from '@views';

import {
  type Screen,
  byAutomation,
  clearStorage,
  forgetMedia,
  hasAutomation,
  showScreen,
  tap,
  textOf,
  useMedia,
} from '../../_dom';
import { CLIENT_ID, FakeBrowser, ROOT, storeConnection } from '../../_spotify';
import { TRANSLATIONS, textIn } from '../../_translations';

const keyScreen = async (
  setUp: () => void | Promise<void> = () => undefined,
  browser = new FakeBrowser(),
): Promise<Screen<KeyComponent>> =>
  showScreen(KeyComponent, { providers: [{ provide: BrowserService, useValue: browser }], setUp });

const type = async (screen: Screen<KeyComponent>, text: string): Promise<void> => {
  const input = byAutomation<HTMLInputElement>(screen.page, 'client-id');
  input.value = text;
  input.dispatchEvent(new Event('input'));
  await screen.fixture.whenStable();
};

const useClipboard = (clipboard: Partial<ClipboardService>): void => {
  Object.assign(TestBed.inject(ClipboardService), clipboard);
};

describe('Given the guide to the Spotify key', () => {
  afterEach(() => {
    vi.useRealTimers();
    forgetMedia();
    clearStorage();
  });

  it('Then it shows the values of Spotify form, the address broken only after its slashes', async () => {
    expect.assertions(4);

    const { page } = await keyScreen();
    const pieces = [...byAutomation(page, 'redirect-uri').querySelectorAll('span')].map(piece => piece.textContent);

    expect(textOf(page, 'app-name')).toBe('Glissando');
    expect(textOf(page, 'app-description')).toBe(TRANSLATIONS.en['key.form.description']);
    expect(pieces).toEqual(['https://', 'example.org/', 'glissando/']);
    expect(pieces.join('')).toBe(ROOT);
  });

  it('Then an empty value stays one piece', async () => {
    expect.assertions(1);

    const { fixture } = await keyScreen();

    expect(fixture.componentInstance['pieces']('')).toEqual(['']);
  });

  it('Then opening the dashboard ticks the first step', async () => {
    expect.assertions(2);

    const { fixture, page } = await keyScreen();
    const link = byAutomation<HTMLAnchorElement>(page, 'open-dashboard');
    link.addEventListener('click', event => event.preventDefault());

    expect(link.href).toBe('https://developer.spotify.com/dashboard');
    await tap(fixture, 'open-dashboard');
    expect(page.querySelector('.step')?.classList.contains('ok')).toBe(true);
  });

  describe('When a value is copied', () => {
    // Angular waits on timers to render: with fake timers the test renders by hand, after letting the time pass.
    const clickAndRender = async (screen: Screen<KeyComponent>, id: string, ms = 0): Promise<void> => {
      byAutomation(screen.page, id).click();
      await vi.advanceTimersByTimeAsync(ms);
      screen.fixture.detectChanges();
    };

    it('Then its button says so for a moment', async () => {
      expect.assertions(3);

      const screen = await keyScreen(() => useClipboard({ copy: () => Promise.resolve(true) }));
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

      await clickAndRender(screen, 'copy-redirect-uri');
      expect(textOf(screen.page, 'copy-redirect-uri')).toBe(TRANSLATIONS.en['common.copied']);
      expect(textOf(screen.page, 'copy-app-name')).toBe(TRANSLATIONS.en['common.copy']);
      await vi.advanceTimersByTimeAsync(1_600);
      screen.fixture.detectChanges();
      expect(textOf(screen.page, 'copy-redirect-uri')).toBe(TRANSLATIONS.en['common.copy']);
    });

    it('Then a later copy keeps its own "copied" when the first one times out', async () => {
      expect.assertions(1);

      const screen = await keyScreen(() => useClipboard({ copy: () => Promise.resolve(true) }));
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

      await clickAndRender(screen, 'copy-app-name', 1_000);
      await clickAndRender(screen, 'copy-redirect-uri', 600);

      expect(textOf(screen.page, 'copy-redirect-uri')).toBe(TRANSLATIONS.en['common.copied']);
    });

    it.each([
      [false, 'common.copyFailTouch'],
      [true, 'common.copyFailMouse'],
    ])('Then a browser that refuses the copy says to copy by hand (mouse: %s)', async (fine, text) => {
      expect.assertions(1);

      useMedia({ fine });
      const { fixture } = await keyScreen(() => useClipboard({ copy: () => Promise.resolve(false) }));
      await tap(fixture, 'copy-app-name');

      expect(TestBed.inject(ToastService).current()?.text).toBe(text);
    });
  });

  it('Then a mouse reads "click" and a finger reads "tap"', async () => {
    expect.assertions(1);

    useMedia({ fine: true });
    const { page } = await keyScreen();

    expect(page.querySelector('.step:nth-child(2) p')?.textContent?.trim()).toBe(TRANSLATIONS.en['key.form.textMouse']);
  });

  describe('When the Client ID is typed or pasted', () => {
    it('Then a part of it waits, a whole wrong one is pointed out, and a right one is saved', async () => {
      expect.assertions(5);

      const screen = await keyScreen();
      const connect = (): HTMLButtonElement => byAutomation<HTMLButtonElement>(screen.page, 'connect');

      expect(connect().disabled).toBe(true);
      await type(screen, '0123');
      expect(hasAutomation(screen.page, 'key-invalid')).toBe(false);
      await type(screen, 'z'.repeat(32));
      expect(hasAutomation(screen.page, 'key-invalid')).toBe(true);
      await type(screen, CLIENT_ID);
      expect(textOf(screen.page, 'key-saved')).toContain('••••cdef');
      expect(connect().disabled).toBe(false);
    });

    it('Then a pasted key is saved, a wrong one is pointed out at once, and a refused paste says so', async () => {
      expect.assertions(3);

      const paste = vi.fn<ClipboardService['paste']>().mockResolvedValueOnce(undefined).mockResolvedValueOnce('nope');
      const screen = await keyScreen(() => useClipboard({ paste }));

      await tap(screen.fixture, 'paste');
      expect(screen.page.textContent).toContain(TRANSLATIONS.en['key.paste.failed']);
      await tap(screen.fixture, 'paste');
      expect(hasAutomation(screen.page, 'key-invalid')).toBe(true);
      paste.mockResolvedValueOnce(` ${CLIENT_ID} `);
      await tap(screen.fixture, 'paste');
      expect(TestBed.inject(SpotifyKeyService).clientId()).toBe(CLIENT_ID);
    });

    it('Then the link the settings give in another browser is as good as the Client ID it carries', async () => {
      expect.assertions(3);

      const screen = await keyScreen();
      await type(screen, `${ROOT}#key=${CLIENT_ID}`);

      expect(textOf(screen.page, 'key-saved')).toContain('••••cdef');
      expect(TestBed.inject(SpotifyKeyService).clientId()).toBe(CLIENT_ID);
      // The person pasted their own key: they can still share it.
      expect(TestBed.inject(SpotifyKeyService).shared()).toBe(false);
    });

    it('Then a link with no key, or with a broken one, is pointed out', async () => {
      expect.assertions(2);

      const screen = await keyScreen(() => useClipboard({ paste: () => Promise.resolve(`${ROOT}#key=0123`) }));
      await tap(screen.fixture, 'paste');
      expect(hasAutomation(screen.page, 'key-invalid')).toBe(true);
      await type(screen, ROOT);
      expect(hasAutomation(screen.page, 'key-invalid')).toBe(false);
    });

    it('Then an input event from elsewhere is ignored', async () => {
      expect.assertions(1);

      const { fixture } = await keyScreen();
      fixture.componentInstance['typed'](new Event('input'));

      expect(TestBed.inject(SpotifyKeyService).clientId()).toBeUndefined();
    });
  });

  it('Then before connecting the person reads what connecting lets the page read, and after it no more', async () => {
    expect.assertions(3);

    const { fixture, page } = await keyScreen();
    // The sentence with the link is a button: the spaces around it count once, as the page shows them.
    expect(textOf(page, 'consent').replace(/\s+/gu, ' ')).toBe(
      `${textIn('en', 'spotify.consent')} ${textIn('en', 'spotify.agree')} ${textIn('en', 'spotify.agreeLink')}.`,
    );
    await tap(fixture, 'legal-open');
    expect(byAutomation<HTMLDialogElement>(page, 'legal-sheet').hasAttribute('open')).toBe(true);
    TestBed.resetTestingModule();
    clearStorage();
    expect(hasAutomation((await keyScreen(() => storeConnection())).page, 'consent')).toBe(false);
  });

  it('Then a saved key can be changed: the account is disconnected and the key forgotten', async () => {
    expect.assertions(3);

    const { fixture, page } = await keyScreen(() => storeConnection());
    await tap(fixture, 'change-key');

    expect(TestBed.inject(SpotifyAuthService).connected()).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.key)).toBeNull();
    expect(hasAutomation(page, 'client-id')).toBe(true);
  });

  describe('When the person connects', () => {
    it('Then the page leaves for Spotify, to come back to the genres', async () => {
      expect.assertions(2);

      const browser = new FakeBrowser();
      const { fixture } = await keyScreen(() => {
        TestBed.inject(SpotifyKeyService).save(CLIENT_ID);
      }, browser);
      await tap(fixture, 'connect');

      await vi.waitFor(() => {
        if (browser.leave.mock.calls.length === 0) {
          throw new Error('Not left yet');
        }
      });
      expect(browser.leave).toHaveBeenCalledOnce();
      expect(sessionStorage.getItem(STORAGE_KEYS.signIn)).toContain('"returnTo":"genres"');
    });

    it('Then with a playlist made, it comes back to the playlist', async () => {
      expect.assertions(1);

      const { fixture } = await keyScreen(async () => {
        TestBed.inject(SpotifyKeyService).save(CLIENT_ID);
        await TestBed.inject(PlaylistService).build();
      });
      await tap(fixture, 'connect');

      await vi.waitFor(() => {
        if (sessionStorage.getItem(STORAGE_KEYS.signIn) === null) {
          throw new Error('Not left yet');
        }
      });
      expect(sessionStorage.getItem(STORAGE_KEYS.signIn)).toContain('"returnTo":"playlist"');
    });

    it('Then a sign-in that cannot start says so', async () => {
      expect.assertions(1);

      const { fixture } = await keyScreen(() => {
        TestBed.inject(SpotifyKeyService).save(CLIENT_ID);
        vi.spyOn(TestBed.inject(SpotifyAuthService), 'signIn').mockRejectedValue(new Error('No Web Crypto'));
      });
      await tap(fixture, 'connect');
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).current()?.text).toBe('connect.unavailable');
    });

    it('Then once connected, the screen goes on', async () => {
      expect.assertions(1);

      const { fixture, navigate } = await keyScreen(() => storeConnection());
      await tap(fixture, 'next');

      expect(navigate).toHaveBeenCalledWith(['genres']);
    });
  });
});
