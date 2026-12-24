import { describe, expect, it } from 'vitest';

import { CLOSENESS, HEARD_UNKNOWN, MOOD_CONFIDENCE, PATH, POOL_MIN, TASTE } from '@constants';
import {
  fitsAt,
  identitiesOf,
  luckOf,
  moodCost,
  poolOf,
  songKey,
  stopCandidates,
  targetsOf,
  trackPair,
  transition,
  unaryOf,
} from '@helpers';
import type { AtlasSong, FamilyId, GenreChoice, PathPreferences, PathRequest, PathTarget } from '@models';

import { levels, testAtlas, testSong } from '../_atlas';

const prefs = (change: Partial<PathPreferences> = {}): PathPreferences => ({
  genres: {},
  decades: new Set(),
  lyrics: new Set(),
  artists: [],
  liked: new Set(),
  avoided: new Set(),
  listenedSongs: new Set(),
  listenedArtists: new Map(),
  nearTyped: new Set(),
  close: new Map(),
  recent: [],
  ...change,
});

const request = (change: Partial<PathRequest> = {}): PathRequest => ({
  feel: levels({ sadness: 3 }),
  goal: levels({ peace: 3 }),
  size: 8,
  preferences: prefs(),
  seed: 1,
  ...change,
});

const tasteOf = (song: AtlasSong, change: Partial<PathPreferences>): number | undefined =>
  poolOf([song], prefs(change))[0]?.taste;

describe('Given the songs a playlist may take', () => {
  it('Then a song comes once, by its key and by its code, and a song changed before stays out', () => {
    const songs = [
      testSong('A', levels({ joy: 1 }), { isrc: 'X1' }),
      testSong('A', levels({ joy: 2 })),
      testSong('B', levels({ joy: 1 }), { isrc: 'X1' }),
      testSong('C', levels({ joy: 1 })),
      testSong('D', levels({ joy: 1 })),
    ];
    const pool = poolOf(songs, prefs({ avoided: new Set([songKey(songs[3] as AtlasSong)]) }));

    expect(pool.map(entry => entry.song.title)).toEqual(['A', 'D']);
  });

  it('Then another version of a song comes once, the first one, from the atlas or live, under any credit', () => {
    const original = testSong('Vampires', levels({ joy: 1 }), { artist: 'X', artistId: 'mbid-x', isrc: 'C1' });
    const remaster = testSong('Vampires - 2011 Remaster', levels({ joy: 1 }), {
      artist: 'X',
      artistId: 'mbid-x',
      isrc: 'C2',
      origin: 'live',
    });
    const featuring = testSong('Vampires (feat. Y)', levels({ joy: 1 }), {
      artist: 'X feat. Y',
      artistId: 'mbid-x',
      isrc: 'C3',
      origin: 'live',
    });
    const sun = testSong('Here Comes The Sun - Remastered 2009', levels({ joy: 1 }), {
      artist: 'The Beatles',
      isrc: 'C4',
      origin: 'live',
    });
    const sunAgain = testSong('Here Comes the Sun', levels({ joy: 1 }), { artist: 'the beatles', origin: 'live' });
    const namesake = testSong('Vampires', levels({ joy: 1 }), { artist: 'Z', artistId: 'mbid-z' });
    const pool = poolOf([original, remaster, featuring, sun, sunAgain, namesake], prefs());

    expect(pool.map(entry => entry.song)).toEqual([original, sun, namesake]);
    expect(identitiesOf(original)).toEqual(['C1', 'vampires|id:mbid-x', 'vampires|x']);
    expect(identitiesOf(testSong('?', levels({}), { artist: '!!!' }))).toEqual(['?|!!!']);
  });

  it('Then a change, a like or a recent playlist of one version counts for every version', () => {
    const original = testSong('Vampires', levels({ joy: 1 }), { artist: 'X', isrc: 'C1' });
    const remaster = testSong('Vampires - 2011 Remaster', levels({ joy: 1 }), {
      artist: 'X',
      isrc: 'C2',
      origin: 'live',
    });
    const songs = [original, remaster];

    expect(poolOf(songs, prefs({ avoided: new Set([songKey(remaster)]) }))).toEqual([]);
    expect(poolOf(songs, prefs({ liked: new Set([songKey(remaster)]) }))[0]?.taste).toBe(TASTE.liked);
    expect(poolOf(songs, prefs({ recent: [[], [songKey(remaster)]] }))[0]?.age).toBe(1);
  });

  it('Then the languages picked rule songs out, and a song of unknown language too', () => {
    const songs = [
      testSong('It', levels({ joy: 1 }), { lyrics: 'it' }),
      testSong('En', levels({ joy: 1 })),
      testSong('Unknown', levels({ joy: 1 }), { lyrics: null }),
    ];

    expect(poolOf(songs, prefs({ lyrics: new Set(['it']) })).map(entry => entry.song.title)).toEqual(['It']);
    expect(poolOf(songs, prefs())).toHaveLength(3);
  });

  it('Then the genres picked keep their songs when enough are left, and all songs otherwise', () => {
    const atlas = testAtlas();
    const jazz = poolOf(atlas, prefs({ genres: { jazz: 'all' } }));
    const rock = atlas.filter(song => song.families.includes('rock')).length;

    // 30 jazz songs and the 90 songs between two faces, in pop, are fewer than the least a pool keeps.
    expect(jazz).toHaveLength(atlas.length);
    expect(rock).toBeLessThan(POOL_MIN);
    const many = Array.from({ length: POOL_MIN }, (_, index) =>
      testSong(`Rock ${index}`, levels({ power: 2 }), { families: ['rock'], styles: ['grunge'] }),
    );
    const grunge = poolOf(
      [...many, testSong('Pop', levels({ joy: 1 }))],
      prefs({ genres: { rock: ['genres.style.grunge'] } }),
    );
    expect(grunge).toHaveLength(POOL_MIN);
  });

  it('Then the songs of the last playlists know how many playlists ago they came, and the played ones are known', () => {
    const song = testSong('Caruso', levels({ nostalgia: 3 }), { artist: 'Lucio Dalla' });
    const [entry] = poolOf(
      [song],
      prefs({ recent: [['Other'], [songKey(song)]], listenedSongs: new Set([trackPair('Caruso', 'Lucio Dalla')]) }),
    );

    expect([entry?.age, entry?.known, entry?.artist]).toEqual([1, true, 'luciodalla']);
    expect(poolOf([song], prefs())[0]?.age).toBeUndefined();
  });
});

describe('Given what the person prefers', () => {
  const song = testSong('Song', levels({ joy: 1 }), {
    artist: 'Vasco Rossi',
    families: ['rock'],
    styles: ['classicRock'],
  });

  it.each([
    ['nothing picked', {}, 0],
    ['the artist typed, even in part', { artists: ['vasco'] }, TASTE.typed],
    ['the artist typed, whatever the genre', { artists: ['vasco'], genres: { jazz: 'all' as const } }, TASTE.typed],
    ['a typed name too short to tell', { artists: ['va'] }, 0],
    ['a song liked before', { liked: new Set([songKey(song)]) }, TASTE.liked],
    ['an artist near a typed one', { nearTyped: new Set(['vascorossi']) }, TASTE.nearTyped],
    ['the closest artist to theirs', { close: new Map([[song.artistId, 1]]) }, TASTE.close],
    ['an artist half as close', { close: new Map([[song.artistId, 0.5]]) }, TASTE.close / 2],
    ['an artist none of theirs is close to', { close: new Map([['another', 1]]) }, 0],
    [
      'an artist near a typed one, and close to theirs',
      { nearTyped: new Set(['vascorossi']), close: new Map([[song.artistId, 0.8]]) },
      TASTE.close * 0.8,
    ],
    ['its family', { genres: { rock: 'all' as const } }, 0],
    ['its genre', { genres: { rock: ['genres.style.classicRock'] } }, 0],
    ['another genre of its family', { genres: { rock: ['genres.style.grunge'] } }, TASTE.otherStyle],
    ['another family', { genres: { jazz: 'all' as const } }, TASTE.otherFamily],
    ['its decade', { decades: new Set([2000] as const) }, 0],
    ['another decade', { decades: new Set([1970] as const) }, TASTE.otherDecade],
    [
      'another genre and decade, near a typed artist',
      {
        nearTyped: new Set(['vascorossi']),
        genres: { rock: ['genres.style.grunge'] },
        decades: new Set([1970] as const),
      },
      TASTE.otherStyle + TASTE.otherDecade + TASTE.nearTyped,
    ],
  ])('Then %s makes a song dearer by %d', (_, change, cost) => {
    expect(tasteOf(song, change as Partial<PathPreferences>)).toBeCloseTo(cost);
  });

  it('Then a song found live is cheaper than one of the atlas, on top of what the person prefers', () => {
    const live = { ...song, origin: 'live' as const };

    expect(tasteOf(live, {})).toBeCloseTo(TASTE.found);
    expect(tasteOf(live, { artists: ['vasco'] })).toBeCloseTo(TASTE.found + TASTE.typed);
  });

  it('Then a song many people listen to is cheaper than one few do, with one nobody counted halfway', () => {
    const [few, unknown, many] = [0, HEARD_UNKNOWN, 1].map(heard => tasteOf({ ...song, heard }, {})) as [
      number,
      number,
      number,
    ];

    expect(unknown).toBeCloseTo(0);
    expect(many - few).toBeCloseTo(TASTE.heard);
    expect(few).toBeCloseTo(-many);
  });

  it('Then a family picked whole is dearer for an artist whose main one is another, even with a genre of it', () => {
    const cost = (genres: GenreChoice, families: readonly FamilyId[], styles: readonly string[]): number | undefined =>
      tasteOf(testSong('Song', levels({ joy: 1 }), { families, styles }), { genres });

    expect(cost({ classical: 'all' }, ['classical', 'pop'], [])).toBeCloseTo(0);
    expect(cost({ classical: 'all' }, ['soundtracks', 'classical'], ['film'])).toBeCloseTo(TASTE.sideFamily);
    // A composer of film scores known for contemporary music too, as Hans Zimmer is.
    expect(cost({ classical: 'all' }, ['soundtracks', 'classical'], ['contemporary', 'film'])).toBeCloseTo(
      TASTE.sideFamily,
    );
    expect(cost({ classical: 'all', soundtracks: 'all' }, ['soundtracks', 'classical'], ['film'])).toBeCloseTo(0);
    expect(cost({ classical: ['genres.style.contemporary'] }, ['soundtracks', 'classical'], ['contemporary'])).toBe(0);
  });

  it('Then a song of no known family costs nothing for the genres, one of no known genre as much as another genre', () => {
    const unknown = testSong('Unknown', levels({ joy: 1 }), { families: [] });
    const plain = testSong('Plain', levels({ joy: 1 }), { families: ['rock'] });

    expect(tasteOf(unknown, { genres: { jazz: 'all' } })).toBe(0);
    expect(tasteOf(plain, { genres: { rock: ['genres.style.grunge'] } })).toBeCloseTo(TASTE.otherStyle);
  });

  it('Then a typed artist stays in the pool whatever the genres picked', () => {
    const rock = Array.from({ length: POOL_MIN }, (_, index) =>
      testSong(`Rock ${index}`, levels({ power: 2 }), { families: ['rock'] }),
    );
    const others = [testSong('Aida', levels({ joy: 1 })), testSong('Other', levels({ joy: 1 }))];
    const pool = poolOf([...rock, ...others], prefs({ genres: { rock: 'all' }, artists: ['Artist of Aida'] }));

    expect(pool.slice(POOL_MIN).map(entry => entry.song.title)).toEqual(['Aida']);
  });
});

describe('Given the stops of a playlist', () => {
  const pool = poolOf(testAtlas(), prefs());

  it('Then each stop has its energy, and from the second one the change from the stop before', () => {
    const targets = targetsOf(request(), pool);

    expect(targets).toHaveLength(8);
    expect(targets[0]?.step).toBeUndefined();
    expect(targets.at(-1)?.energy).toBeLessThan(targets[0]?.energy ?? 0);
    expect(targets[3]?.step?.mood).toBeGreaterThan(0);
  });

  it('Then for a list that skips some stops, the change is from the stop before it goes to', () => {
    const [every, some] = [targetsOf(request(), pool), targetsOf(request(), pool, [0, 4, 7])];
    const change = (from: number, to: number): number => (every[to]?.energy ?? 0) - (every[from]?.energy ?? 0);

    expect(some[0]?.step).toBeUndefined();
    expect(some[4]?.step?.energy).toBeCloseTo(change(0, 4), 10);
    expect(some[7]?.step?.energy).toBeCloseTo(change(4, 7), 10);
    expect(some[4]?.step?.mood).toBeGreaterThan(every[4]?.step?.mood ?? 0);
  });

  it('Then a song costs its distance from the stop, and more when its mood is unsure', () => {
    const [target] = targetsOf(request(), pool);
    // A lot of sadness looks for 2.3.
    const sure = poolOf([testSong('Sad', levels({ sadness: 2.3 }))], prefs())[0];
    const unsure = poolOf([testSong('Sad', levels({ sadness: 2.3 }), { confidence: 0.4 })], prefs())[0];

    expect(sure && target ? moodCost(sure, target) : -1).toBeCloseTo(0);
    expect(unsure && target ? moodCost(unsure, target) : -1).toBeCloseTo(PATH.doubt.other * 0.6);
  });

  it('Then a song a reader knew wins over one known from its sound, when its face is one level off and not two', () => {
    const [target] = targetsOf(request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }) }), pool);
    // How much a song costs whose peace is this far from the one the stop looks for.
    const cost = (off: number, change: Partial<AtlasSong> = {}): number => {
      const peace = Math.max(...(target?.levels ?? [])) - off;
      const [entry] = poolOf([testSong('Calm', levels({ peace }), change)], prefs());
      return entry && target ? moodCost(entry, target) : Number.NaN;
    };
    const heard = cost(0, { read: false, confidence: MOOD_CONFIDENCE.sound });
    const found = cost(0, { read: false, confidence: MOOD_CONFIDENCE.sound, origin: 'live' });

    expect(cost(1)).toBeLessThan(heard);
    expect(cost(2)).toBeGreaterThan(heard);
    // One found live has a place among the songs that were read: it wins when they are half a level off.
    expect(found).toBeGreaterThan(cost(0));
    expect(found).toBeLessThan(cost(0.5));
    expect(cost(0, { confidence: MOOD_CONFIDENCE.felt[0] })).toBeLessThan(heard);
  });

  it.each([
    ['an artist nobody named', {}, PATH.doubt.other],
    ['an artist the person typed', { artists: ['vasco'] }, PATH.doubt.asked],
    ['a song they liked', { liked: new Set(['Alba']) }, PATH.doubt.asked],
    ['an artist near a typed one', { nearTyped: new Set(['vascorossi']) }, PATH.doubt.near],
    ['an artist close to theirs', { close: new Map([['mbid-vasco', CLOSENESS.piece]]) }, PATH.doubt.near],
    ['an artist far from theirs', { close: new Map([['mbid-vasco', CLOSENESS.piece - 0.01]]) }, PATH.doubt.other],
  ])('Then the doubt on the mood of %s counts as much as the person asked for it', (_, change, share) => {
    const unread = testSong('Alba', levels({ joy: 1 }), {
      artist: 'Vasco Rossi',
      artistId: 'mbid-vasco',
      read: false,
      confidence: MOOD_CONFIDENCE.sound,
    });
    // A like is kept by the key of the song.
    const liked = 'liked' in change ? { liked: new Set([songKey(unread)]) } : change;

    expect(poolOf([unread], prefs(liked))[0]?.doubt).toBeCloseTo(share * (1 - MOOD_CONFIDENCE.sound));
  });

  it('Then a stop is free of sad songs when it is calm or joyful, and its sadness under the least one picks', () => {
    const glide = targetsOf(request({ feel: levels({ sadness: 3 }), goal: levels({ joy: 3 }), size: 7 }), pool);
    const free = (feel: Record<string, number>): boolean[] =>
      targetsOf(request({ feel: levels(feel), goal: levels(feel), size: 1 }), pool).map(target => target.sadFree);

    // Sadness 2.3, 1.84, 1.38, 0.92, 0.46, then joy 2.3.
    expect(glide.map(target => target.sadFree)).toEqual([false, false, false, false, true, true, true]);
    expect([
      free({ nostalgia: 3 }),
      free({ peace: 2, tension: 1 }),
      free({ tension: 3 }),
      free({ down: 1, joy: 3 }),
      free({}),
    ]).toEqual([[true], [true], [false], [false], [false]]);
  });

  it('Then a song that leads with a face its stop has not costs more, by how much it leads, and still more a whole level on', () => {
    expect.assertions(2);
    const arrival = request({ feel: levels({ tension: 2 }), goal: levels({ peace: 2, power: 2 }) });
    const target = targetsOf(arrival, pool)[7] as PathTarget;
    const extra = (moods: readonly number[]): number =>
      poolOf([testSong('One', moods)], prefs())
        .map(entry => unaryOf(arrival)(entry, target, 7) - moodCost(entry, target))
        .reduce((sum, cost) => sum + cost);
    const power = extra(levels({ power: 2, peace: 0.5 }));

    expect(extra(levels({ tenderness: 2, power: 1.5 })) - power).toBeCloseTo(PATH.foreign / 2);
    expect(extra(levels({ tenderness: 2.5, power: 1.5 })) - power).toBeCloseTo(PATH.foreign + PATH.misses);
  });

  it('Then the genre picked comes first while its songs suit the stop, and a near song of another genre when they miss it', () => {
    expect.assertions(1);
    const latin = (title: string, moods: readonly number[], style: string): AtlasSong =>
      testSong(title, moods, { families: ['latin'], styles: [style] });
    const songs = poolOf(
      [
        latin('Bachata, near', levels({ tension: 1.6, power: 0.5 }), 'bachata'),
        latin('Salsa, on it', levels({ tension: 2 }), 'salsa'),
        latin('Bachata, far', levels({ joy: 1.5, tension: 1 }), 'bachata'),
      ],
      prefs({ genres: { latin: ['genres.style.bachata'] } }),
    );
    const tense = request({ feel: levels({ tension: 2 }), goal: levels({ peace: 2 }) });
    const [target] = targetsOf(tense, pool);
    const cost = (entry: (typeof songs)[number]): number =>
      unaryOf(tense)(entry, target as PathTarget, 0) - PATH.luck * luckOf(tense.seed, entry.key);

    expect([...songs].sort((x, y) => cost(x) - cost(y)).map(({ song }) => song.title)).toEqual([
      'Bachata, near',
      'Salsa, on it',
      'Bachata, far',
    ]);
  });

  it('Then a known song costs less, more so at the ends, and a recent one costs more', () => {
    const song = testSong('Calm', levels({ peace: 3 }));
    const known = poolOf([song], prefs({ listenedSongs: new Set([trackPair('Calm', song.artist)]) }))[0];
    const recent = poolOf([song], prefs({ recent: [[songKey(song)]] }))[0];
    const old = poolOf([song], prefs({ recent: [...PATH.recent.map(() => []), [songKey(song)]] }))[0];
    const plain = poolOf([song], prefs())[0];
    const targets = targetsOf(request(), pool);
    const at = (entry: typeof plain, stop: number): number =>
      entry === undefined ? Number.NaN : unaryOf({ ...request(), seed: 5 })(entry, targets[stop] as PathTarget, stop);

    expect(at(plain, 7) - at(known, 7)).toBeCloseTo(PATH.knownAtEnds);
    expect(at(plain, 4) - at(known, 4)).toBeCloseTo(PATH.known);
    expect(at(recent, 4) - at(plain, 4)).toBeCloseTo(PATH.recent[0] ?? 0);
    expect(at(old, 4)).toBeCloseTo(at(plain, 4));
  });
});

describe('Given the songs worth trying at a stop', () => {
  const pool = poolOf(testAtlas(), prefs());
  const targets = targetsOf(request(), pool);
  const unary = unaryOf(request());

  it('Then they are near its mood, the cheapest first, and none breaks the guard of the end', () => {
    const last = stopCandidates(request(), pool, targets[7] as PathTarget, 7, unary, 5);

    expect(last).toHaveLength(5);
    expect(last.every(candidate => !candidate.approximate)).toBe(true);
    expect(last.map(candidate => candidate.cost)).toEqual(
      [...last.map(candidate => candidate.cost)].sort((a, b) => a - b),
    );
    expect(last.every(candidate => (pool[candidate.index]?.song.moods[1] ?? 0) === 0)).toBe(true);
  });

  it('Then with few songs within the gate the wider one, then the nearest ones, marked as approximate', () => {
    // Sadness 3 is 0 from the stop, sadness 1 with joy or wonder 2.5 about 0.84, power 3 about 1.16.
    const few = poolOf(
      [
        testSong('Near', levels({ sadness: 3 })),
        testSong('Wide joy', levels({ sadness: 1, joy: 2.5 })),
        testSong('Wide wonder', levels({ sadness: 1, wonder: 2.5 })),
        testSong('Far', levels({ power: 3 })),
      ],
      prefs(),
    );
    const sad: PathTarget = {
      levels: levels({ sadness: 3 }),
      energy: 0.3,
      step: undefined,
      sadFree: false,
    };
    const middle = stopCandidates(request(), few, sad, 3, unary, 9);

    expect(middle.map(candidate => [few[candidate.index]?.song.title, candidate.approximate]).sort()).toEqual([
      ['Near', false],
      ['Wide joy', true],
      ['Wide wonder', true],
    ]);
    const lone = poolOf([testSong('Far', levels({ power: 3 }))], prefs());
    const forced = stopCandidates(request(), lone, targetsOf(request(), lone)[0] as PathTarget, 0, unary, 9);
    expect(forced).toEqual([expect.objectContaining({ index: 0, approximate: true })]);
  });

  it('Then, asked for every song, they are all the songs that fit the stop, however far, the nearest first', () => {
    // At the start, a song that leads with another face comes once the lists may have taken those that lead with peace.
    const near = [0, 1, 2].map(variant => testSong(`Peace ${variant}`, levels({ peace: 3 })));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }) });
    const few = poolOf(
      [...near, testSong('Joy', levels({ joy: 2 })), testSong('Sad', levels({ sadness: 3 }))],
      prefs(),
    );
    const [first] = targetsOf(calm, few);
    const titles = (every: boolean, taken = 0): (string | undefined)[] =>
      stopCandidates(calm, few, first as PathTarget, 0, unaryOf(calm), 9, every, taken).map(
        candidate => few[candidate.index]?.song.title,
      );

    expect(titles(false).sort()).toEqual(['Peace 0', 'Peace 1', 'Peace 2']);
    expect(titles(true).sort()).toEqual(['Peace 0', 'Peace 1', 'Peace 2']);
    // The sad song does not fit the start of a calm path.
    expect(titles(true, 1).slice(3)).toEqual(['Joy']);
  });

  it('Then at the start and near the arrival they lead with a face picked for that end, while three songs do', () => {
    const arrival = request({ feel: levels({ tension: 2 }), goal: levels({ peace: 2, power: 2 }) });
    // A love song with power is within the wider gate of peace and power, and leads with tenderness.
    const loves = [0, 1].map(variant => testSong(`Love ${variant}`, levels({ tenderness: 2.4, power: 2 })));
    const powers = [0, 1, 2].map(variant => testSong(`Power ${variant}`, levels({ power: 2, peace: 0.5 })));
    const titles = (songs: readonly AtlasSong[], stop: number): (string | undefined)[] => {
      const few = poolOf(songs, prefs());
      const target = targetsOf(arrival, few)[stop] as PathTarget;
      return stopCandidates(arrival, few, target, stop, unaryOf(arrival), 9)
        .map(candidate => few[candidate.index]?.song.title)
        .sort();
    };
    const tense = [0, 1, 2].map(variant => testSong(`Tense ${variant}`, levels({ tension: 2 })));
    const sadder = testSong('Sadder', levels({ sadness: 2.4, tension: 2 }));

    expect(titles([...loves, ...powers], 7)).toEqual(['Power 0', 'Power 1', 'Power 2']);
    expect(titles([...loves, ...powers.slice(1)], 7)).toEqual(['Love 0', 'Love 1', 'Power 1', 'Power 2']);
    expect(titles([sadder, ...tense], 0)).toEqual(['Tense 0', 'Tense 1', 'Tense 2']);
    expect(titles([sadder, ...tense.slice(1)], 0)).toEqual(['Sadder', 'Tense 1', 'Tense 2']);
  });

  it('Then where two faces share an end, a song with one of them is near enough, and both faces are there', () => {
    // Strong songs are about 0.42 from peace and power, and calm ones about 0.79: beyond the gate, within the wider one.
    const calm = levels({ peace: 1.5, tenderness: 1.4, nostalgia: 1.4 });
    const both = poolOf(
      [
        ...Array.from({ length: 5 }, (_, variant) => testSong(`Strong ${variant}`, levels({ power: 2, peace: 1 }))),
        testSong('Calm 0', calm),
        testSong('Calm 1', calm),
      ],
      prefs(),
    );
    const asked = request({ feel: levels({ tension: 2 }), goal: levels({ peace: 3, power: 3 }) });
    const last = targetsOf(asked, both)[7] as PathTarget;
    const tried = stopCandidates(asked, both, last, 7, unaryOf(asked), 4).map(({ index }) => both[index]?.song.title);

    expect(both.filter(entry => moodCost(entry, last) > PATH.gate).map(entry => entry.song.title)).toEqual([
      'Calm 0',
      'Calm 1',
    ]);
    expect(tried.filter(title => title?.startsWith('Calm'))).toHaveLength(2);
    expect(tried).toHaveLength(4);
  });

  it('Then a song listeners feel as sad is never one of a calm or joyful stop, not even the last one', () => {
    const joyful = request({ feel: levels({ joy: 3 }), goal: levels({ joy: 3 }) });
    const someone = poolOf([testSong('Someone Like You', levels({ joy: 3 }), { sad: true })], prefs());
    const [stop] = targetsOf(joyful, someone);
    const torn = request({ feel: levels({ sadness: 2, joy: 2 }), goal: levels({ sadness: 2, joy: 2 }) });

    expect(stop?.sadFree).toBe(true);
    expect(stopCandidates(joyful, someone, stop as PathTarget, 3, unaryOf(joyful), 9)).toEqual([]);
    expect(stopCandidates(joyful, someone, stop as PathTarget, 3, unaryOf(joyful), 9, true)).toEqual([]);
    expect(stopCandidates(torn, someone, targetsOf(torn, someone)[3] as PathTarget, 3, unaryOf(torn), 9)).toHaveLength(
      1,
    );
  });
});

describe('Given two songs in a row', () => {
  const pool = poolOf(
    [testSong('Calm', levels({ peace: 3 }), { energy: 0.1 }), testSong('Loud', levels({ power: 3 }), { energy: 0.95 })],
    prefs(),
  );
  const [calm, loud] = pool;
  const target: PathTarget = {
    levels: levels({ peace: 3 }),
    energy: 0.1,
    step: { energy: 0, mood: 0.1 },
    sadFree: true,
  };

  it('Then the first song, or a stop with no step, costs no move', () => {
    expect(loud ? transition(undefined, loud, target, true) : -1).toBe(0);
    expect(calm && loud ? transition(calm, loud, { ...target, step: undefined }, true) : -1).toBe(0);
  });

  it('Then a jump in energy or in mood far beyond the step is refused, and costs a lot when allowed', () => {
    expect(calm && loud ? transition(calm, loud, target, true) : -1).toBe(Number.POSITIVE_INFINITY);
    const moodOnly = poolOf([testSong('Sad', levels({ sadness: 3 }), { energy: 0.1 })], prefs())[0];
    expect(calm && moodOnly ? transition(calm, moodOnly, target, true) : -1).toBe(Number.POSITIVE_INFINITY);
    expect(calm && loud ? transition(calm, loud, target, false) : -1).toBeGreaterThan(1);
    expect(calm ? transition(calm, calm, target, true) : -1).toBe(0);
  });
});

describe('Given a place of a list to fill', () => {
  const songs = [
    testSong('A1', levels({ joy: 1 }), { artist: 'A', isrc: 'C1' }),
    testSong('A2', levels({ joy: 1 }), { artist: 'A' }),
    testSong('B', levels({ joy: 1 }), { isrc: 'C2' }),
    testSong('K1', levels({ joy: 1 })),
    testSong('K2', levels({ joy: 1 })),
    testSong('Bachata', levels({ joy: 1 }), { artist: 'Toby Love', artistId: 'mbid-toby' }),
    testSong('Duet', levels({ joy: 1 }), { artist: 'Toby Love feat. Del Blokke', artistId: 'mbid-toby' }),
    testSong('Solo', levels({ joy: 1 }), { artist: 'Toby Love' }),
    testSong('Other Toby', levels({ joy: 1 }), { artist: 'Toby Lover', artistId: 'mbid-other' }),
  ];
  const listened = prefs({ listenedSongs: new Set(['k1|artistofk1', 'k2|artistofk2']) });
  // One pool keeps a song once by its code: a second pool brings it again.
  const pool = [
    ...poolOf(songs, listened),
    ...poolOf([testSong('B again', levels({ joy: 1 }), { isrc: 'C2', artist: 'Other' })], listened),
  ];
  const at = (title: string): number => pool.findIndex(entry => entry.song.title === title);

  it('Then a song is never taken twice, by place or by code', () => {
    expect(fitsAt(pool, [at('A1')], 1, at('A1'), 20)).toBe(false);
    expect(fitsAt(pool, [at('B')], 1, at('B again'), 20)).toBe(false);
    expect(fitsAt(pool, [at('A1')], 0, at('A1'), 20)).toBe(true);
    expect(fitsAt(pool, [-1], 1, at('B'), 20)).toBe(true);
    expect(fitsAt(pool, [], 0, 99, 20)).toBe(false);
  });

  it('Then a title comes once, whoever plays it: the list never has a song and its cover', () => {
    const covers = poolOf(
      [
        testSong('Bold as Love', levels({ joy: 1 })),
        testSong('Bold As Love (Live)', levels({ joy: 1 }), { artist: 'Another' }),
        testSong('Bold', levels({ joy: 1 })),
      ],
      prefs(),
    );

    expect(covers).toHaveLength(3);
    expect(fitsAt(covers, [0, -1, -1, -1], 4, 1, 20)).toBe(false);
    expect(fitsAt(covers, [0, -1, -1, -1], 4, 2, 20)).toBe(true);
  });

  it('Then an artist comes back only after three places, and once every ten songs', () => {
    expect(fitsAt(pool, [at('A1'), at('B')], 2, at('A2'), 20)).toBe(false);
    expect(fitsAt(pool, [at('A1'), -1, -1, -1, -1], 5, at('A2'), 20)).toBe(true);
    expect(fitsAt(pool, [at('A1'), -1, -1, -1, -1], 5, at('A2'), 10)).toBe(false);
  });

  it('Then an artist is one artist under any credit, by its MusicBrainz id, or by its name when the id is unknown', () => {
    expect(fitsAt(pool, [at('Bachata')], 1, at('Duet'), 20)).toBe(false);
    expect(fitsAt(pool, [at('Bachata'), -1, -1, -1], 4, at('Duet'), 10)).toBe(false);
    expect(fitsAt(pool, [at('Bachata'), -1, -1, -1], 4, at('Duet'), 20)).toBe(true);
    expect(fitsAt(pool, [at('Duet')], 1, at('Solo'), 20)).toBe(true);
    expect(fitsAt(pool, [at('Bachata')], 1, at('Solo'), 20)).toBe(false);
    expect(fitsAt(pool, [at('Bachata')], 1, at('Other Toby'), 20)).toBe(true);
  });

  it('Then known songs are a fifth of the list at most', () => {
    expect(fitsAt(pool, [at('K1')], 1, at('K2'), 5)).toBe(false);
    expect(fitsAt(pool, [at('K1')], 1, at('K2'), 10)).toBe(true);
  });

  it('Then songs by the artists they play are about a third of the list at most, but those by a typed artist', () => {
    const songsOfTheirs = ['P1', 'P2'].map(title => testSong(title, levels({ joy: 1 })));
    const listenedArtists = new Map([
      ['artistofp1', 1],
      ['artistofp2', 1],
    ]);
    const takesBoth = (size: number, artists: readonly string[] = []): boolean =>
      fitsAt(poolOf(songsOfTheirs, prefs({ listenedArtists, artists })), [0], 1, 1, size);

    expect(takesBoth(5)).toBe(false);
    expect(takesBoth(6)).toBe(true);
    expect(takesBoth(5, ['Artist of P2'])).toBe(true);
  });

  it('Then songs found live are a fifth of the list at most, but those by a typed artist, or with no atlas', () => {
    const live = ['L1', 'L2'].map(title => testSong(title, levels({ joy: 1 }), { origin: 'live' }));
    const takesBoth = (songs: readonly AtlasSong[], size: number, artists: readonly string[] = []): boolean => {
      const own = poolOf(songs, prefs({ artists }));
      const place = (title: string): number => own.findIndex(entry => entry.song.title === title);
      return fitsAt(own, [place('L1')], 1, place('L2'), size);
    };
    const withAtlas = [testSong('A', levels({ joy: 1 })), ...live];

    expect(takesBoth(withAtlas, 5)).toBe(false);
    expect(takesBoth(withAtlas, 10)).toBe(true);
    expect(takesBoth(withAtlas, 5, ['Artist of L2'])).toBe(true);
    expect(takesBoth(live, 5)).toBe(true);
  });
});
