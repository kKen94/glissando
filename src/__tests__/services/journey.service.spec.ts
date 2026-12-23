import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MOODS, NO_MOODS, STORAGE_KEYS } from '@constants';
import { JourneyService, SpotifyAuthService } from '@services';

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

  describe('When the genres come from the listening on Spotify', () => {
    /** A connection the test ends, as the person disconnecting Spotify does. */
    const connectedSpotify = (): { disconnect: () => void } => {
      const connected = signal(true);
      TestBed.configureTestingModule({ providers: [{ provide: SpotifyAuthService, useValue: { connected } }] });
      return {
        disconnect: () => {
          connected.set(false);
          TestBed.tick();
        },
      };
    };

    it('Then they go when Spotify is disconnected, ready to be picked again, and genres picked by hand stay', () => {
      const connection = connectedSpotify();
      journey().useFamilies(['rock']);
      TestBed.tick();
      expect([journey().genres(), journey().handPickedGenres()]).toEqual([{ rock: 'all' }, {}]);

      connection.disconnect();
      expect([journey().genres(), journey().genresSet(), storedTaste()['genresSet']]).toEqual([{}, false, false]);

      TestBed.resetTestingModule();
      const again = connectedSpotify();
      journey().toggleFamily('jazz');
      again.disconnect();
      expect(journey().genres()).toEqual({ jazz: 'all' });
    });

    it('Then a family added by hand next to them keeps them apart: only it starts a radio, and only it stays', () => {
      const connection = connectedSpotify();
      journey().useFamilies(['pop', 'rock']);
      journey().toggleFamily('jazz');

      expect(journey().genres()).toEqual({ pop: 'all', rock: 'all', jazz: 'all' });
      expect(journey().handPickedGenres()).toEqual({ jazz: 'all' });

      connection.disconnect();
      expect([journey().genres(), journey().genresSet()]).toEqual([{ jazz: 'all' }, true]);
      expect([storedTaste()['genres'], storedTaste()['familiesFromListening']]).toEqual([{ jazz: 'all' }, []]);
    });

    it('Then a family dropped or cut by hand changes alone, and the families left of the listening still go', () => {
      const connection = connectedSpotify();
      journey().useFamilies(['rock', 'pop']);
      journey().toggleFamily('rock');
      expect([journey().genres(), journey().handPickedGenres()]).toEqual([{ pop: 'all' }, {}]);

      connection.disconnect();
      // Nothing picked by hand is left: the next listening may pick the genres again.
      expect([journey().genres(), journey().genresSet()]).toEqual([{}, false]);

      TestBed.resetTestingModule();
      clearStorage();
      const again = connectedSpotify();
      journey().useFamilies(['rock', 'pop']);
      journey().toggleStyle('rock', 'genres.style.grunge');
      expect(journey().handPickedGenres()).toEqual({ rock: ['genres.style.grunge'] });

      again.disconnect();
      expect(journey().genres()).toEqual({ rock: ['genres.style.grunge'] });
    });

    it('Then a family of the listening dropped and taken again by hand counts as picked by hand', () => {
      const connection = connectedSpotify();
      journey().useFamilies(['rock', 'pop']);
      journey().toggleFamily('rock');
      journey().toggleFamily('rock');
      expect([journey().genres(), journey().handPickedGenres()]).toEqual([
        { pop: 'all', rock: 'all' },
        { rock: 'all' },
      ]);

      connection.disconnect();
      expect(journey().genres()).toEqual({ rock: 'all' });
    });

    it('Then where each family came from lasts across visits, without what does not belong there', () => {
      localStorage.setItem(
        STORAGE_KEYS.taste,
        JSON.stringify({
          genres: { rock: 'all', pop: 'all', jazz: ['genres.style.bebop'], latin: 'all' },
          familiesFromListening: ['rock', 'rock', 'jazz', 'polka', 3, 'metal', 'pop'],
        }),
      );
      connectedSpotify();

      expect(journey().handPickedGenres()).toEqual({ jazz: ['genres.style.bebop'], latin: 'all' });
      journey().toggleFamily('latin');
      expect(storedTaste()['familiesFromListening']).toEqual(['rock', 'pop']);

      // Opened again without the connection, the page forgets them at once.
      TestBed.resetTestingModule();
      journey();
      TestBed.tick();
      expect([journey().genres(), storedTaste()['familiesFromListening']]).toEqual([
        { jazz: ['genres.style.bebop'] },
        [],
      ]);
    });

    it('Then a taste stored with Spotify before the page kept where families came from takes each whole family as from the listening', () => {
      localStorage.setItem(
        STORAGE_KEYS.taste,
        JSON.stringify({ mode: 'spotify', genres: { rock: 'all', pop: 'all', jazz: ['genres.style.bebop'] } }),
      );
      const connection = connectedSpotify();

      expect(journey().handPickedGenres()).toEqual({ jazz: ['genres.style.bebop'] });
      connection.disconnect();
      expect(journey().genres()).toEqual({ jazz: ['genres.style.bebop'] });
    });

    it('Then a taste stored without Spotify before then keeps its families as picked by hand', () => {
      localStorage.setItem(STORAGE_KEYS.taste, JSON.stringify({ mode: 'atlas', genres: { rock: 'all' } }));

      expect(journey().handPickedGenres()).toEqual({ rock: 'all' });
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

  it('Then what a playlist wants of the atlas is what the person picked, and the artists they play', () => {
    localStorage.setItem(
      STORAGE_KEYS.taste,
      JSON.stringify({
        genres: { rock: ['genres.style.grunge'], jazz: 'all' },
        artists: ['Mina'],
        decades: [1990],
        lyrics: ['it'],
      }),
    );

    expect(journey().wanted(7, new Map([['negramaro', 2]]))).toEqual({
      genres: { rock: ['genres.style.grunge'], jazz: 'all' },
      decades: [1990],
      lyrics: ['it'],
      artists: ['Mina'],
      played: new Map([['negramaro', 2]]),
      seed: 7,
    });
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
