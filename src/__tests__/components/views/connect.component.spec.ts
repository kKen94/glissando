import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ConnectFailure, ConnectOutcome } from '@models';
import { JourneyService, SpotifyAuthService, ToastService } from '@services';
import { ConnectComponent } from '@views';

import { type Screen, byAutomation, clearStorage, hasAutomation, showScreen, tap, textOf } from '../../_dom';
import { FakeListening, provideListening } from '../../_listening';
import { TRANSLATIONS, textIn } from '../../_translations';

const comeBackWith = async (
  outcome: ConnectOutcome | undefined,
  listening = new FakeListening(),
): Promise<Screen<ConnectComponent>> =>
  showScreen(ConnectComponent, {
    providers: [provideListening(listening)],
    setUp: () => {
      vi.spyOn(TestBed.inject(SpotifyAuthService), 'finishSignIn').mockResolvedValue(outcome);
    },
  });

describe('Given the screen Spotify comes back to', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then an address opened again, with nothing to finish, goes to the welcome screen', async () => {
    expect.assertions(1);

    const { navigate } = await comeBackWith(undefined);

    expect(navigate).toHaveBeenCalledWith([''], { replaceUrl: true });
  });

  it('Then a sign-in that went well says so, reads the listening, and goes on where the person was going', async () => {
    expect.assertions(3);

    const listening = new FakeListening();
    const { navigate } = await comeBackWith({ ok: true, returnTo: 'playlist' }, listening);

    expect(TestBed.inject(ToastService).current()?.text).toBe('spotify.connected');
    expect(navigate).toHaveBeenCalledWith(['playlist'], { replaceUrl: true });
    expect(listening.ensure).toHaveBeenCalledOnce();
  });

  describe('When the key or the account is refused', () => {
    it('Then the reason is shown, with the way back to the key or on without Spotify', async () => {
      expect.assertions(5);

      const { fixture, page, navigate } = await comeBackWith({ ok: false, reason: 'badKey', returnTo: 'playlist' });

      expect(textOf(page, 'connect-reason')).toBe(TRANSLATIONS.en['connect.badKey']);
      // No sign-in starts here: the key screen shows the consent line next to its own.
      expect(hasAutomation(page, 'consent')).toBe(false);
      await tap(fixture, 'check-key');
      expect(navigate).toHaveBeenLastCalledWith(['key']);
      await tap(fixture, 'without-spotify');
      expect(navigate).toHaveBeenLastCalledWith(['playlist']);
      expect(TestBed.inject(JourneyService).mode()).toBe('atlas');
    });
  });

  describe('When the person said no, or Spotify failed', () => {
    it.each<ConnectFailure>(['denied', 'expired', 'unavailable'])(
      'Then after %s, trying again comes with the consent line, whose terms open from it',
      async reason => {
        expect.assertions(2);

        const { fixture, page } = await comeBackWith({ ok: false, reason, returnTo: 'genres' });

        // The link is a button of its own: the spaces around it count once, as the page shows them.
        expect(textOf(page, 'consent').replace(/\s+/gu, ' ')).toBe(
          `${textIn('en', 'spotify.consent')} ${textIn('en', 'spotify.agree')} ${textIn('en', 'spotify.agreeLink')}.`,
        );
        await tap(fixture, 'legal-open');
        expect(byAutomation<HTMLDialogElement>(page, 'legal-sheet').hasAttribute('open')).toBe(true);
      },
    );

    it('Then trying again leaves for Spotify once more, and a sign-in that cannot start says so', async () => {
      expect.assertions(3);

      const { fixture, page } = await comeBackWith({ ok: false, reason: 'denied', returnTo: 'genres' });
      const signIn = vi.spyOn(TestBed.inject(SpotifyAuthService), 'signIn').mockResolvedValueOnce(undefined);

      expect(textOf(page, 'connect-reason')).toBe(TRANSLATIONS.en['connect.denied']);
      await tap(fixture, 'retry');
      expect(signIn).toHaveBeenCalledWith('genres');

      signIn.mockRejectedValueOnce(new Error('No Web Crypto'));
      await tap(fixture, 'retry');
      await fixture.whenStable();
      expect(textOf(page, 'connect-reason')).toBe(TRANSLATIONS.en['connect.unavailable']);
    });
  });
});
