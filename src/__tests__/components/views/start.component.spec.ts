import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { JourneyService } from '@services';
import { StartComponent } from '@views';

import { clearStorage, showScreen, tap } from '../../helpers/dom';
import { storeConnection } from '../../helpers/spotify';

describe('Given the choice between Spotify and the list', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then Spotify without an account goes to the key, and the choice is remembered', async () => {
    expect.assertions(2);

    const { fixture, navigate } = await showScreen(StartComponent);
    await tap(fixture, 'mode-spotify');

    expect(navigate).toHaveBeenCalledWith(['key']);
    expect(TestBed.inject(JourneyService).mode()).toBe('spotify');
  });

  it('Then Spotify with an account, and the list, go to the genres', async () => {
    expect.assertions(3);

    const { fixture, navigate } = await showScreen(StartComponent, { setUp: () => storeConnection() });
    await tap(fixture, 'mode-spotify');
    expect(navigate).toHaveBeenLastCalledWith(['genres']);

    await tap(fixture, 'mode-atlas');
    expect(navigate).toHaveBeenLastCalledWith(['genres']);
    expect(TestBed.inject(JourneyService).mode()).toBe('atlas');
  });
});
