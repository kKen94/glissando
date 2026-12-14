import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { JourneyService, PlaylistService } from '@services';
import { DoneComponent } from '@views';

import { byAutomation, clearStorage, hasAutomation, showScreen, tap, textOf } from '../../helpers/dom';

describe('Given the last screen', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then it says where the playlist is, and opens it in Spotify', async () => {
    expect.assertions(2);

    const { page } = await showScreen(DoneComponent, {
      setUp: () => {
        vi.spyOn(TestBed.inject(PlaylistService), 'saved').mockReturnValue({
          name: 'Evening',
          url: 'https://open.spotify.com/playlist/1',
          count: 20,
        });
      },
    });

    expect(textOf(page, 'done-text')).toBe('“Evening” is in your Spotify: 20 songs.');
    expect(byAutomation<HTMLAnchorElement>(page, 'open').href).toBe('https://open.spotify.com/playlist/1');
  });

  it('Then another playlist starts again from the moods', async () => {
    expect.assertions(4);

    const { fixture, page, navigate } = await showScreen(DoneComponent);
    const reset = vi.spyOn(TestBed.inject(PlaylistService), 'reset');

    expect(hasAutomation(page, 'done-text')).toBe(false);
    await tap(fixture, 'again');

    expect(reset).toHaveBeenCalledOnce();
    expect(TestBed.inject(JourneyService).returning()).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['feel']);
  });
});
