import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MOODS, NO_MOODS, STORAGE_KEYS } from '@constants';
import { JourneyService } from '@services';

import { clearStorage } from '../_dom';
import { CLIENT_ID } from '../_spotify';

const journey = (): JourneyService => TestBed.inject(JourneyService);

const storedTaste = (): Record<string, unknown> =>
  JSON.parse(localStorage.getItem(STORAGE_KEYS.taste) ?? '{}') as Record<string, unknown>;

describe('Given the way of a person through the page', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then a first visit knows nothing yet, and goes the Spotify way', () => {
    expect(journey().mode()).toBeUndefined();
    expect(journey().genres()).toEqual({});
    expect(journey().feel()).toEqual(NO_MOODS);
    expect(journey().returning()).toBe(false);
    expect(journey().flow()).toBe('spotify');
  });

  it('Then the way follows the choice of mode, a friend link and an earlier playlist', () => {
    journey().chooseMode('atlas');
    expect(journey().flow()).toBe('atlas');
    expect(storedTaste()['mode']).toBe('atlas');

    TestBed.resetTestingModule();
    localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: true }));
    expect(journey().flow()).toBe('friend');

    TestBed.resetTestingModule();
    localStorage.setItem(STORAGE_KEYS.taste, JSON.stringify({ returning: true }));
    expect(journey().flow()).toBe('returning');
  });

  describe('When genres are picked', () => {
    it('Then a family is taken whole, and dropped with a second tap', () => {
      journey().toggleFamily('rock');
      expect(journey().genres()).toEqual({ rock: 'all' });

      journey().toggleFamily('rock');
      expect(journey().genres()).toEqual({});
    });

    it('Then a genre of a family taken whole keeps only that genre, and the last genre dropped drops the family', () => {
      journey().toggleFamily('rock');
      journey().toggleStyle('rock', 'genres.style.grunge');
      expect(journey().genres()).toEqual({ rock: ['genres.style.grunge'] });

      journey().toggleStyle('rock', 'genres.style.punkRock');
      journey().toggleStyle('rock', 'genres.style.grunge');
      expect(journey().genres()).toEqual({ rock: ['genres.style.punkRock'] });

      journey().toggleStyle('rock', 'genres.style.punkRock');
      expect(journey().genres()).toEqual({});
    });

    it('Then any pick marks the genres as set, also once emptied, and the mark lasts across visits', () => {
      expect(journey().genresSet()).toBe(false);
      journey().toggleFamily('rock');
      journey().toggleFamily('rock');
      expect(journey().genres()).toEqual({});
      expect(journey().genresSet()).toBe(true);
      expect(storedTaste()['genresSet']).toBe(true);

      TestBed.resetTestingModule();
      expect(journey().genresSet()).toBe(true);

      TestBed.resetTestingModule();
      clearStorage();
      journey().toggleStyle('rock', 'genres.style.grunge');
      expect(journey().genresSet()).toBe(true);

      TestBed.resetTestingModule();
      clearStorage();
      journey().useFamilies(['rock', 'jazz']);
      expect(journey().genres()).toEqual({ rock: 'all', jazz: 'all' });
      expect(journey().genresSet()).toBe(true);
    });
  });

  describe('When details are given', () => {
    it('Then an artist is added once, tidied, and at most three of them', () => {
      expect(journey().addArtist('  Lucio   Dalla ')).toBe(true);
      expect(journey().addArtist('lucio dalla')).toBe(false);
      expect(journey().addArtist('   ')).toBe(false);
      expect(journey().addArtist('Mina')).toBe(true);
      expect(journey().addArtist('Battiato')).toBe(true);
      expect(journey().addArtist('Ornella Vanoni')).toBe(false);
      expect(journey().artists()).toEqual(['Lucio Dalla', 'Mina', 'Battiato']);

      journey().removeArtist(1);
      expect(journey().artists()).toEqual(['Lucio Dalla', 'Battiato']);
    });

    it('Then decades and languages are picked and dropped, and skipping forgets all the details', () => {
      journey().toggleDecade(1990);
      journey().toggleDecade(1970);
      journey().toggleDecade(1990);
      journey().toggleLyrics('it');
      journey().addArtist('Mina');
      expect(journey().decades()).toEqual([1970]);
      expect(journey().lyrics()).toEqual(['it']);

      journey().skipDetails();
      expect([journey().artists(), journey().decades(), journey().lyrics()]).toEqual([[], [], []]);
    });
  });

  describe('When the faces are tapped', () => {
    it('Then each tap raises a face by one level, back to none after the top, and the moods last the tab', () => {
      const sadness = MOODS.findIndex(mood => mood.id === 'sadness');
      for (let tap = 0; tap < 3; tap += 1) {
        journey().stepFace('feel', sadness);
      }
      expect(journey().feel()[sadness]).toBe(3);
      expect(journey().goal()).toEqual(NO_MOODS);

      journey().stepFace('feel', sadness);
      expect(journey().feel()[sadness]).toBe(0);
      journey().stepFace('goal', 0);
      TestBed.resetTestingModule();
      expect(journey().goal()[0]).toBe(1);
    });

    it('Then clearing the moods forgets them', () => {
      journey().stepFace('feel', 0);
      journey().clearMoods();

      expect(journey().feel()).toEqual(NO_MOODS);
      expect(sessionStorage.getItem(STORAGE_KEYS.moods)).toBeNull();
    });
  });

  describe('When a playlist is made', () => {
    it('Then the next visit starts from the moods, while this one keeps its dots', () => {
      journey().markReturning();
      expect(journey().returning()).toBe(false);
      expect(storedTaste()['returning']).toBe(true);
    });

    it('Then another playlist starts from the moods, and the guide can be seen again from the start', () => {
      journey().stepFace('feel', 0);
      journey().startAgain();
      expect(journey().returning()).toBe(true);
      expect(journey().feel()).toEqual(NO_MOODS);

      journey().restartGuide();
      expect(journey().returning()).toBe(false);
      expect(storedTaste()['returning']).toBe(false);
    });
  });

  it('Then tastes stored on an earlier visit are read back, without what does not belong there', () => {
    localStorage.setItem(
      STORAGE_KEYS.taste,
      JSON.stringify({
        mode: 'radio',
        genres: { rock: ['genres.style.grunge', 'genres.style.bebop', 3], jazz: 'all', polka: 'all', pop: 'some' },
        artists: ['A', 'B', 'C', 'D'],
        decades: [1990, 1950, '1980'],
        lyrics: ['it', 'pt'],
        returning: 'yes',
      }),
    );
    sessionStorage.setItem(STORAGE_KEYS.moods, JSON.stringify({ feel: [1, 2], goal: MOODS.map(() => 3) }));

    expect(journey().mode()).toBeUndefined();
    expect(journey().genres()).toEqual({ rock: ['genres.style.grunge'], jazz: 'all' });
    // Stored before the mark existed: genres count as set.
    expect(journey().genresSet()).toBe(true);
    expect(journey().artists()).toEqual(['A', 'B', 'C']);
    expect(journey().decades()).toEqual([1990]);
    expect(journey().lyrics()).toEqual(['it']);
    expect(journey().returning()).toBe(false);
    expect(journey().feel()).toEqual(NO_MOODS);
    expect(journey().goal()).toEqual(MOODS.map(() => 3));
  });

  it('Then broken tastes and moods count as none', () => {
    localStorage.setItem(STORAGE_KEYS.taste, '"nonsense"');
    sessionStorage.setItem(STORAGE_KEYS.moods, '[]');
    localStorage.setItem(STORAGE_KEYS.taste, JSON.stringify({ mode: 'spotify', genres: 'rock', decades: 'all' }));

    expect(journey().mode()).toBe('spotify');
    expect(journey().genres()).toEqual({});
    expect(journey().genresSet()).toBe(false);
    expect(journey().decades()).toEqual([]);
    expect(journey().feel()).toEqual(NO_MOODS);
    TestBed.resetTestingModule();
    localStorage.setItem(STORAGE_KEYS.taste, '"nonsense"');
    expect(journey().mode()).toBeUndefined();
  });
});
