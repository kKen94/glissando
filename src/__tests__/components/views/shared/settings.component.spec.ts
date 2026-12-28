import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@constants';
import { ClipboardService, JourneyService, LanguageService, SpotifyAuthService, ToastService } from '@services';

import { SettingsComponent } from '../../../../app/components/views/shared/settings/settings.component';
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
} from '../../../_dom';
import { FakeListening, provideListening } from '../../../_listening';
import { CLIENT_ID, storeConnection } from '../../../_spotify';
import { TRANSLATIONS } from '../../../_translations';

const openSettings = async (
  setUp: () => void = () => undefined,
  listening = new FakeListening(),
): Promise<Screen<SettingsComponent>> => {
  const screen = await showScreen(SettingsComponent, { setUp, providers: [provideListening(listening)] });
  screen.fixture.componentInstance.open();
  await screen.fixture.whenStable();
  return screen;
};

const sheet = (screen: Screen<SettingsComponent>): HTMLDialogElement =>
  byAutomation<HTMLDialogElement>(screen.page, 'settings-sheet');

const toast = (): string | undefined => TestBed.inject(ToastService).current()?.text;

describe('Given the settings', () => {
  afterEach(() => {
    forgetMedia();
    clearStorage();
  });

  describe('When they open and close', () => {
    it('Then a browser without modal dialogs opens and closes the sheet by its attribute', async () => {
      expect.assertions(4);

      const screen = await openSettings();
      expect(sheet(screen).hasAttribute('open')).toBe(true);

      const body = sheet(screen).querySelector<HTMLElement>('.sheet-body');
      body?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      body?.click();
      expect(sheet(screen).hasAttribute('open')).toBe(true);
      // A press inside that ends on the backdrop, as a selection does: its click lands on the sheet.
      sheet(screen).click();
      expect(sheet(screen).hasAttribute('open')).toBe(true);
      sheet(screen).dispatchEvent(new Event('pointerdown'));
      sheet(screen).click();
      expect(sheet(screen).hasAttribute('open')).toBe(false);
    });

    it('Then the title of the sheet takes the focus', async () => {
      expect.assertions(1);

      const screen = await openSettings();

      expect(document.activeElement).toBe(sheet(screen).querySelector('#settings-title'));
    });

    it('Then a browser with modal dialogs uses them', async () => {
      expect.assertions(2);

      const screen = await showScreen(SettingsComponent);
      const showModal = vi.fn();
      const close = vi.fn();
      Object.assign(sheet(screen), { showModal, close });

      screen.fixture.componentInstance.open();
      await tap(screen.fixture, 'settings-close');

      expect(showModal).toHaveBeenCalledOnce();
      expect(close).toHaveBeenCalledOnce();
    });
  });

  it('Then the privacy part tells what the page does, and opens the terms and the privacy policy', async () => {
    expect.assertions(2);

    const screen = await openSettings();
    expect(screen.page.textContent).toContain(TRANSLATIONS.en['settings.privacyText']);
    await tap(screen.fixture, 'legal-open');

    expect(byAutomation<HTMLDialogElement>(screen.page, 'legal-sheet').hasAttribute('open')).toBe(true);
  });

  it('Then a language picked is spoken at once', async () => {
    expect.assertions(2);

    const screen = await openSettings();
    await tap(screen.fixture, 'language-de');

    expect(TestBed.inject(LanguageService).current()).toBe('de');
    expect(byAutomation(screen.page, 'language-de').getAttribute('aria-pressed')).toBe('true');
  });

  describe('When no Spotify account is connected', () => {
    it('Then it says so, and connecting leads to the key', async () => {
      expect.assertions(4);

      const screen = await openSettings();

      expect(textOf(screen.page, 'spotify-status')).toBe(TRANSLATIONS.en['settings.off']);
      expect(hasAutomation(screen.page, 'copy-link')).toBe(false);
      await tap(screen.fixture, 'settings-connect');
      expect(screen.navigate).toHaveBeenCalledWith(['key']);
      expect(TestBed.inject(JourneyService).mode()).toBe('spotify');
    });
  });

  describe('When a Spotify account is connected', () => {
    it('Then it says whose, and disconnecting forgets it and what was read of the listening', async () => {
      expect.assertions(4);

      const listening = new FakeListening().ready();
      const screen = await openSettings(() => storeConnection(), listening);

      expect(textOf(screen.page, 'spotify-status')).toBe('Connected as Ada');
      await tap(screen.fixture, 'disconnect');
      expect(TestBed.inject(SpotifyAuthService).connected()).toBe(false);
      expect(textOf(screen.page, 'spotify-status')).toBe(TRANSLATIONS.en['settings.off']);
      expect(listening.clear).toHaveBeenCalledOnce();
    });

    it('Then an account without a name is just connected', async () => {
      expect.assertions(1);

      const screen = await openSettings(() => {
        storeConnection();
        const session = JSON.parse(localStorage.getItem(STORAGE_KEYS.session) ?? '{}') as object;
        localStorage.setItem(STORAGE_KEYS.session, JSON.stringify({ ...session, name: '' }));
      });

      expect(textOf(screen.page, 'spotify-status')).toBe(TRANSLATIONS.en['settings.connected']);
    });

    it('Then the owner of the key can copy the link for a friend', async () => {
      expect.assertions(3);

      const copy = vi.fn<ClipboardService['copy']>().mockResolvedValueOnce(true).mockResolvedValue(false);
      const screen = await openSettings(() => {
        storeConnection();
        Object.assign(TestBed.inject(ClipboardService), { copy });
      });

      await tap(screen.fixture, 'copy-link');
      expect(copy).toHaveBeenCalledWith(`${new URL('./', document.baseURI).href}#key=${CLIENT_ID}`);
      expect(toast()).toBe('common.copied');
      await tap(screen.fixture, 'copy-link');
      expect(toast()).toBe('common.copyFailTouch');
    });

    it('Then a mouse is told to copy the link by hand with its own words', async () => {
      expect.assertions(1);

      useMedia({ fine: true });
      const screen = await openSettings(() => {
        storeConnection();
        Object.assign(TestBed.inject(ClipboardService), { copy: () => Promise.resolve(false) });
      });
      await tap(screen.fixture, 'copy-link');

      expect(toast()).toBe('common.copyFailMouse');
    });

    it('Then a friend, connected with a shared key, has no link to share', async () => {
      expect.assertions(1);

      const screen = await openSettings(() => {
        storeConnection();
        localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: true }));
      });

      expect(hasAutomation(screen.page, 'copy-link')).toBe(false);
    });
  });

  it('Then the favorite genres show once picked, and lead to the genres', async () => {
    expect.assertions(3);

    const empty = await openSettings();
    expect(hasAutomation(empty.page, 'change-genres')).toBe(false);
    TestBed.resetTestingModule();

    const screen = await openSettings(() => TestBed.inject(JourneyService).toggleFamily('jazz'));
    expect(screen.page.textContent).toContain('Jazz');
    await tap(screen.fixture, 'change-genres');
    expect(screen.navigate).toHaveBeenCalledWith(['genres']);
  });

  it('Then the guide starts again from the welcome screen', async () => {
    expect.assertions(2);

    const screen = await openSettings(() =>
      localStorage.setItem(STORAGE_KEYS.taste, JSON.stringify({ returning: true })),
    );
    await tap(screen.fixture, 'restart-guide');

    expect(TestBed.inject(JourneyService).returning()).toBe(false);
    expect(screen.navigate).toHaveBeenCalledWith(['']);
  });

  it('Then a problem is told on GitHub, where a form asks what is needed', async () => {
    expect.assertions(1);

    const { page } = await openSettings();

    expect(byAutomation<HTMLAnchorElement>(page, 'report').href).toBe(
      'https://github.com/kKen94/glissando/issues/new/choose',
    );
  });

  it('Then the privacy note says that nothing leaves the browser but for Spotify', async () => {
    expect.assertions(1);

    const screen = await openSettings();

    expect(screen.page.textContent).toContain(TRANSLATIONS.en['settings.privacyText']);
  });
});
