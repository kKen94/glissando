import { describe, expect, it } from 'vitest';

import { ATLAS_PLAN } from '@constants';
import { recordingOf } from '@helpers';
import type { Lyrics, OpenRecording, RecordingMetadata } from '@models';

import type {
  Candidate,
  Chosen,
  MergeInput,
  Rating,
  SeedArtist,
  TopRecordingRow,
} from '../../../scripts/atlas/atlas-build.model';
import {
  assemble,
  atlasRecordingOf,
  choose,
  heardUnderTitles,
  mostListened,
  worthSearching,
  yearOf,
  yearsOf,
} from '../../../scripts/atlas/pick';
import { SOUND, chosen } from '../_chosen';

const RATED: Rating = { v: '0000000404', c: 2, l: 'it' };

/** What the merge reads: these songs, each with a sound, and nothing else unless changed. */
const input = (songs: readonly Chosen[], change: Partial<MergeInput> = {}): MergeInput => ({
  chosen: songs,
  artists: {},
  sound: Object.fromEntries(songs.map(song => [song.mbid, SOUND])),
  lyrics: {},
  languages: {},
  ratings: {},
  neighbours: {},
  years: {},
  ...change,
});

/** The titles of the songs that go into the atlas. */
const titlesOf = (merged: MergeInput): string[] =>
  assemble(merged).flatMap(artist => artist.songs.map(song => song.title));

describe('Given the candidates for the atlas', () => {
  const recording = (mbid: string, title: string, change: Partial<OpenRecording> = {}): OpenRecording => ({
    mbid,
    title,
    artist: 'Queen',
    artistMbid: 'a-queen',
    area: 'United Kingdom',
    year: 1975,
    lengthMs: 200_000,
    isrcs: [],
    ...change,
  });
  const candidate = (mbid: string, listens: number, change: Partial<Candidate> = {}): Candidate => ({
    mbid,
    listens,
    listeners: listens / 10,
    famous: false,
    families: ['rock'],
    styles: [],
    italian: false,
    ...change,
  });

  it('Then two recordings of a song are one, under the id of the first, with the codes and genres of both', () => {
    const other = candidate('new', 900, { famous: true, families: ['rock', 'pop'], italian: true });
    const songs = choose([candidate('kept', 0), other], {
      kept: recording('kept', 'Killer Queen', { isrcs: ['GB1'] }),
      new: recording('new', 'Killer Queen (Remastered 2011)', { isrcs: ['GB1', 'GB2'] }),
    });

    expect(songs).toEqual([
      {
        ...recording('kept', 'Killer Queen'),
        isrcs: ['GB1', 'GB2'],
        listens: 900,
        listeners: 90,
        famous: true,
        families: ['rock', 'pop'],
        styles: [],
        italian: true,
      },
    ]);
  });

  it('Then those with a code come first, then the most listened; other versions, odd lengths and no details are left out', () => {
    const songs = choose(
      ['none', 'less', 'more', 'live', 'long', 'lost'].map((mbid, place) => candidate(mbid, 100 * place)),
      {
        none: recording('none', 'No code'),
        less: recording('less', 'Less listened', { isrcs: ['GB1'] }),
        more: recording('more', 'More listened', { isrcs: ['GB2'] }),
        live: recording('live', 'Killer Queen (live)', { isrcs: ['GB3'] }),
        long: recording('long', 'An hour', { isrcs: ['GB4'], lengthMs: 3_600_000 }),
      },
    );

    expect(songs.map(({ mbid }) => mbid)).toEqual(['more', 'less', 'none']);
  });
});

describe('Given the songs chosen for the atlas', () => {
  it('Then a song with a special title of MusicBrainz, such as "[encore break 1]", is left out', () => {
    expect(titlesOf(input([chosen('m1'), chosen('m2', { title: '[encore break 1]' })]))).toEqual(['Song m1']);
  });

  it('Then a song a reader found to have suicide or self-harm at its centre is left out', () => {
    const ratings = {
      m1: { v: '0000000000', c: 2, l: 'en', harm: false },
      m2: { v: '6400000000', c: 2, l: 'en', harm: true },
      m3: { v: '0000000000', c: 2, l: 'en' },
    };

    expect(titlesOf(input([chosen('m1'), chosen('m2'), chosen('m3')], { ratings }))).toEqual(['Song m1', 'Song m3']);
  });

  it.each([
    ['Amici per sempre (2026 remaster)', 'Amici per sempre'],
    ['50 Special [remastered 2019]', '50 Special'],
    ['Sing for Absolution (Radio Edit)', 'Sing for Absolution'],
    ['Gli anni (’96)', 'Gli anni'],
    ['Exit Music (For a Film)', 'Exit Music (For a Film)'],
    ['Summer of ’69', 'Summer of ’69'],
    ['1979', '1979'],
    ['(1983)', '(1983)'],
  ])('Then "%s" is shown as "%s"', (title, shown) => {
    expect(titlesOf(input([chosen('m1', { title })]))).toEqual([shown]);
  });

  it('Then a song whose title names suicide is left out, whatever a reader said of it', () => {
    const ratings = { m1: { v: '0000000900', c: 2, l: 'en', harm: false } };

    expect(titlesOf(input([chosen('m1', { title: 'Suicide Blonde' }), chosen('m2')], { ratings }))).toEqual([
      'Song m2',
    ]);
  });

  it('Then a track that is only speech is left out, and an artist with a third of its tracks likely speech whole', () => {
    const by = (artistMbid: string, count: number): Chosen[] =>
      Array.from({ length: count }, (_, place) => chosen(`${artistMbid}-${place}`, { artistMbid }));
    const songs = [...by('a', 6), ...by('b', 7), ...by('c', 2)];
    const sound = {
      ...input(songs).sound,
      ...Object.fromEntries(['a-0', 'a-1', 'b-0', 'b-1'].map(mbid => [mbid, { ...SOUND, speechiness: 0.7 }])),
      'c-0': { ...SOUND, speechiness: 0.95 },
    };

    // Two tracks of six likely speech; two of seven; one of two, which is surely speech.
    expect(titlesOf(input(songs, { sound }))).toEqual(
      ['b-0', 'b-1', 'b-2', 'b-3', 'b-4', 'b-5', 'b-6', 'c-1'].map(mbid => `Song ${mbid}`),
    );
  });

  it('Then an artist with a third of its songs, two or more, about suicide or self-harm is left out whole', () => {
    const harmful = { v: '6400000000', c: 2, l: 'en', harm: true } as const;
    const by = (artistMbid: string, count: number): Chosen[] =>
      Array.from({ length: count }, (_, place) => chosen(`${artistMbid}-${place}`, { artistMbid }));
    const ratings = Object.fromEntries(['a-0', 'a-1', 'b-0', 'b-1', 'c-0'].map(mbid => [mbid, harmful]));

    // Two songs of six; two of seven; one of two.
    expect(titlesOf(input([...by('a', 6), ...by('b', 7), ...by('c', 2)], { ratings }))).toEqual(
      ['b-2', 'b-3', 'b-4', 'b-5', 'b-6', 'c-1'].map(mbid => `Song ${mbid}`),
    );
  });

  it('Then every song with a sound goes in, the most listened of each artist first', () => {
    const songs = [
      chosen('m1', { listens: 10 }),
      chosen('m2', { listens: 30 }),
      chosen('m3', { listens: 20 }),
      chosen('m4', { listens: 99 }),
    ];
    const { m4: _, ...sound } = input(songs).sound;

    expect(titlesOf(input(songs, { sound }))).toEqual(['Song m2', 'Song m3', 'Song m1']);
  });

  it("Then a credit in another script is the artist's name, in Latin letters", () => {
    const songs = [
      chosen('m1', { artist: '久石譲', artistMbid: 'joe' }),
      chosen('m2', { artist: '久石譲 & Friends', artistMbid: 'joe' }),
    ];
    const joe = {
      mbid: 'joe',
      name: 'Joe Hisaishi',
      italian: false,
      families: [],
      styles: [],
      listens: 0,
      rare: false,
    };
    const [artist] = assemble(input(songs, { artists: { joe } }));

    expect(artist?.songs.map(({ credit }) => credit)).toEqual(['Joe Hisaishi', '久石譲 & Friends']);
  });

  it('Then who sings mostly in other languages is not an Italian songwriter, whoever says so', () => {
    const styles = ['acoustic', 'italianSongwriters'];
    const by = (artistMbid: string, languages: readonly Lyrics[]): [Chosen, Lyrics][] =>
      languages.map((language, place) => [chosen(`${artistMbid}-${place}`, { artistMbid, styles }), language]);
    const songs = [
      ...by('half', ['it', 'en', 'none', 'none']),
      ...by('english', ['it', 'en', 'en']),
      ...by('silent', ['none']),
    ];
    const artists = assemble(
      input(
        songs.map(([song]) => song),
        { languages: Object.fromEntries(songs.map(([{ mbid }, language]) => [mbid, language])) },
      ),
    );

    expect(artists.map(artist => [artist.id, artist.styles])).toEqual([
      ['half', styles],
      ['english', ['acoustic']],
      ['silent', styles],
    ]);
  });

  it('Then two artists with one name stay apart, and each song keeps its own credit', () => {
    const artists = assemble(
      input([
        chosen('m1', { artist: 'Nirvana', artistMbid: 'a-nirvana-us' }),
        chosen('m2', { artist: 'Nirvana', artistMbid: 'a-nirvana-uk' }),
        chosen('m3', { artist: 'Zucchero feat. Macy Gray', artistMbid: 'a-zucchero' }),
        chosen('m4', { artist: 'Zucchero', artistMbid: 'a-zucchero' }),
      ]),
    );

    expect(artists.map(({ id, name, songs }) => [id, name, songs.map(({ credit }) => credit)])).toEqual([
      ['a-nirvana-us', 'Nirvana', ['Nirvana']],
      ['a-nirvana-uk', 'Nirvana', ['Nirvana']],
      ['a-zucchero', 'Zucchero', ['Zucchero feat. Macy Gray', 'Zucchero']],
    ]);
  });

  it('Then an artist has its own name, genres and listens, or those of its songs when the script does not know them', () => {
    const songs = [
      chosen('m1', { artistMbid: 'a1', artist: 'Dalla' }),
      chosen('m2', { artistMbid: 'a2', families: ['pop'], styles: ['dancePop'] }),
      chosen('m3', { artistMbid: 'a2', families: ['rock', 'pop'] }),
      chosen('m4', { artistMbid: 'a3', families: ['jazz'] }),
    ];
    const known = (mbid: string, change: Partial<SeedArtist> = {}): SeedArtist => ({
      mbid,
      name: 'Lucio Dalla',
      italian: true,
      families: ['pop'],
      styles: ['italoDisco'],
      listens: 700,
      rare: false,
      ...change,
    });
    const artists = { a1: known('a1'), a3: known('a3', { families: [], styles: [], listens: 5 }) };

    expect(
      assemble(input(songs, { artists, neighbours: { a1: ['a2', 'a9'] } })).map(({ songs: _, ...artist }) => artist),
    ).toEqual([
      { id: 'a1', name: 'Lucio Dalla', families: ['pop'], styles: ['italoDisco'], listens: 700, near: ['a2', 'a9'] },
      { id: 'a2', name: 'Lucio Dalla', families: ['pop', 'rock'], styles: ['dancePop'], listens: 0, near: [] },
      { id: 'a3', name: 'Lucio Dalla', families: ['jazz'], styles: [], listens: 5, near: [] },
    ]);
  });

  it('Then the year is the earlier of the first release MusicBrainz knows and the release ListenBrainz names', () => {
    const songs = [
      chosen('m1'),
      chosen('m2', { year: 1987 }),
      chosen('m3', { year: null }),
      chosen('m4'),
      chosen('m5', { year: 1962 }),
    ];
    const artists = assemble(input(songs, { years: { m1: 1974, m2: null, m5: 2020 } }));

    expect(artists.flatMap(artist => artist.songs.map(({ year }) => year))).toEqual([1974, 1987, null, 1986, 1962]);
  });

  it('Then the language is that of its words, else the one its reader says, else that of its artist’s country', () => {
    const songs = [chosen('m1'), chosen('m2'), chosen('m3'), chosen('m4', { area: 'Atlantis' })];
    const ratings = { m1: { ...RATED, l: 'it' }, m2: { ...RATED, l: 'es' } };
    const artists = assemble(input(songs, { ratings, languages: { m1: 'en' } }));

    expect(artists.flatMap(artist => artist.songs.map(({ language }) => language))).toEqual(['en', 'es', 'it', '']);
  });

  it('Then nobody sings when two say so among LRCLIB, the reader and the sound, whatever words were found', () => {
    const songs = ['m1', 'm2', 'm3', 'm4', 'm5'].map(mbid => chosen(mbid));
    const played = { ...SOUND, instrumentalness: 0.9 };
    const none = { ...RATED, l: 'none' };
    const artists = assemble(
      input(songs, {
        sound: { m1: played, m2: SOUND, m3: played, m4: SOUND, m5: played },
        lyrics: { m1: 'instrumental', m2: 'instrumental', m3: 'text', m4: 'instrumental', m5: 'missing' },
        languages: { m3: 'en' },
        ratings: { m1: RATED, m2: none, m3: none, m4: RATED, m5: RATED },
      }),
    );

    expect(artists.flatMap(artist => artist.songs.map(({ language }) => language))).toEqual([
      'none',
      'none',
      'none',
      'it',
      'it',
    ]);
  });

  it('Then each has what its reader said and its first code, or neither', () => {
    const artists = assemble(input([chosen('m1'), chosen('m2', { isrcs: [] })], { ratings: { m1: RATED } }));

    expect(artists.flatMap(artist => artist.songs.map(({ levels, known, isrc }) => [levels, known, isrc]))).toEqual([
      [RATED.v, 2, 'ITB00m1'],
      ['', 0, ''],
    ]);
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

describe('Given the songs with no sound yet', () => {
  it('Then all those of an Italian artist are looked for by title, and the first few of each of the others', () => {
    const own = (prefix: string, italian: boolean): Chosen[] =>
      Array.from({ length: ATLAS_PLAN.listened.uncoded + 3 }, (_, place) =>
        chosen(`${prefix}${place}`, { artistMbid: prefix, italian }),
      );
    const hit = chosen('hit', { artistMbid: 'us', italian: false, listens: ATLAS_PLAN.listened.others.hit });
    const songs = [...own('it', true), ...own('bachata', false), ...own('us', false), hit];
    const searched = worthSearching(songs, new Set(['bachata']));
    const of = (artist: string): typeof songs => searched.filter(({ artistMbid }) => artistMbid === artist);

    expect(of('it')).toHaveLength(ATLAS_PLAN.listened.uncoded + 3);
    expect(of('bachata')).toHaveLength(ATLAS_PLAN.listened.uncoded + 3);
    expect(of('us').map(({ mbid }) => mbid)).toEqual([
      ...Array.from({ length: ATLAS_PLAN.listened.uncoded }, (_, place) => `us${place}`),
      'hit',
    ]);
  });
});

describe("Given an artist's recordings with their listens", () => {
  /** A recording by Queen with this title and so many listens. */
  const row = (
    recording_mbid: string,
    recording_name: string,
    total_listen_count: number,
    change: Partial<TopRecordingRow> = {},
  ): TopRecordingRow => ({
    recording_mbid,
    recording_name,
    total_listen_count,
    total_user_count: total_listen_count / 10,
    artist_mbids: ['a-queen'],
    length: 200_000,
    ...change,
  });
  const queen = { mbid: 'a-queen', italian: false, rare: false };

  it('Then its songs are each song once, without guests, other versions, odd lengths, special titles or two in one', () => {
    const rows = [
      row('r1', 'Bohemian Rhapsody', 90_000),
      row('r2', 'Bohemian Rhapsody - Remastered 2011', 80_000),
      row('r3', 'Killer Queen (Live)', 70_000),
      row('r4', '[untitled]', 60_000),
      row('r5', 'Interlude', 50_000, { length: 20_000 }),
      row('r6', 'We Will Rock You / We Are the Champions', 40_000),
      row('r7', 'Another Song', 30_000, { artist_mbids: ['a-other', 'a-queen'] }),
      { recording_name: 'No id', total_listen_count: 25_000, artist_mbids: ['a-queen'] },
      { recording_mbid: 'r8', total_listen_count: 24_000, artist_mbids: ['a-queen'] },
      row('r9', 'Bohemian Rapsody', 23_000),
      row('r10', 'Under Pressure', 20_000),
    ];

    expect(mostListened(queen, rows)).toEqual([
      { mbid: 'r1', listens: 90_000, listeners: 9000 },
      { mbid: 'r10', listens: 20_000, listeners: 2000 },
    ]);
  });

  it('Then two numbers are two works, and a song already taken is not taken again', () => {
    const rows = [
      row('r1', 'Symphony No. 5', 90_000),
      row('r2', 'Symphony No. 6', 80_000),
      row('r3', 'Radio Ga Ga', 70_000),
    ];

    expect(mostListened(queen, rows, [{ titles: ['Radio Ga Ga'] }]).map(({ mbid }) => mbid)).toEqual(['r1', 'r2']);
  });

  it('Then an Italian artist gives more of them, and with fewer listens, and one of a genre with few artists still more', () => {
    const { italian, genre, others } = ATLAS_PLAN.listened;
    const rows = (listens: number): TopRecordingRow[] =>
      Array.from({ length: genre.kept + 5 }, (_, place) => row(`r${place}`, `Opus ${place} in the rain`, listens));
    const few = [row('few', 'Few listens', italian.listens)];
    const fewer = [row('fewer', 'Fewer listens', genre.listens)];

    expect([
      mostListened({ ...queen, italian: true }, rows(italian.hit - 1)).length,
      mostListened({ ...queen, rare: true }, rows(genre.hit - 1)).length,
      mostListened(queen, rows(others.hit - 1)).length,
    ]).toEqual([italian.kept, genre.kept, others.kept]);
    expect([
      mostListened({ ...queen, italian: true }, few).length,
      mostListened({ ...queen, rare: true }, fewer).length,
      mostListened({ ...queen, italian: true, rare: true }, fewer).length,
      mostListened(queen, few).length,
    ]).toEqual([1, 1, 1, 0]);
  });

  it('Then past those come its hits, up to a number, as the eighteenth song of The Beatles is known more than most', () => {
    const { italian, genre, others, most } = ATLAS_PLAN.listened;
    /** So many songs with these listens each, after `most` hits or fewer. */
    const rows = (hits: number, hit: number, listens: number): TopRecordingRow[] =>
      Array.from({ length: most + 5 }, (_, place) =>
        row(`r${place}`, `Opus ${place} in the rain`, place < hits ? hit : listens),
      );

    expect([
      mostListened(queen, rows(most + 5, others.hit, 0)).length,
      mostListened(queen, rows(others.kept + 3, others.hit, others.hit - 1)).length,
      mostListened({ ...queen, italian: true }, rows(italian.kept + 3, italian.hit, italian.hit - 1)).length,
      mostListened({ ...queen, rare: true }, rows(genre.kept + 3, genre.hit, genre.hit - 1)).length,
    ]).toEqual([most, others.kept + 3, italian.kept + 3, genre.kept + 3]);
  });

  it('Then a song with several titles has the most listens and listeners of its recordings, or none', () => {
    const rows = [
      row('r1', 'Rapsodia bohemia', 10),
      row('r2', 'Bohemian Rhapsody (Remastered)', 90, { total_user_count: 0 }),
      { recording_mbid: 'r3' },
    ];

    expect([
      heardUnderTitles(['Bohemian Rhapsody', 'Rapsodia bohemia'], rows),
      heardUnderTitles(['Killer Queen'], rows),
      heardUnderTitles([], rows),
    ]).toEqual([
      { listens: 90, listeners: 1 },
      { listens: 0, listeners: 0 },
      { listens: 0, listeners: 0 },
    ]);
  });
});
