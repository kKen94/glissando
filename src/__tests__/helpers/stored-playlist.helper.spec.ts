import { describe, expect, it } from 'vitest';

import { HEARD_UNKNOWN } from '@constants';
import { storedLists, storedSong, storedSources, storedStops } from '@helpers';

import { levels, testSong } from '../_atlas';

describe('Given a song read back from the browser', () => {
  it('Then a whole song comes back as it was', () => {
    const song = testSong('Black', levels({ sadness: 3 }), {
      origin: 'live',
      isrc: 'USSM19100001',
      styles: ['grunge'],
      sad: true,
      heard: 0.9,
    });

    expect(storedSong(JSON.parse(JSON.stringify(song)))).toEqual(song);
  });

  it('Then what is missing or unknown takes its plain value', () => {
    expect(
      storedSong({
        title: 'T',
        artist: 'A',
        moods: levels({ joy: 1 }),
        energy: 0.5,
        confidence: 1,
        families: ['polka', 'rock'],
        decade: 1830,
        lyrics: 'pt',
        origin: 'elsewhere',
      }),
    ).toEqual({
      title: 'T',
      artist: 'A',
      artistId: '',
      isrc: '',
      moods: levels({ joy: 1 }),
      energy: 0.5,
      confidence: 1,
      heard: HEARD_UNKNOWN,
      read: false,
      sad: false,
      families: ['rock'],
      styles: [],
      decade: null,
      lyrics: null,
      origin: 'atlas',
    });
  });

  it.each([
    ['not a record', 'song'],
    ['no title', { artist: 'A', moods: levels({}), energy: 0.5, confidence: 1 }],
    ['no artist', { title: 'T', moods: levels({}), energy: 0.5, confidence: 1 }],
    ['nine faces', { title: 'T', artist: 'A', moods: [0, 0, 0, 0, 0, 0, 0, 0, 0], energy: 0.5, confidence: 1 }],
    ['a level above 3', { title: 'T', artist: 'A', moods: levels({ joy: 4 }), energy: 0.5, confidence: 1 }],
    [
      'a level that is not a number',
      { title: 'T', artist: 'A', moods: [...levels({}).slice(1), 'x'], energy: 0.5, confidence: 1 },
    ],
    ['an energy above 1', { title: 'T', artist: 'A', moods: levels({}), energy: 2, confidence: 1 }],
    ['no confidence', { title: 'T', artist: 'A', moods: levels({}), energy: 0.5 }],
  ])('Then a value with %s is no song', (_, value) => {
    expect(storedSong(value)).toBeUndefined();
  });
});

describe('Given the songs and the sources of a playlist read back from the browser', () => {
  it('Then the songs keep their order, their mark and their stop, and what is not a song is left out', () => {
    const song = testSong('A', levels({ joy: 1 }));

    expect(storedStops([{ song, approximate: true, stop: 0 }, 'x', { song: {} }, { song, stop: 4 }])).toEqual([
      { song, approximate: true, stop: 0 },
      { song, approximate: false, stop: 4 },
    ]);
    expect(storedStops('x')).toEqual([]);
  });

  it('Then a song with no stop, or a stop that is not one, takes the stop of its place', () => {
    const song = testSong('A', levels({ joy: 1 }));

    expect(
      storedStops([{ song }, { song, stop: -1 }, { song, stop: 2.5 }, { song, stop: '3' }]).map(stop => stop.stop),
    ).toEqual([0, 1, 2, 3]);
  });

  it('Then only the open services the page knows come back', () => {
    expect(storedSources(['ListenBrainz', 'Somewhere', 3, 'ReccoBeats'])).toEqual(['ListenBrainz', 'ReccoBeats']);
    expect(storedSources(undefined)).toEqual([]);
  });

  it('Then the songs of the last playlists keep their order, and a list with no time or no songs is left out', () => {
    expect(
      storedLists([
        { made: 2, songs: ['A', 3, 'B'], listening: true },
        'x',
        { songs: ['A'] },
        { made: 3, songs: [] },
        { made: 1, songs: ['C'], listening: 'yes' },
      ]),
    ).toEqual([
      { made: 2, songs: ['A', 'B'], listening: true },
      { made: 1, songs: ['C'], listening: false },
    ]);
    expect(storedLists(undefined)).toEqual([]);
  });
});
