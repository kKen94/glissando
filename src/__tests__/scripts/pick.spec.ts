import { describe, expect, it } from 'vitest';

import { recordingOf } from '@helpers';
import type { RecordingMetadata, SoundFeatures } from '@models';

import type { Chosen, MergeInput, Rating } from '../../../scripts/atlas/atlas-build.model';
import { assemble, atlasRecordingOf, toRead, yearOf, yearsOf } from '../../../scripts/atlas/pick';

const SOUND: SoundFeatures = {
  valence: 0.2,
  energy: 0.3,
  danceability: 0.4,
  acousticness: 0.5,
  instrumentalness: 0,
  speechiness: 0.05,
  mode: 1,
};

const RATED: Rating = { v: '0000000404', c: 2, l: 'it' };

/** A chosen song: by Lucio Dalla, Italian, with a code; what changes says otherwise. */
const chosen = (mbid: string, change: Partial<Chosen> = {}): Chosen => ({
  mbid,
  title: `Song ${mbid}`,
  artist: 'Lucio Dalla',
  artistMbid: 'a-dalla',
  area: 'Italy',
  year: 1986,
  lengthMs: 240_000,
  isrcs: [`ITB00${mbid}`],
  popularity: 50,
  families: ['songwriters'],
  styles: [],
  italian: true,
  ...change,
});

/** What the merge reads: these songs, each with a sound, and nothing else unless changed. */
const input = (songs: readonly Chosen[], change: Partial<MergeInput> = {}): MergeInput => ({
  chosen: songs,
  sound: Object.fromEntries(songs.map(song => [song.mbid, SOUND])),
  lyrics: {},
  ratings: {},
  neighbours: {},
  years: {},
  ...change,
});

describe('Given the songs chosen for the atlas', () => {
  it('Then a song with a special title of MusicBrainz, such as "[encore break 1]", is left out', () => {
    const songs = [chosen('m1'), chosen('m2', { title: '[encore break 1]' })];

    expect(assemble(input(songs), '2026-12-15').songs.map(row => row.t)).toEqual(['Song m1']);
  });

  it('Then a song whose words a reader found to be about suicide or self-harm is left out', () => {
    const songs = [chosen('m1'), chosen('m2'), chosen('m3')];
    const ratings = {
      m1: { v: '0000000000', c: 2, l: 'en', harm: false },
      m2: { v: '6400000000', c: 2, l: 'en', harm: true },
      m3: { v: '0000000000', c: 2, l: 'en' },
    };

    expect(assemble(input(songs, { ratings }), '2026-12-15').songs.map(row => row.t)).toEqual(['Song m1', 'Song m3']);
  });

  it('Then every song with a sound goes in, with no limit per artist or per family', () => {
    const songs = [
      ...['m1', 'm2', 'm3', 'm4', 'm5'].map(mbid => chosen(mbid, { families: ['latin'], italian: false })),
      chosen('m6', { families: [] }),
      chosen('m7'),
    ];
    const { m7: _, ...sound } = input(songs).sound;

    expect(assemble(input(songs, { sound }), '2026-12-15').songs.map(row => row.t)).toEqual([
      'Song m1',
      'Song m2',
      'Song m3',
      'Song m4',
      'Song m5',
      'Song m6',
    ]);
  });

  it('Then two artists with one name stay apart, and each song keeps its own credit', () => {
    const atlas = assemble(
      input([
        chosen('m1', { artist: 'Nirvana', artistMbid: 'a-nirvana-us' }),
        chosen('m2', { artist: 'Nirvana', artistMbid: 'a-nirvana-uk' }),
        chosen('m3', { artist: 'Zucchero', artistMbid: 'a-zucchero' }),
        chosen('m4', { artist: 'Zucchero feat. Macy Gray', artistMbid: 'a-zucchero' }),
        chosen('m5', { artist: 'Zucchero', artistMbid: 'a-zucchero' }),
      ]),
      '2026-12-15',
    );

    expect(atlas.artists.map(artist => [artist.n, artist.id])).toEqual([
      ['Nirvana', 'a-nirvana-us'],
      ['Nirvana', 'a-nirvana-uk'],
      ['Zucchero', 'a-zucchero'],
      ['Zucchero feat. Macy Gray', 'a-zucchero'],
    ]);
    expect(atlas.songs.map(row => row.a)).toEqual([0, 1, 2, 3, 2]);
  });

  it('Then the neighbours of an artist are the closest artists of the atlas, each once, never itself, at most 15', () => {
    // Twenty artists a0…a19, one song each, and a0 a second time under another credit, last.
    const songs = [
      ...Array.from({ length: 20 }, (_, index) =>
        chosen(`m${index}`, { artist: `A${index}`, artistMbid: `a${index}` }),
      ),
      chosen('m20', { artist: 'A0 feat. B', artistMbid: 'a0' }),
    ];
    const listed = ['a0', 'a0', 'gone', 'a1', ...Array.from({ length: 18 }, (_, index) => `a${index + 2}`)];

    const atlas = assemble(input(songs, { neighbours: { a1: listed } }), '2026-12-15');

    expect(atlas.artists[1]?.near).toEqual([0, 20, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(atlas.artists[0]?.near).toEqual([]);
  });

  it('Then the year is the earlier of the first release MusicBrainz knows and the release ListenBrainz names', () => {
    const songs = [
      chosen('m1'),
      chosen('m2', { year: 1987 }),
      chosen('m3', { year: null }),
      chosen('m4'),
      chosen('m5', { year: 1962 }),
    ];

    const atlas = assemble(input(songs, { years: { m1: 1974, m2: null, m5: 2020 } }), '2026-12-15');

    expect(atlas.songs.map(row => row.y)).toEqual([1974, 1987, null, 1986, 1962]);
  });
});

describe('Given the details ListenBrainz gives of a recording for the atlas', () => {
  const details: RecordingMetadata = {
    artist: { name: 'Queen', artists: [{ artist_mbid: 'a-queen', name: 'Queen', area: 'United Kingdom' }] },
    recording: { name: 'Killer Queen', length: 180_000, isrcs: ['GBUM71029604'] },
    release: { year: 1986 },
  };

  it('Then it keeps the year of that release for the merge, which the page leaves unknown', () => {
    expect(atlasRecordingOf('r1', details)).toEqual({ ...recordingOf('r1', details), year: 1986 });
    expect(recordingOf('r1', details)?.year).toBeNull();
    expect(atlasRecordingOf('r2', { ...details, release: {} })?.year).toBeNull();
  });

  it('Then details with no title are no recording', () => {
    expect(atlasRecordingOf('r3', { ...details, recording: {} })).toBeNull();
  });
});

describe('Given the dates MusicBrainz gives', () => {
  it.each([
    ['1974-10-11', 1974],
    ['1974-10', 1974],
    ['1996', 1996],
    ['', null],
    [undefined, null],
    ['about 1974', null],
    ['1974-10-11T00:00', null],
    ['19745', null],
  ])('Then "%s" is the year %s', (date, year) => {
    expect(yearOf(date)).toBe(year);
  });

  it('Then each recording asked has its year, or null when it was not found or has no date', () => {
    expect(
      yearsOf(
        ['r1', 'r2', 'r3'],
        [{ id: 'r1', 'first-release-date': '1974-10-11' }, { id: 'r2' }, { id: 'other', 'first-release-date': '1990' }],
      ),
    ).toEqual({ r1: 1974, r2: null, r3: null });
  });
});

describe('Given the songs to give the readers of the words', () => {
  it('Then they are the songs with a sound and words that no reader has rated yet, in the order chosen', () => {
    const songs = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].map(mbid => chosen(mbid));

    expect(
      toRead(
        songs,
        { m1: SOUND, m2: SOUND, m3: null, m5: SOUND, m6: SOUND },
        { m1: 'text', m2: 'text', m3: 'text', m4: 'text', m5: 'instrumental', m6: 'text' },
        { m1: RATED },
      ).map(song => song.mbid),
    ).toEqual(['m2', 'm6']);
  });
});
