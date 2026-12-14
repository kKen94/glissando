import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { JourneyService } from '@services';
import { DetailsComponent } from '@views';

import { type Screen, byAutomation, clearStorage, hasAutomation, showScreen, tap } from '../../helpers/dom';

const addArtist = async (screen: Screen<DetailsComponent>, name: string): Promise<HTMLInputElement> => {
  const input = byAutomation<HTMLInputElement>(screen.page, 'artist');
  input.value = name;
  input.form?.dispatchEvent(new Event('submit', { cancelable: true }));
  await screen.fixture.whenStable();
  return input;
};

describe('Given the screen of the details', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then an artist added shows as a chip, the field empties, and a chip removes it', async () => {
    expect.assertions(5);

    const screen = await showScreen(DetailsComponent);

    const input = await addArtist(screen, 'Lucio Dalla');
    expect(input.value).toBe('');
    expect(byAutomation(screen.page, 'artist-0').getAttribute('aria-label')).toBe('Remove: Lucio Dalla');
    expect((await addArtist(screen, 'lucio dalla')).value).toBe('lucio dalla');
    await tap(screen.fixture, 'artist-0');
    expect(hasAutomation(screen.page, 'artist-0')).toBe(false);
    expect(TestBed.inject(JourneyService).artists()).toEqual([]);
  });

  it('Then after three artists the field rests', async () => {
    expect.assertions(2);

    const screen = await showScreen(DetailsComponent);
    for (const name of ['Mina', 'Battiato', 'Dalla']) {
      await addArtist(screen, name);
    }

    expect(byAutomation<HTMLInputElement>(screen.page, 'artist').disabled).toBe(true);
    expect(byAutomation<HTMLButtonElement>(screen.page, 'add-artist').disabled).toBe(true);
  });

  it('Then decades and languages are picked with a tap, and the way on keeps them', async () => {
    expect.assertions(4);

    const { fixture, page, navigate } = await showScreen(DetailsComponent);

    await tap(fixture, 'decade-1990');
    await tap(fixture, 'lyrics-it');
    expect(byAutomation(page, 'decade-1990').getAttribute('aria-pressed')).toBe('true');
    expect(byAutomation(page, 'lyrics-it').getAttribute('aria-pressed')).toBe('true');
    await tap(fixture, 'next');
    expect(navigate).toHaveBeenCalledWith(['feel']);
    expect(TestBed.inject(JourneyService).decades()).toEqual([1990]);
  });

  it('Then skipping forgets the details and goes on', async () => {
    expect.assertions(2);

    const { fixture, navigate } = await showScreen(DetailsComponent);

    await tap(fixture, 'decade-1980');
    await tap(fixture, 'skip');

    expect(TestBed.inject(JourneyService).decades()).toEqual([]);
    expect(navigate).toHaveBeenCalledWith(['feel']);
  });
});
