import { describe, expect, it } from 'vitest';

import { MOODS } from '@constants';
import { asFelt, correctedSong, correctedStop, missesStop, shownFace, songKey, storedFaces } from '@helpers';
import type { AtlasSong, PathPreferences, PathRequest } from '@models';

import { levels, testSong } from '../_atlas';

const SADNESS = MOODS.findIndex(mood => mood.id === 'sadness');
const PEACE = MOODS.findIndex(mood => mood.id === 'peace');

/** A person who asked for no genre, no artist and nothing else in particular. */
const NO_PREFERENCES: PathPreferences = {
  genres: {},
  decades: new Set(),
  lyrics: new Set(),
  artists: [],
  liked: new Set(),
  avoided: new Set(),
  listenedSongs: new Set(),
  listenedArtists: new Set(),
  nearTyped: new Set(),
  nearListened: new Set(),
  recent: [],
};

describe('Given a song whose face the person corrected', () => {
  const song = testSong('Loud', levels({ joy: 2.4, power: 2, nostalgia: 0.4 }), { confidence: 0.4 });

  it('Then that face leads with the highest level the song had, and the others keep half of it at most', () => {
    expect(correctedSong(song, SADNESS).moods).toEqual(levels({ sadness: 2.4, joy: 1.2, power: 1.2, nostalgia: 0.4 }));
    expect(correctedSong(song, SADNESS)).toMatchObject({ title: 'Loud', confidence: 1 });
  });

  it('Then the face leads also in a song that had little of any', () => {
    const faint = correctedSong(testSong('Faint', levels({ joy: 0.6 })), PEACE);

    expect(faint.moods).toEqual(levels({ peace: 2, joy: 0.6 }));
    expect(missesStop(faint.moods, levels({ peace: 3 }))).toBe(false);
  });

  it('Then the face settles how sad its words are, and corrected again with the same face it does not change', () => {
    const calm = correctedSong({ ...song, sadWords: true }, PEACE);
    const sad = correctedSong(song, SADNESS);

    expect([calm.sadWords, sad.sadWords]).toEqual([false, true]);
    expect(correctedSong(sad, SADNESS)).toEqual(sad);
    expect(shownFace(correctedSong(sad, PEACE).moods, levels({ sadness: 3 }))).toBe(PEACE);
  });

  it('Then only the songs corrected change, by their title and artist', () => {
    const other = testSong('Other', levels({ joy: 3 }));

    expect(asFelt([song, other], new Map([[songKey(song), SADNESS]]))).toEqual([correctedSong(song, SADNESS), other]);
    const songs = [song, other];
    expect(asFelt(songs, new Map())).toBe(songs);
  });

  it('Then it stays at its stop with a face of the stop, and leaves it to the best song left with another', () => {
    const calm = [0, 1, 2, 3].map(index => testSong(`Calm ${index}`, levels({ peace: 3 })));
    const asked: PathRequest = {
      feel: levels({ peace: 3 }),
      goal: levels({ peace: 3 }),
      size: 3,
      seed: 1,
      preferences: NO_PREFERENCES,
    };
    const list = calm.slice(0, 3).map((each, stop) => ({ song: each, approximate: false, stop }));

    expect(correctedStop(asked, calm, list, 1, PEACE)).toMatchObject({
      song: { title: 'Calm 1' },
      approximate: false,
      stop: 1,
    });
    expect(correctedStop(asked, calm, list, 1, SADNESS)).toMatchObject({
      song: { title: 'Calm 3' },
      approximate: false,
      stop: 1,
    });
    // With no song left it stays, as the nearest one, and shows the face it was given.
    expect(correctedStop(asked, calm.slice(0, 3), list, 1, SADNESS)).toEqual({
      song: correctedSong(calm[1] as AtlasSong, SADNESS),
      approximate: true,
      stop: 1,
    });
  });

  it('Then the faces read back from the browser are only faces the page has', () => {
    expect(storedFaces({ a: 'sadness', b: 'boredom', c: 3 })).toEqual({ a: 'sadness' });
    expect(storedFaces(['sadness'])).toEqual({});
  });
});
