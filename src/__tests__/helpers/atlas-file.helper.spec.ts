import { describe, expect, it } from 'vitest';

import { ATLAS_LOAD, CLOSENESS, FELT_LEVELS, MOODS, MOOD_CONFIDENCE, SOUND_LETTERS, SOUND_SHARE } from '@constants';
import { piecesFor, placesOfNames, songsOfPiece, soundLevels, soundOfLetters } from '@helpers';
import type { AtlasFilePiece, AtlasFileSongs, AtlasIndexFile, AtlasSong, AtlasWanted } from '@models';

import { FIRST_PIECE, INDEX, indexOf } from '../_atlas-file';

/** The pieces a playlist downloads, for some wishes, in order of their place. */
const taken = (index: AtlasIndexFile, wanted: Partial<AtlasWanted> = {}, closeness: readonly number[] = []): number[] =>
  piecesFor(
    index,
    placesOfNames(index),
    { genres: {}, decades: [], lyrics: [], artists: [], played: new Map(), seed: 1, ...wanted },
    closeness,
  ).sort((a, b) => a - b);

/** The songs of the first piece, with some columns changed. */
const songs = (change: Partial<AtlasFileSongs> = {}): AtlasSong[] =>
  songsOfPiece(INDEX, { ...FIRST_PIECE, songs: { ...FIRST_PIECE.songs, ...change } });

/** The seeds of many playlists, far from each other as the page draws them. */
const SEEDS = Array.from({ length: 1000 }, (_, place) => place * 7919);

/** How many pieces of 2,500 songs fill a playlist's share of the atlas. */
const ENOUGH = Math.ceil(ATLAS_LOAD.songs / 2500);

describe('Given the index of the atlas', () => {
  it('Then the artists with the same name are found together, the most listened first', () => {
    const places = placesOfNames(INDEX);

    expect(places.get('queen')).toEqual([0, 3]);
    expect(places.get('maxpezzali')).toEqual([2]);
    expect(places.get('mina')).toBeUndefined();
  });
});

describe('Given the pieces of the atlas a playlist downloads', () => {
  /** So many pieces of 2,500 songs. */
  const many = (count: number, pieceOf: (place: number) => Partial<AtlasFilePiece> = () => ({})): AtlasFilePiece[] =>
    indexOf(Array.from({ length: count }, (_, place) => pieceOf(place))).pieces.slice();

  it('Then a small atlas comes whole, and a large one only until there are enough songs', () => {
    expect(taken(indexOf(many(3)))).toEqual([0, 1, 2]);
    expect(taken(indexOf(many(60)))).toHaveLength(ENOUGH);
  });

  it('Then those with the best known artists come by turns with the others, and another playlist gets others', () => {
    const index = indexOf(many(60, place => ({ best: place < 30 })));
    const first = taken(index);

    expect(first.filter(place => place < 30)).toHaveLength(Math.ceil(ENOUGH / 2));
    expect(taken(index)).toEqual(first);
    expect(taken(index, { seed: 2 })).not.toEqual(first);
  });

  it('Then only those with many songs of a family picked are taken, at least one of each', () => {
    const index = indexOf([
      ...many(60, () => ({ f: { rock: 2500, metal: 2500 } })),
      { f: { jazz: 2500 } },
      { f: { pop: 2500 } },
    ]);
    const lists = SEEDS.map(seed => taken(index, { genres: { rock: 'all', jazz: 'all' }, seed }));

    expect(lists.every(places => places.includes(60) && !places.includes(61))).toBe(true);
    expect(lists.every(places => places.length === ENOUGH)).toBe(true);
    expect(taken(index, { genres: { jazz: 'all' } })).toEqual([60]);
    expect(taken(index, { genres: { rock: 'all', metal: 'all' } })).toHaveLength(ENOUGH);
  });

  it('Then an exact genre is looked for among the songs that have it, and a decade among those of its years', () => {
    const index = indexOf([
      ...many(60, () => ({ f: { rock: 2500 }, d: { 2000: 2500 } })),
      { f: { rock: 2500 }, s: { grunge: 2000 }, d: { 1990: 2000 } },
      { f: { rock: 2500 }, s: { grunge: 500, hardRock: 500 }, d: { 1980: 2500 } },
    ]);
    const grunge = ['genres.style.grunge'] as const;

    expect(taken(index, { genres: { rock: grunge } })).toContain(60);
    expect(taken(index, { genres: { rock: grunge } }).every(place => place >= 60)).toBe(true);
    expect(taken(index, { genres: { rock: [...grunge, 'genres.style.hardRock'] } })).toEqual([60, 61]);
    expect(taken(index, { decades: [1990] })).toEqual([60]);
    expect(taken(index, { genres: { rock: grunge }, decades: [1980] })).toEqual([61]);
    expect(taken(index, { genres: { rock: 'all' }, decades: [1980, 1990] })).toEqual([60, 61]);
  });

  it('Then one where twice the share of the songs suits has about four times the chances', () => {
    const index = indexOf(many(80, place => ({ f: { rock: place < 40 ? 2500 : 1250 } })));
    const places = SEEDS.flatMap(seed => taken(index, { genres: { rock: 'all' }, seed }));
    const whole = places.filter(place => place < 40).length;

    expect(whole / (places.length - whole)).toBeGreaterThan(3);
    expect(whole / (places.length - whole)).toBeLessThan(5);
  });

  it('Then with too few songs of the families picked, the pieces with the most of them come too', () => {
    const index = indexOf([
      { n: 300, f: { reggae: 300 } },
      { f: { reggae: 100 } },
      { f: { reggae: 400 } },
      { f: { reggae: 350 } },
      { f: { pop: 2500 } },
    ]);

    expect(taken(index, { genres: { reggae: 'all' } })).toEqual([0, 2, 3]);
  });

  it('Then those of the artists typed are taken, whatever their genres', () => {
    const artists = { n: ['Queen', 'Queen', 'Mina'], g: [0, 0, 0], p: [2, 0, 1] };
    const index = indexOf([{}, {}, { f: { rock: 2500 } }, { f: { jazz: 2500 } }], artists);

    expect(taken(index, { genres: { jazz: 'all' }, artists: ['QUEEN', 'Nobody'] })).toEqual([0, 2, 3]);
  });

  it("Then those with many artists close to the person's come more often than the others, well known or not", () => {
    // Ten artists a piece.
    const pieces = many(60, place => ({ best: place < 30 }));
    const p = Array.from({ length: 600 }, (_, place) => Math.floor(place / 10));
    const index = indexOf(pieces, { n: p.map(() => ''), g: p.map(() => 0), p });
    /** In how many of fifty playlists a piece comes, when the artists of two pieces are this close and the others are not. */
    const times = (piece: number, close: number): number =>
      Array.from({ length: 50 }, (_, seed) =>
        taken(
          index,
          { seed },
          p.map(place => ([7, 40].includes(place) ? close : 0)),
        ),
      ).filter(places => places.includes(piece)).length;

    expect(times(7, CLOSENESS.piece)).toBeLessThan(15);
    expect(times(7, 1)).toBeGreaterThan(40);
    expect(times(40, 1)).toBeGreaterThan(40);
    // Those with the best known artists have no turn of their own.
    const best = Array.from(
      { length: 200 },
      (_, seed) => taken(index, { seed }, [1]).filter(place => place < 30).length,
    );
    expect(new Set(best).size).toBeGreaterThan(2);
  });

  it('Then the same part of the close artists of each language comes, however many pieces they are in', () => {
    // Ten artists a piece: all close in two Italian pieces, two in each of ten English ones, one in a German one, and
    // none in a French one, which comes last.
    const closeInPiece = [10, 10, ...Array.from({ length: 10 }, () => 2), 1, 0];
    const languages = ['it', 'it', ...Array.from({ length: 10 }, () => 'en'), 'de', 'fr'];
    const index = indexOf(
      languages.map(language => ({ l: { [language]: 2500 } })),
      {
        n: closeInPiece.flatMap(() => Array.from({ length: 10 }, () => '')),
        g: closeInPiece.flatMap(() => Array.from({ length: 10 }, () => 0)),
        p: closeInPiece.flatMap((_, place) => Array.from({ length: 10 }, () => place)),
      },
    );
    const closeness = closeInPiece.flatMap(count => Array.from({ length: 10 }, (_, own) => (own < count ? 1 : 0)));

    for (const seed of SEEDS.slice(0, 40)) {
      const places = taken(index, { seed }, closeness);

      expect(places).toHaveLength(ENOUGH);
      expect(places.filter(place => place < 2)).toHaveLength(1);
      expect(places).not.toContain(12);
      expect(places).not.toContain(13);
    }
  });

  it('Then a piece whose close artists have many songs comes more often than one whose have few', () => {
    // Ten artists a piece, half as close as they can be in two: with 500 songs each in one, and 125 in the other.
    const pieces = many(60, place => ({ n: place === 7 ? 5000 : place === 40 ? 1250 : 2500 }));
    const p = Array.from({ length: 600 }, (_, place) => Math.floor(place / 10));
    const index = indexOf(pieces, { n: p.map(() => ''), g: p.map(() => 0), p });
    const closeness = p.map(place => ([7, 40].includes(place) ? 0.7 : 0));
    const lists = SEEDS.slice(0, 200).map(seed => taken(index, { seed }, closeness));
    const times = (piece: number): number => lists.filter(places => places.includes(piece)).length;

    expect(times(7)).toBeGreaterThan(1.5 * times(40));
  });

  it('Then those with few songs in a language picked are left out, as long as the others have enough', () => {
    const index = indexOf([
      { l: { it: 2000, en: 500 } },
      { l: { it: 100, en: 2400 } },
      { l: { it: 900, none: 1600 } },
      { l: { en: 2500 } },
    ]);

    expect(taken(index, { lyrics: ['it'] })).toEqual([0, 2]);
    expect(taken(index, { lyrics: ['none', 'es'] })).toEqual([2]);
    expect(taken(index, { lyrics: ['de'] })).toEqual([]);
  });

  it('Then with few songs in the languages picked those of other families come too, the richest first', () => {
    const few = Math.round(ATLAS_LOAD.least / 4);
    const index = indexOf([
      { n: few, f: { reggae: few }, l: { it: few } },
      { n: few, f: { pop: few }, l: { it: few } },
      { f: { rock: 2500 }, l: { it: ATLAS_LOAD.least } },
    ]);

    expect(taken(index, { genres: { reggae: 'all' }, lyrics: ['it'] })).toEqual([0, 2]);
    expect(taken(index, { genres: { rock: 'all' }, lyrics: ['it'] })).toEqual([2]);
  });
});

describe('Given the sound of a song as the atlas keeps it', () => {
  it('Then each letter is a share of its feature, and the last one the mode', () => {
    expect(soundOfLetters(`${SOUND_LETTERS[0]}${SOUND_LETTERS.at(-1)}00001`)).toMatchObject({
      valence: 0,
      energy: 1,
      mode: 1,
    });
    expect(soundOfLetters(SOUND_LETTERS.slice(0, 6) + '0').speechiness).toBeCloseTo(5 / 63);
  });

  it('Then a letter that is none of them counts nothing', () => {
    expect(soundOfLetters('??????0')).toMatchObject({ valence: 0, energy: 0, speechiness: 0, mode: 0 });
  });
});

describe('Given a piece of the atlas', () => {
  it('Then each of its songs has its artist, its genres, its decade and its language', () => {
    const [first, second, third] = songs();

    expect(first).toMatchObject({
      title: 'Gli anni',
      artist: '883',
      artistId: 'mbid-883',
      isrc: 'ITB009500001',
      confidence: 1,
      read: true,
      sad: false,
      families: ['pop'],
      styles: ['italoDisco'],
      decade: 1990,
      lyrics: 'it',
      origin: 'atlas',
    });
    expect(first?.moods).toHaveLength(MOODS.length);
    expect(second).toMatchObject({ artist: 'Max Pezzali & Nek', artistId: 'mbid-max', isrc: '' });
    expect(second?.confidence).toBeLessThan(1);
    expect(third).toMatchObject({ artist: 'Max Pezzali', decade: null, lyrics: 'none' });
  });

  it('Then a song no reader estimated has the mood of its sound, and is the least sure', () => {
    const third = songs()[2];

    expect(third).toMatchObject({ read: false, sad: false, confidence: MOOD_CONFIDENCE.sound });
    expect(third?.moods).toEqual(soundLevels(soundOfLetters(FIRST_PIECE.songs.snd.slice(14, 21))));
  });

  it('Then what listeners feel is read three digits to a level, and leads its mood', () => {
    const [low, high] = ['0000003000', '0000006000'].map(
      digits => songs({ m: digits + FIRST_PIECE.songs.m.slice(10) })[0]?.moods[6] ?? Number.NaN,
    );

    expect((high ?? 0) - (low ?? 0)).toBeCloseTo((1 - SOUND_SHARE) * (FELT_LEVELS[6]?.[1] ?? 0));
  });

  it('Then the tenth a song is in, by the people who listen to it, is a share from 0 to 1', () => {
    expect(songs({ h: '930' }).map(({ heard }) => heard)).toEqual([1, 1 / 3, 0]);
  });

  it('Then a song in another language has none of those to pick', () => {
    expect(songs({ l: '?in' })[0]?.lyrics).toBeNull();
  });

  it.each([
    ['3865111011', true],
    ['6540000000', true],
    ['1492101430', false],
    ['0043040000', false],
    ['3300000000', false],
    ['----------', false],
  ])('Then a song listeners feel as %s is a sad one: %s', (digits, sad) => {
    expect(songs({ m: digits + FIRST_PIECE.songs.m.slice(10) })[0]?.sad).toBe(sad);
  });
});
