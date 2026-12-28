import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ListeningState } from '@models';
import { SpotifyAuthService, ToastService } from '@services';

import { ListeningNoteComponent } from '../../../../app/components/views/shared/listening-note/listening-note.component';
import { type Screen, byAutomation, clearStorage, showScreen, tap, textOf } from '../../../_dom';
import { FakeListening, provideListening } from '../../../_listening';
import { TRANSLATIONS, textIn } from '../../../_translations';

/** The note in a state, on the playlist screen, with a sign-in the test sets. */
const noteIn = async (
  state: ListeningState,
  signIn = vi.fn(() => Promise.resolve()),
): Promise<Screen<ListeningNoteComponent> & { listening: FakeListening; signIn: typeof signIn }> => {
  const listening = new FakeListening();
  listening.state.set(state);
  const screen = await showScreen(ListeningNoteComponent, {
    providers: [provideListening(listening), { provide: SpotifyAuthService, useValue: { signIn } }],
    inputs: { returnTo: 'playlist' },
  });
  return { ...screen, listening, signIn };
};

describe('Given the note about the listening on Spotify', () => {
  afterEach(() => {
    clearStorage();
  });

  it.each<ListeningState>(['off', 'ready'])('Then with the listening %s it says nothing', async state => {
    expect.assertions(1);

    expect((await noteIn(state)).page.textContent?.trim()).toBe('');
  });

  it('Then an account connected without the permission is asked for it, and comes back to its screen', async () => {
    expect.assertions(3);

    const { fixture, page, signIn } = await noteIn('needsPermission');
    expect(textOf(page, 'listening-permission')).toContain(TRANSLATIONS.en['listening.permission']);
    await tap(fixture, 'listening-allow');

    expect(signIn).toHaveBeenCalledWith('playlist');
    expect(byAutomation<HTMLButtonElement>(page, 'listening-allow').disabled).toBe(true);
  });

  it('Then giving the permission signs in again next to the consent line, whose terms open from it', async () => {
    expect.assertions(2);

    const { fixture, page } = await noteIn('needsPermission');
    const note = byAutomation(page, 'listening-permission');
    // The sentence with the link is a button: the spaces around it count once, as the page shows them.
    expect(textOf(note, 'consent').replace(/\s+/gu, ' ')).toBe(
      `${textIn('en', 'spotify.consent')} ${textIn('en', 'spotify.agree')} ${textIn('en', 'spotify.agreeLink')}.`,
    );
    await tap(fixture, 'legal-open');
    expect(byAutomation<HTMLDialogElement>(page, 'legal-sheet').hasAttribute('open')).toBe(true);
  });

  it('Then a sign-in that cannot start says so, and the button works again', async () => {
    expect.assertions(2);

    const { fixture, page } = await noteIn(
      'needsPermission',
      vi.fn(() => Promise.reject(new Error('No Web Crypto'))),
    );
    await tap(fixture, 'listening-allow');
    await fixture.whenStable();

    expect(TestBed.inject(ToastService).current()?.text).toBe('connect.unavailable');
    expect(byAutomation<HTMLButtonElement>(page, 'listening-allow').disabled).toBe(false);
  });

  it.each<ListeningState>(['idle', 'loading'])('Then while the listening is %s, it is being read', async state => {
    expect.assertions(2);

    const { page } = await noteIn(state);

    expect(textOf(page, 'listening-reading')).toBe(TRANSLATIONS.en['listening.reading']);
    expect(byAutomation(page, 'listening-reading').getAttribute('role')).toBe('status');
  });

  it('Then a note starts the reading it would wait for', async () => {
    expect.assertions(1);

    const { listening } = await noteIn('idle');

    expect(listening.ensure).toHaveBeenCalledOnce();
  });

  it('Then a reading that failed says so, and reads again when asked', async () => {
    expect.assertions(3);

    const { fixture, page, listening } = await noteIn('failed');
    expect(textOf(page, 'listening-failed')).toContain(TRANSLATIONS.en['listening.failed']);
    expect(byAutomation(page, 'listening-failed').getAttribute('role')).toBe('alert');
    await tap(fixture, 'listening-retry');

    expect(listening.retry).toHaveBeenCalledOnce();
  });
});
