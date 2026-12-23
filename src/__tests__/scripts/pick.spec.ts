import { describe, expect, it } from 'vitest';

import { ATLAS_PLAN } from '@constants';
import { recordingOf } from '@helpers';
import type { OpenRecording, RecordingMetadata, SoundFeatures } from '@models';

import type { Chosen, KnownArtist, MergeInput, Rating } from '../../../scripts/atlas/atlas-build.model';
import {
  assemble,
  atlasRecordingOf,
  genresOfTags,
  hitsOf,
  mostListened,
  seedArtists,
  toRead,
  yearOf,
  yearsOf,
} from '../../../scripts/atlas/pick';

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

  it('Then a song a reader found to have suicide or self-harm at its centre is left out', () => {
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

describe('Given the songs to give the readers', () => {
  it('Then they are the songs with a sound that no reader has rated yet, in the order chosen', () => {
    const songs = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].map(mbid => chosen(mbid));

    expect(
      toRead(
        songs,
        { m1: SOUND, m2: SOUND, m3: null, m5: SOUND, m6: SOUND },
        { m1: 'text', m2: 'text', m3: 'text', m4: 'text', m5: 'instrumental', m6: 'text' },
        { m1: RATED },
      ).map(({ id, words }) => [id, words]),
    ).toEqual([
      ['m2', true],
      ['m5', false],
      ['m6', true],
    ]);
  });

  it('Then each comes with what its reader needs: its genres, or its families without any, and its sound', () => {
    const songs = [chosen('m1', { styles: ['italoDisco'] }), chosen('m2')];

    expect(toRead(songs, { m1: SOUND, m2: SOUND }, { m1: 'text' }, {})).toEqual([
      {
        id: 'm1',
        title: 'Song m1',
        artist: 'Lucio Dalla',
        year: 1986,
        genres: ['italoDisco'],
        sound: [20, 30, 40, 50, 0, 5, 1],
        words: true,
      },
      expect.objectContaining({ id: 'm2', genres: ['songwriters'], words: false }),
    ]);
  });
});

describe('Given the tags people gave an artist on MusicBrainz', () => {
  it('Then its families and genres come from the tags given at least a quarter as often as the most given one', () => {
    expect(
      genresOfTags([
        { tag: 'rock', count: 44 },
        { tag: 'Hard Rock', count: 22 },
        { tag: 'british', count: 15 },
        { tag: 'pop rock', count: 10 },
        { tag: 'classic rock', count: 8 },
      ]),
    ).toEqual({ families: ['rock'], styles: ['hardRock'] });
  });

  it("Then a tag that holds a family's or a genre's tag gives the family, with no genre", () => {
    expect([
      genresOfTags([{ tag: 'gothic metal', count: 16 }]),
      genresOfTags([{ tag: 'pop rock', count: 5 }]),
      genresOfTags([{ tag: 'italo house', count: 2 }]),
      genresOfTags([{ tag: 'k-popular', count: 2 }]),
      genresOfTags([{ tag: 'hip-hop', count: 1 }]),
    ]).toEqual([
      { families: ['metal'], styles: [] },
      { families: ['pop', 'rock'], styles: [] },
      { families: ['electronic'], styles: [] },
      { families: [], styles: [] },
      { families: ['hiphop'], styles: [] },
    ]);
  });

  it("Then a family's own tag gives the family with no genre, and tags of no genre give nothing", () => {
    expect([
      genresOfTags([{ tag: 'pop', count: 1 }]),
      genresOfTags([
        { tag: 'italian', count: 3 },
        { tag: 'jazz', count: 0 },
      ]),
      genresOfTags([]),
    ]).toEqual([
      { families: ['pop'], styles: [] },
      { families: [], styles: [] },
      { families: [], styles: [] },
    ]);
  });
});

describe('Given the famous artists Wikidata finds', () => {
  /** An artist ListenBrainz knows, from this country, with this one tag. */
  const known = (area: string | null, tag = 'pop'): KnownArtist => ({
    name: `Artist from ${area ?? 'nowhere'}`,
    area,
    tags: [{ tag, count: 3 }],
  });

  it('Then the Italian ones come first, then the others, each once, each with the genres of its tags', () => {
    const seeds = seedArtists(['it1', 'fr1', 'it2'], ['us1', 'it1', 'us2'], {
      it1: known('Italy'),
      fr1: known('France'),
      it2: known('Italy', 'rock'),
      us1: known('United States', 'dance-pop'),
      us2: known(null, 'jazz'),
    });

    expect(seeds).toEqual([
      { mbid: 'it1', name: 'Artist from Italy', italian: true, families: ['pop'], styles: [] },
      { mbid: 'it2', name: 'Artist from Italy', italian: true, families: ['rock'], styles: [] },
      { mbid: 'us1', name: 'Artist from United States', italian: false, families: ['pop'], styles: ['dancePop'] },
      { mbid: 'us2', name: 'Artist from nowhere', italian: false, families: ['jazz'], styles: [] },
    ]);
  });

  it('Then an Italian of Wikidata whose MusicBrainz area is a city, or none, is Italian; one from another country is not', () => {
    const seeds = seedArtists(['it1', 'it2', 'fr1'], ['us1'], {
      it1: known('Milano'),
      it2: known(null),
      fr1: known('France'),
      us1: known(null),
    });

    // The French artist is on Wikidata's Italian list only, so it does not come in; one with no area on the other list
    // is not Italian.
    expect(seeds.map(seed => [seed.mbid, seed.italian])).toEqual([
      ['it1', true],
      ['it2', true],
      ['us1', false],
    ]);
  });

  it('Then an artist ListenBrainz does not know, or with no genre among its tags, is left out', () => {
    expect(seedArtists(['a', 'b'], ['c'], { a: null, b: known('Italy', 'italian') })).toEqual([]);
  });

  it('Then each list stops at the number of the plan', () => {
    const { italian, international } = ATLAS_PLAN.artists;
    const italianIds = Array.from({ length: italian + 5 }, (_, index) => `it${index}`);
    const otherIds = Array.from({ length: international + 5 }, (_, index) => `us${index}`);
    const seeds = seedArtists(italianIds, otherIds, {
      ...Object.fromEntries(italianIds.map(mbid => [mbid, known('Italy')])),
      ...Object.fromEntries(otherIds.map(mbid => [mbid, known('United States')])),
    });

    expect([seeds.filter(seed => seed.italian).length, seeds.length]).toEqual([italian, italian + international]);
  });
});

describe("Given the recordings of a famous artist's radios", () => {
  /** A recording by Queen with this title and length. */
  const recording = (mbid: string, title: string, lengthMs: number | null = 200_000): OpenRecording => ({
    mbid,
    title,
    artist: 'Queen',
    artistMbid: 'a-queen',
    area: 'United Kingdom',
    year: 1975,
    lengthMs,
    isrcs: [],
  });

  it('Then each recording counts once, the most listened first', () => {
    expect(
      mostListened([
        { recording_mbid: 'r1', total_listen_count: 10 },
        { recording_mbid: 'r2', total_listen_count: 30 },
        { recording_mbid: 'r1', total_listen_count: 50 },
        { total_listen_count: 99 },
        { recording_mbid: 'r3' },
      ]),
    ).toEqual(['r1', 'r2', 'r3']);
  });

  it('Then its best known songs are each song once, without other versions, odd lengths or special titles', () => {
    const metadata = Object.fromEntries(
      [
        recording('r1', 'Bohemian Rhapsody'),
        recording('r2', 'Bohemian Rhapsody - Remastered 2011'),
        recording('r3', 'Killer Queen (Live)'),
        recording('r4', '[untitled]'),
        recording('r5', 'Interlude', 30_000),
        recording('r6', 'Under Pressure'),
        recording('r7', 'Radio Ga Ga'),
      ].map(song => [song.mbid, song]),
    );

    expect(hitsOf(['r1', 'r2', 'r3', 'r4', 'r5', 'r-unknown', 'r6', 'r7'], metadata, 2)).toEqual(['r1', 'r6']);
  });
});
