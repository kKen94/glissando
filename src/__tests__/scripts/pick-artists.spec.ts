import { describe, expect, it } from 'vitest';

import { ATLAS_PLAN } from '@constants';

import type { ArtistSources, KnownArtist, SeedArtist } from '../../../scripts/atlas/atlas-build.model';
import {
  genresOfNeighbours,
  genresOfTags,
  heardArtists,
  namesOfStyle,
  rareArtists,
  seedArtists,
} from '../../../scripts/atlas/pick-artists';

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
      genresOfTags([{ tag: 'acid house', count: 2 }]),
      genresOfTags([{ tag: 'k-popular', count: 2 }]),
      genresOfTags([{ tag: 'christian hip-hop', count: 1 }]),
    ]).toEqual([
      { families: ['metal'], styles: [] },
      { families: ['rock', 'pop'], styles: [] },
      { families: ['electronic'], styles: [] },
      { families: [], styles: [] },
      { families: ['hiphop'], styles: [] },
    ]);
  });

  it('Then the family most people mean comes first, and a tag counts half for a family it only starts with', () => {
    const families = (tags: Readonly<Record<string, number>>): readonly string[] =>
      genresOfTags(Object.entries(tags).map(([tag, count]) => ({ tag, count }))).families;

    expect(families({ 'hip hop': 17, 'conscious hip hop': 13, 'jazz rap': 11 })).toEqual(['hiphop', 'jazz']);
    expect(families({ 'vocal jazz': 9, jazz: 7, 'singer-songwriter': 5, 'jazz pop': 3 })).toEqual([
      'jazz',
      'songwriters',
      'pop',
    ]);
    expect(families({ 'nu jazz': 4, electronic: 3 })).toEqual(['jazz', 'electronic']);
  });

  it('Then a genre has other names too, in any case of letters', () => {
    expect([
      genresOfTags([{ tag: 'cantautore', count: 5 }]),
      genresOfTags([{ tag: 'Hard Bop', count: 2 }]),
      genresOfTags([{ tag: 'hip-hop', count: 1 }]),
    ]).toEqual([
      { families: ['songwriters'], styles: ['italianSongwriters'] },
      { families: ['jazz'], styles: ['bebop'] },
      { families: ['hiphop'], styles: ['rap'] },
    ]);
    expect(namesOfStyle('genres.style.bebop')[0]).toBe('bebop');
    expect(namesOfStyle('genres.style.nobodyKnows')).toEqual([]);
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

describe('Given an artist nobody gave a genre', () => {
  const near = (
    families: SeedArtist['families'],
    styles: readonly string[] = [],
  ): Pick<SeedArtist, 'families' | 'styles'> => ({
    families,
    styles,
  });

  it('Then it takes those of at least half of its closest artists that have one', () => {
    expect(
      genresOfNeighbours([
        near(['pop'], ['dancePop']),
        near([]),
        near(['pop', 'rock'], ['dancePop']),
        near(['rock'], ['classicRock']),
        near(['pop'], ['synthpop']),
      ]),
    ).toEqual({ families: ['pop', 'rock'], styles: ['dancePop'] });
  });

  it('Then when they have little in common it takes the family most of them have, and no genre', () => {
    expect(
      genresOfNeighbours([near(['jazz']), near(['metal'], ['doom']), near(['pop']), near(['jazz']), near(['soul'])]),
    ).toEqual({ families: ['jazz'], styles: [] });
  });

  it('Then with too few of them it takes nothing', () => {
    expect(genresOfNeighbours([near(['jazz']), near([])])).toEqual({ families: [], styles: [] });
  });
});

describe('Given how much people listen to each artist', () => {
  const { italianListens, otherListens } = ATLAS_PLAN.artists;

  it('Then those listened enough stay, the Italian ones first and with far fewer listens, each list by listens', () => {
    expect(
      heardArtists(new Set(['it1', 'it2', 'it3']), {
        us1: otherListens,
        it1: italianListens,
        it2: italianListens + 1,
        it3: italianListens - 1,
        us2: otherListens + 1,
        us3: otherListens - 1,
      }),
    ).toEqual(['it2', 'it1', 'us2', 'us1']);
  });
});

describe('Given what ListenBrainz says of those artists', () => {
  /** An artist ListenBrainz knows, from this country, with this one tag. */
  const known = (area: string | null, tag = 'pop'): KnownArtist => ({
    name: `Artist from ${area ?? 'nowhere'}`,
    area,
    tags: [{ tag, count: 3 }],
  });

  /** What the script knows of some artists; nothing but what the test says. */
  const sourcesOf = (sources: Partial<ArtistSources>): ArtistSources => ({
    italian: new Set(),
    songwriters: new Set(),
    composers: new Set(),
    known: {},
    listens: {},
    neighbours: {},
    ...sources,
  });

  it('Then each has its name, its listens and the genres of its tags, in the order given', () => {
    const seeds = seedArtists(
      ['it1', 'us1', 'us2'],
      sourcesOf({
        italian: new Set(['it1']),
        known: { it1: known('Italy', 'rock'), us1: known('United States', 'dance-pop'), us2: known(null, 'jazz') },
        listens: { it1: 5000, us1: 90_000 },
      }),
    );
    const other = { italian: false, rare: false };

    expect(seeds).toEqual([
      {
        mbid: 'it1',
        name: 'Artist from Italy',
        italian: true,
        families: ['rock'],
        styles: [],
        listens: 5000,
        rare: false,
      },
      {
        ...other,
        mbid: 'us1',
        name: 'Artist from United States',
        families: ['pop'],
        styles: ['dancePop'],
        listens: 90_000,
      },
      { ...other, mbid: 'us2', name: 'Artist from nowhere', families: ['jazz'], styles: [], listens: 0 },
    ]);
  });

  it('Then an Italian of Wikidata whose MusicBrainz area is a city, or none, is Italian; one from another country is not', () => {
    const areas = {
      it1: known('Milano'),
      it2: known(null),
      fr1: known('France'),
      us1: known(null),
      it3: known('Italy'),
    };
    const seeds = seedArtists(Object.keys(areas), sourcesOf({ italian: new Set(['it1', 'it2', 'fr1']), known: areas }));

    expect(seeds.map(seed => [seed.mbid, seed.italian])).toEqual([
      ['it1', true],
      ['it2', true],
      ['fr1', false],
      ['us1', false],
      ['it3', true],
    ]);
  });

  it('Then an Italian one who writes its songs, by its tags or by Wikidata, is a songwriter too', () => {
    const artists = {
      tagged: known('Italy', 'singer-songwriter'),
      wikidata: known('Italy', 'rock'),
      noTag: known('Italy', 'italian'),
      english: known('United Kingdom', 'singer-songwriter'),
    };
    const seeds = seedArtists(
      Object.keys(artists),
      sourcesOf({ songwriters: new Set(['wikidata', 'noTag', 'english']), known: artists }),
    );

    expect(seeds.map(({ mbid, families, styles }) => [mbid, families, styles])).toEqual([
      ['tagged', ['songwriters'], ['acoustic', 'italianSongwriters']],
      ['wikidata', ['rock', 'songwriters'], ['italianSongwriters']],
      ['noTag', ['songwriters'], ['italianSongwriters']],
      ['english', ['songwriters'], ['acoustic']],
    ]);
  });

  it('Then who scores mostly TV series has their genre, which the tag of soundtracks does not give', () => {
    const artists = {
      djawadi: known('Germany', 'soundtrack'),
      kanno: known('Japan', 'jazz'),
      zimmer: known('Germany', 'soundtrack'),
    };
    const seeds = seedArtists(
      Object.keys(artists),
      sourcesOf({ composers: new Set(['djawadi', 'kanno']), known: artists }),
    );

    expect(seeds.map(({ families, styles }) => [families, styles])).toEqual([
      [['soundtracks'], ['tvSeries']],
      [['jazz', 'soundtracks'], ['tvSeries']],
      [['soundtracks'], []],
    ]);
    expect(namesOfStyle('genres.style.tvSeries')).toEqual([]);
  });

  it('Then one with no genre takes that of its neighbours, and without them stays only if it is Italian', () => {
    const seeds = seedArtists(
      ['near', 'it1', 'us1'],
      sourcesOf({
        known: {
          near: known('France', 'french'),
          it1: known('Italy', 'italian'),
          us1: known('United States', 'american'),
          n1: known(null, 'jazz'),
          n2: known(null, 'jazz'),
        },
        neighbours: { near: ['n1', 'unknown', 'n2'] },
      }),
    );

    expect(seeds.map(({ mbid, families }) => [mbid, families])).toEqual([
      ['near', ['jazz']],
      ['it1', []],
    ]);
  });

  it('Then one ListenBrainz does not know, and the names MusicBrainz gives to no artist, are left out', () => {
    const nobody = { ...known('Italy'), name: '[unknown]' };
    const various = { ...known('Italy'), name: 'Various Artists' };

    expect(seedArtists(['a', 'b', 'c', 'd'], sourcesOf({ known: { a: null, b: nobody, c: various } }))).toEqual([]);
  });

  it('Then an artist people tagged with a music about suicide or hate is left out, unless the tag was voted down', () => {
    const metal = { tag: 'black metal', count: 5 };
    const artists = {
      a: { name: 'A', area: null, tags: [metal, { tag: 'Depressive Black Metal', count: 1 }] },
      b: { name: 'B', area: null, tags: [metal, { tag: 'nsbm', count: 0 }] },
    };

    expect(seedArtists(['a', 'b'], sourcesOf({ known: artists })).map(({ name }) => name)).toEqual(['B']);
  });

  describe('When some exact genres have few artists', () => {
    const { artists: least, listens: heard } = ATLAS_PLAN.artists.genre;
    /** So many artists with this tag, the first the least listened. */
    const many = (count: number, tag: string, name = tag): [string, KnownArtist][] =>
      Array.from({ length: count }, (_, place) => [`${name}${place}`, known('Cuba', tag)]);
    const listensOf = (artists: readonly [string, KnownArtist][]): Record<string, number> =>
      Object.fromEntries(artists.map(([mbid], place) => [mbid, heard + place]));
    const already = seedArtists(
      ['s1', 's2'],
      sourcesOf({ known: { s1: known(null, 'salsa'), s2: known(null, 'salsa') } }),
    );

    it('Then the most listened ones people tagged with them come too, until each has enough', () => {
      const salsa = many(least + 5, 'salsa');
      const bebop = many(3, 'bebop');
      const added = rareArtists(
        already,
        { salsa: ['s1', ...salsa.map(([mbid]) => mbid)], bebop: bebop.map(([mbid]) => mbid) },
        sourcesOf({ known: Object.fromEntries([...salsa, ...bebop]), listens: listensOf([...salsa, ...bebop]) }),
      );
      const names = added.map(({ mbid }) => mbid);

      expect(names.filter(name => name.startsWith('salsa'))).toHaveLength(least - 2);
      expect(names).toContain(`salsa${least + 4}`);
      expect(names).not.toContain('salsa0');
      expect(names.filter(name => name.startsWith('bebop'))).toHaveLength(3);
      expect(added.every(({ rare }) => rare)).toBe(true);
    });

    it('Then one with two of those genres comes once and counts for both, and one few people listen to stays out', () => {
      const both = { name: 'Both', area: null, tags: ['salsa', 'bachata'].map(tag => ({ tag, count: 1 })) };
      const added = rareArtists(
        already,
        { salsa: ['both', 'quiet', 'pop'], bachata: ['both'] },
        sourcesOf({
          known: { both, quiet: known(null, 'salsa'), pop: known(null, 'pop') },
          listens: { both: heard, quiet: heard - 1, pop: heard },
        }),
      );

      expect(added.map(({ mbid, styles }) => [mbid, styles])).toEqual([['both', ['salsa', 'bachata']]]);
    });
  });
});
