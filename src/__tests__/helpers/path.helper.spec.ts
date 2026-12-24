import { describe, expect, it } from 'vitest';

import { MOODS, PATH, UNPLEASANT_FACES } from '@constants';
import {
  fitsEnd,
  moodDistance,
  pathStops,
  planPath,
  poolOf,
  replacementFor,
  shownFace,
  smoothLevels,
  songKey,
  targetsOf,
  trackPair,
} from '@helpers';
import type { AtlasSong, PathPreferences, PathRequest, PathStop } from '@models';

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
  size: 12,
  preferences: prefs(),
  seed: 1,
  ...change,
});

const ATLAS = testAtlas();
const unpleasant = (song: AtlasSong): number =>
  UNPLEASANT_FACES.reduce((sum, face) => sum + (song.moods[face] ?? 0), 0);
const step = (a: AtlasSong, b: AtlasSong): number => moodDistance(smoothLevels(a.moods), smoothLevels(b.moods));
/** A list as the planner gives it: each song at the stop of its place. */
const planned = (songs: readonly AtlasSong[]): PathStop[] =>
  songs.map((song, stop) => ({ song, approximate: false, stop }));

describe('Given a request for a playlist', () => {
  it('Then it starts from the mood felt, ends in the mood wanted, and moves by small steps', () => {
    const stops = planPath(request(), ATLAS);
    const songs = stops.map(stop => stop.song);
    const targets = targetsOf(request(), poolOf(ATLAS, prefs()));
    // The cap the planner keeps to from a song to the next.
    const cap = (stop: PathStop): number => Math.max(PATH.moodCap, 2 * (targets[stop.stop]?.step?.mood ?? 0));

    expect(songs).toHaveLength(12);
    expect(unpleasant(songs[0] as AtlasSong)).toBeGreaterThan(0);
    expect(songs.slice(-3).every(song => unpleasant(song) === 0)).toBe(true);
    expect(songs.at(-1)?.moods[4]).toBeGreaterThan(0);
    expect(
      stops.slice(1).filter((stop, place) => step((stops[place] as PathStop).song, stop.song) > cap(stop)),
    ).toEqual([]);
    // A jump from sadness 3 straight to joy 3 would break the cap.
    expect(step(testSong('Sad', levels({ sadness: 3 })), testSong('Joy', levels({ joy: 3 })))).toBeGreaterThan(
      cap(stops[1] as PathStop),
    );
    expect(stops.every(stop => !stop.approximate)).toBe(true);
  });

  it('Then the same request gives the same playlist, and another seed may give another', () => {
    const first = planPath(request(), ATLAS).map(stop => songKey(stop.song));

    expect(planPath(request(), ATLAS).map(stop => songKey(stop.song))).toEqual(first);
    const seeds = [2, 3, 4, 5, 6].map(seed =>
      planPath(request({ seed }), ATLAS)
        .map(stop => songKey(stop.song))
        .join(),
    );
    expect(seeds.some(list => list !== first.join())).toBe(true);
  });

  it('Then no song comes twice, and the known songs are a fifth of the list at most', () => {
    const known = ATLAS.filter(song => song.moods[4] !== 0 || song.moods[1] !== 0);
    const stops = planPath(
      request({
        preferences: prefs({ listenedSongs: new Set(known.map(song => trackPair(song.title, song.artist))) }),
      }),
      ATLAS,
    );
    const keys = stops.map(stop => songKey(stop.song));

    expect(new Set(keys).size).toBe(keys.length);
    expect(stops.filter(stop => known.includes(stop.song)).length).toBeLessThanOrEqual(
      Math.floor(PATH.knownShare * 12),
    );
  });

  it('Then two versions of one song never both come, from the atlas and live, or from two live recordings', () => {
    const artist = 'The Vampires';
    const original = testSong('Vampires', levels({ peace: 3 }), { artist, artistId: 'mbid-v', isrc: 'GBV000000001' });
    const remaster = testSong('Vampires - 2011 Remaster', levels({ peace: 3 }), {
      artist,
      artistId: 'mbid-v',
      isrc: 'GBV000000002',
      origin: 'live',
    });
    const edit = testSong('Vampires (Radio Edit)', levels({ peace: 3 }), {
      artist: `${artist} feat. Someone`,
      artistId: 'mbid-v',
      isrc: 'GBV000000003',
      origin: 'live',
    });
    const calm = request({
      feel: levels({ peace: 3 }),
      goal: levels({ peace: 3 }),
      size: 20,
      preferences: prefs({ artists: [artist] }),
    });

    for (const versions of [
      [original, remaster, edit],
      [remaster, edit],
    ]) {
      const titles = planPath(calm, [...ATLAS, ...versions]).map(stop => stop.song.title);
      expect(titles.filter(title => title.startsWith('Vampires'))).toHaveLength(1);
    }
  });

  it('Then with fewer songs than places each song comes once, and a stop no song can fill is left out', () => {
    const few = [
      testSong('A', levels({ sadness: 3 })),
      testSong('B', levels({ peace: 2 })),
      testSong('C', levels({ peace: 3 })),
    ];

    expect(planPath(request({ size: 8 }), few).map(stop => stop.song.title)).toEqual(['A', 'B', 'C']);
    expect(planPath(request(), [])).toEqual([]);
    expect(planPath(request({ size: 0 }), few)).toEqual([]);
  });

  it('Then a stop whose near songs are all taken gets the nearest song left, marked as approximate', () => {
    const peace = [0, 1, 2].map(variant => testSong(`Peace ${variant}`, levels({ peace: 3 })));
    const joy = Array.from({ length: 10 }, (_, variant) => testSong(`Joy ${variant}`, levels({ joy: 2 })));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }), size: 8 });
    const stops = planPath(calm, [...peace, ...joy]);

    expect(stops.map(stop => stop.stop)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(
      stops
        .filter(stop => !stop.approximate)
        .map(stop => stop.song.title)
        .sort(),
    ).toEqual(peace.map(song => song.title));
    // More songs near the stops never make a shorter list.
    expect(planPath(calm, [...peace.slice(0, 2), ...joy])).toHaveLength(8);
    expect(replacementFor(calm, [...peace, ...joy], stops, 0)).toMatchObject({ approximate: true, stop: 0 });
  });

  it('Then no stop stays empty while a song that suits it can take it, however many nearer ones cannot', () => {
    // An artist has one song of eight: past the first, none of these seventy may come, and they are the nearest ones.
    const same = Array.from({ length: PATH.candidates + 10 }, (_, variant) =>
      testSong(`Same ${variant}`, levels({ peace: 2 }), { artist: 'Same' }),
    );
    const others = (moods: readonly number[]): AtlasSong[] =>
      Array.from({ length: 7 }, (_, variant) => testSong(`Other ${variant}`, moods));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }), size: 8 });

    // The second ones suit peace and lead with tenderness: they come where no song that leads with peace can.
    for (const moods of [levels({ peace: 3 }), levels({ tenderness: 3, peace: 2.2 })]) {
      const list = planPath(calm, [...same, ...others(moods)]);

      expect(list.map(stop => stop.stop)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      expect(list.filter(stop => stop.song.artist === 'Same')).toHaveLength(1);
      expect(list.some(stop => stop.approximate)).toBe(false);
    }
    // A song with nothing of the stop does not take it: the list is shorter, and its one song is at the arrival.
    const none = planPath(calm, [...same, ...others(levels({ joy: 3 }))]);
    expect(none.map(stop => [stop.song.artist, stop.stop])).toEqual([['Same', 7]]);
  });

  it('Then the few songs that can still come go where the way is emptiest', () => {
    const same = Array.from({ length: PATH.candidates + 10 }, (_, variant) =>
      testSong(`Same ${variant}`, levels({ peace: 2 }), { artist: 'Same' }),
    );
    const others = [0, 1].map(variant => testSong(`Other ${variant}`, levels({ peace: 3 })));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }), size: 8 });

    // One song of the artist at the arrival; then the farthest stop from it, and the middle of the way.
    expect(planPath(calm, [...same, ...others]).map(stop => [stop.stop, stop.song.title.replace(/ \d+$/, '')])).toEqual(
      [
        [0, 'Other'],
        [3, 'Other'],
        [7, 'Same'],
      ],
    );
  });

  it('Then with fewer songs than stops, the songs go along the whole way, from the start to the arrival', () => {
    const peace = [0, 1, 2].map(variant => testSong(`Peace ${variant}`, levels({ peace: 3 })));
    const joy = [0, 1].map(variant => testSong(`Joy ${variant}`, levels({ joy: 3 })));
    const stops = planPath(request({ feel: levels({ peace: 3 }), goal: levels({ joy: 3 }), size: 8 }), [
      ...peace,
      ...joy,
    ]);

    expect(stops.map(stop => [stop.stop, stop.song.title.replace(/ \d$/, ''), stop.approximate])).toEqual([
      [0, 'Peace', false],
      [2, 'Peace', false],
      [4, 'Peace', false],
      [5, 'Joy', false],
      [7, 'Joy', false],
    ]);
  });

  it('Then a list with fewer songs than stops leaves out those that suit none of them', () => {
    const peace = [0, 1, 2].map(variant => testSong(`Peace ${variant}`, levels({ peace: 3 })));
    const joy = [0, 1, 2].map(variant => testSong(`Joy ${variant}`, levels({ joy: 3 })));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }), size: 8 });

    expect(planPath(calm, [...peace, ...joy]).map(stop => [stop.stop, stop.song.title.replace(/ \d$/, '')])).toEqual([
      [0, 'Peace'],
      [4, 'Peace'],
      [7, 'Peace'],
    ]);
  });

  it('Then a list that comes to the first of the last stops has arrived, and skips none before it', () => {
    const peace = Array.from({ length: 7 }, (_, variant) => testSong(`Peace ${variant}`, levels({ peace: 3 })));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }), size: 8 });

    expect(planPath(calm, peace).map(stop => stop.stop)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('Then from a stop to a far one the energy may change as much as the way does between them', () => {
    const sad = testSong('Sad', levels({ sadness: 3 }), { energy: 0.3 });
    // One song of this artist may come: a loud one, as joy is here, or the quiet one, as the song before it.
    const joy = [0.8, 0.8, 0.8, 0.3].map(energy =>
      testSong(energy === 0.3 ? 'Quiet' : `Loud ${energy}`, levels({ joy: 3 }), { artist: 'Same', energy }),
    );
    const way = request({ goal: levels({ joy: 3 }), size: 8 });
    const list = planPath(way, [sad, ...joy]);

    expect(list.map(stop => [stop.stop, stop.song.title])).toEqual([
      [0, 'Sad'],
      [7, 'Loud 0.8'],
    ]);
    // Changed, the song at the arrival gives way to one as loud.
    const loud = [0, 1, 2].map(variant => testSong(`Loud too ${variant}`, levels({ joy: 3 }), { energy: 0.8 }));
    const quiet = testSong('Quiet too', levels({ joy: 3 }), { energy: 0.3 });
    expect(replacementFor(way, [sad, ...joy, ...loud, quiet], list, 1)?.song.title).toMatch(/^Loud too/);
  });

  it('Then a list no song can end goes as far as it can, with every song that suits the way', () => {
    // Songs listeners feel as sad: the joyful stops take none of them.
    const sad = Array.from({ length: 8 }, (_, variant) =>
      testSong(`Sad ${variant}`, levels({ sadness: 2, joy: 1 }), { sad: true }),
    );
    const stops = planPath(request({ feel: levels({ sadness: 3 }), goal: levels({ joy: 3 }), size: 8 }), sad);
    const sadFree = targetsOf(request({ goal: levels({ joy: 3 }), size: 8 }), poolOf(sad, prefs())).findIndex(
      target => target.sadFree,
    );

    expect(sadFree).toBeGreaterThan(1);
    expect(stops.map(stop => stop.stop)).toEqual(Array.from({ length: sadFree }, (_, stop) => stop));
  });

  it('Then songs far apart in energy still make a list, when no gentler step is left', () => {
    const jumps = [
      testSong('Quiet sad', levels({ sadness: 3 }), { energy: 0.05 }),
      testSong('Loud calm', levels({ peace: 3 }), { energy: 0.95 }),
    ];

    expect(planPath(request({ size: 2 }), jumps).map(stop => stop.song.title)).toEqual(['Quiet sad', 'Loud calm']);
  });

  it('Then a song farther than the gates is taken when nothing nearer is left, and marked as approximate', () => {
    const stops = planPath(request({ size: 2 }), [
      testSong('Sad', levels({ sadness: 3 })),
      testSong('Loud', levels({ power: 3 })),
    ]);

    expect(stops.map(stop => [stop.song.title, stop.approximate, stop.stop])).toEqual([
      ['Sad', false, 0],
      ['Loud', true, 1],
    ]);
  });
});

describe('Given two faces picked for an end', () => {
  const NUMBER = 20;
  const many = (title: string, faces: Record<string, number>, energy: number): AtlasSong[] =>
    Array.from({ length: NUMBER }, (_, variant) => testSong(`${title} ${variant}`, levels(faces), { energy }));
  // Every strong song has some peace, so it is nearer to peace and power than a song that is only calm.
  const songs = [
    ...many('Tense', { tension: 2 }, 0.6),
    ...many('Sad', { sadness: 2 }, 0.55),
    ...many('Tense and strong', { tension: 1, power: 1 }, 0.6),
    ...many('Strong', { power: 2, peace: 1 }, 0.6),
    ...many('Calm', { peace: 2 }, 0.5),
  ];
  const both = request({
    feel: levels({ tension: 2, sadness: 2 }),
    goal: levels({ peace: 2, power: 2 }),
    size: NUMBER,
  });
  const titles = (list: readonly PathStop[]): string[] => list.map(({ song }) => song.title.replace(/ \d+$/, ''));

  it('Then both show there, about half of the songs each, at the start as at the arrival', () => {
    const stops = pathStops(both.feel, both.goal, both.size);
    const faces = planPath(both, songs).map(
      ({ song, stop }) => MOODS[shownFace(song.moods, stops[stop] as number[])]?.emoji,
    );

    const songsWith = (part: readonly (string | undefined)[], face: string): number =>
      part.filter(other => other === face).length;

    // Of five songs, two show one face and three the other.
    expect([songsWith(faces.slice(0, 5), '😢'), songsWith(faces.slice(0, 5), '😬')].sort()).toEqual([2, 3]);
    expect([songsWith(faces.slice(-5), '😌'), songsWith(faces.slice(-5), '💪')].sort()).toEqual([2, 3]);
  });

  it('Then a song changed at the arrival gives way to one of the face that has room', () => {
    const list = planPath(both, songs);
    const place = titles(list).lastIndexOf('Calm');
    const strong = titles(list).lastIndexOf('Strong');

    expect(replacementFor(both, songs, list, place)?.song.title).toMatch(/^Calm/);
    // Three strong songs and two calm ones: a third calm one has room too, and a strong one is nearer.
    expect(replacementFor(both, songs, list, strong)?.song.title).toMatch(/^Strong/);
  });
});

describe('Given a song listeners feel as sad, such as "Someone Like You"', () => {
  // The levels of a joyful song, the artist typed, a like: everything but what people feel makes it the best one there.
  const someone = testSong('Someone Like You', levels({ joy: 3 }), { artist: 'Adele', sad: true });
  const others = Array.from({ length: 6 }, (_, variant) => testSong(`Joy ${variant}`, levels({ joy: 2 })));
  const joyful = (size: number): PathRequest =>
    request({
      feel: levels({ joy: 3 }),
      goal: levels({ joy: 3 }),
      size,
      preferences: prefs({ artists: ['adele'], liked: new Set([songKey(someone)]) }),
    });

  it('Then it never takes a calm or joyful stop, however well it scores, and the stop rather stays empty', () => {
    const list = planPath(joyful(4), [someone, ...others]);

    expect(list).toHaveLength(4);
    expect(list.map(stop => stop.song.title)).not.toContain('Someone Like You');
    expect(planPath(joyful(4), [someone])).toEqual([]);
    expect(replacementFor(joyful(4), [someone, ...others], planned(others.slice(0, 4)), 1)?.song.title).toMatch(/^Joy/);
    expect(planPath(request({ goal: levels({ peace: 3 }), size: 1 }), [someone])).toEqual([]);
  });

  it('Then a stop with sadness may take it, as any song', () => {
    const torn = request({ feel: levels({ sadness: 2, joy: 2 }), goal: levels({ sadness: 2, joy: 2 }), size: 1 });

    expect(planPath(torn, [someone]).map(stop => stop.song.title)).toEqual(['Someone Like You']);
  });
});

describe('Given a song the person changes', () => {
  it('Then another song of its stop takes its place, never one already in the list', () => {
    const list = planPath(request(), ATLAS);
    const other = replacementFor(request(), ATLAS, list, 5);

    expect(other).toMatchObject({ stop: list[5]?.stop });
    expect(list.map(stop => songKey(stop.song))).not.toContain(songKey(other?.song as AtlasSong));
  });

  it('Then the song comes from the stop of its place, past a stop left out, and keeps the guard of the end', () => {
    const sad = testSong('Sad', levels({ sadness: 3 }));
    // The nearest song to the second stop, and too sad to end a list that ends in peace.
    const bitter = testSong('Bitter', levels({ sadness: 2, peace: 1 }));
    const calm = testSong('Calm', levels({ peace: 3 }));
    const calmToo = testSong('Calm too', levels({ peace: 3 }));
    const list = [
      { song: sad, approximate: false, stop: 0 },
      { song: calm, approximate: false, stop: 5 },
    ];

    expect(fitsEnd(bitter.moods, levels({ peace: 3 }))).toBe(false);
    expect(replacementFor(request({ size: 6 }), [sad, bitter, calm, calmToo], list, 1)).toEqual({
      song: calmToo,
      approximate: false,
      stop: 5,
    });
  });

  it('Then no version of a song of the list is taken, nor a version of a song changed before', () => {
    const original = testSong('Vampires', levels({ peace: 3 }), { artist: 'X', isrc: 'GBV000000001' });
    const remaster = testSong('Vampires - 2011 Remaster', levels({ peace: 3 }), {
      artist: 'X',
      isrc: 'GBV000000002',
      origin: 'live',
    });
    const first = testSong('First', levels({ peace: 3 }));
    const second = testSong('Second', levels({ peace: 3 }));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }), size: 2 });

    // The atlas did not come: the list has the original, the songs only the remaster.
    expect(replacementFor(calm, [remaster, first], planned([first, original]), 0)).toBeUndefined();
    // The remaster was changed before: the original stays out too.
    const changed = { ...calm, preferences: prefs({ avoided: new Set([songKey(remaster)]) }) };
    expect(replacementFor(changed, [original, remaster, first, second], planned([first, second]), 1)).toBeUndefined();
  });

  it('Then a song of the list is known by any of its versions: none of them comes, nor its artist next to it', () => {
    const original = testSong('Vampires', levels({ peace: 3 }), { artist: 'X', isrc: 'GBV000000001' });
    // The same recording under another credit, and a remaster under the same credit: two songs of the pool.
    const credited = testSong('Vampires', levels({ peace: 3 }), {
      artist: 'X feat. Z',
      isrc: 'GBV000000001',
      origin: 'live',
    });
    const remaster = testSong('Vampires - Remastered', levels({ peace: 3 }), {
      artist: 'X',
      isrc: 'GBV000000003',
      origin: 'live',
    });
    const other = testSong('Other', levels({ peace: 3 }), { artist: 'X' });
    const first = testSong('First', levels({ peace: 3 }));
    const calm = request({ feel: levels({ peace: 3 }), goal: levels({ peace: 3 }), size: 2 });

    expect(replacementFor(calm, [credited, remaster, first], planned([first, original]), 0)).toBeUndefined();
    // Next to the original, its artist waits: the remaster in the pool stands for it.
    expect(replacementFor(calm, [remaster, other], planned([original, first]), 1)).toBeUndefined();
    // Next to a song of another artist, the same song of the artist comes.
    const elsewhere = testSong('Elsewhere', levels({ peace: 3 }));
    expect(replacementFor(calm, [other], planned([elsewhere, first]), 1)).toMatchObject({ song: { title: 'Other' } });
  });

  it('Then a place beyond the list, or a list whose songs are all taken, has no other song', () => {
    const few = [testSong('A', levels({ sadness: 3 })), testSong('B', levels({ peace: 3 }))];

    expect(replacementFor(request({ size: 2 }), few, planned(few), 0)).toBeUndefined();
    expect(replacementFor(request({ size: 2 }), few, planned(few), 7)).toBeUndefined();
    expect(replacementFor(request({ size: 2 }), [], planned(few), 0)).toBeUndefined();
    expect(replacementFor(request({ size: 0 }), few, planned(few), 0)).toBeUndefined();
  });
});
