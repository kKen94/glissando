import { type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MISSING_SWAPS, MOODS, STORAGE_KEYS } from '@constants';
import { comparableName, songKey, strongestFaces, trackPair } from '@helpers';
import { type AtlasLoaded, type AtlasSong, type ListeningTaste, SpotifyError, type SpotifyTrack } from '@models';
import {
  FeedbackService,
  JourneyService,
  LanguageService,
  ListeningService,
  PlaylistService,
  SpotifyApiService,
  SpotifyAuthService,
} from '@services';

import { FakeAtlas, FakeDiscovery, levels, offlineAtlas, provideFakeAtlas, testAtlas, testSong } from '../_atlas';
import { clearStorage } from '../_dom';
import { provideTestTranslations } from '../_translations';

const SADNESS = MOODS.findIndex(mood => mood.id === 'sadness');
const PEACE = MOODS.findIndex(mood => mood.id === 'peace');
const JOY = MOODS.findIndex(mood => mood.id === 'joy');

/**
 * A fake Spotify: an account connected or not, which the test can disconnect, searches and saves the test answers, and
 * the person's listening as the test sets it, unknown at first.
 */
const fakeSpotify = (
  connected = true,
  atlas = new FakeAtlas(),
  discovery = new FakeDiscovery(),
): {
  findTrack: ReturnType<typeof vi.fn<SpotifyApiService['findTrack']>>;
  savePlaylist: ReturnType<typeof vi.fn<SpotifyApiService['savePlaylist']>>;
  taste: WritableSignal<ListeningTaste | undefined>;
  atlas: FakeAtlas;
  discovery: FakeDiscovery;
  disconnect: () => void;
} => {
  const taste = signal<ListeningTaste | undefined>(undefined);
  const connectedNow = signal(connected);
  // A number that changes at every sign-in and sign-out, as the real one does.
  const connection = signal(0);
  const findTrack = vi.fn<SpotifyApiService['findTrack']>((title: string): Promise<SpotifyTrack> =>
    Promise.resolve({ uri: `spotify:track:${title}`, url: `https://t/${title}`, cover: 'c' }),
  );
  const savePlaylist = vi.fn<SpotifyApiService['savePlaylist']>((name, _, uris) =>
    Promise.resolve({ name, url: 'https://open.spotify.com/playlist/1', count: uris.length }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideTestTranslations(),
      { provide: SpotifyApiService, useValue: { findTrack, savePlaylist } },
      {
        provide: SpotifyAuthService,
        useValue: { connected: connectedNow.asReadonly(), connection: connection.asReadonly() },
      },
      { provide: ListeningService, useValue: { taste } },
      ...provideFakeAtlas(atlas, discovery),
    ],
  });
  const disconnect = (): void => {
    connectedNow.set(false);
    connection.update(count => count + 1);
  };
  return { findTrack, savePlaylist, taste, atlas, discovery, disconnect };
};

/**
 * Moves the clock to a moment that gives each song the same luck, as the seed is the time modulo 2,147,483,647: a
 * playlist made then has other songs only for another reason.
 */
const sameLuckLater = (): void => {
  vi.setSystemTime(Date.now() + 2_147_483_647);
};

/** A playlist from sad to calm, made on 9 December 2026. */
const sadToCalm = async (language: 'en' | 'it' = 'en'): Promise<PlaylistService> => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // The evening of 9 December where the tests run: the name shows the person's own day, in their own time zone.
  vi.setSystemTime(new Date(2026, 11, 9, 20));
  await TestBed.inject(LanguageService).choose(language);
  const journey = TestBed.inject(JourneyService);
  for (let tap = 0; tap < 3; tap += 1) {
    journey.stepFace('feel', SADNESS);
    journey.stepFace('goal', PEACE);
  }
  const playlist = TestBed.inject(PlaylistService);
  await playlist.build();
  return playlist;
};

describe('Given the playlist being made', () => {
  afterEach(() => {
    vi.useRealTimers();
    clearStorage();
  });

  describe('When it is built', () => {
    it('Then it has the usual size, each song with the face of its stop and a link to look for it', async () => {
      expect.assertions(5);

      fakeSpotify();
      const playlist = await sadToCalm();
      const [first] = playlist.songs();

      expect(playlist.songs()).toHaveLength(20);
      expect(first?.face).toBe(SADNESS);
      expect(playlist.songs().at(-1)?.face).toBe(PEACE);
      expect(first?.track).toBeUndefined();
      expect(first?.link).toBe(
        `https://open.spotify.com/search/${encodeURIComponent(`${first?.song.title} ${first?.song.artist}`)}`,
      );
    });

    it('Then a Christmas song may come in December, and never in July', async () => {
      expect.assertions(2);

      const { atlas } = fakeSpotify(false);
      atlas.songs.set(testAtlas().map((song, at) => ({ ...song, title: at % 2 ? song.title : `Christmas ${at}` })));
      const ofChristmas = (songs: readonly { song: { title: string } }[]): number =>
        songs.filter(({ song }) => song.title.startsWith('Christmas')).length;
      const playlist = await sadToCalm();
      expect(ofChristmas(playlist.songs())).toBeGreaterThan(0);

      vi.setSystemTime(new Date(2027, 6, 15, 20));
      await playlist.build();
      expect(ofChristmas(playlist.songs())).toBe(0);
    });

    it('Then the link of a song looks for it with a straight apostrophe, as people type it', async () => {
      expect.assertions(1);

      const { atlas } = fakeSpotify(false);
      atlas.songs.set(testAtlas().map(song => ({ ...song, title: `L’${song.title}` })));
      const links = (await sadToCalm()).songs().map(({ link }) => link);

      expect(links.filter(link => link.startsWith("https://open.spotify.com/search/L'"))).toHaveLength(20);
    });

    it('Then its name is the faces of the two moods and the day, in the language of the page', async () => {
      expect.assertions(2);

      fakeSpotify();
      expect((await sadToCalm()).name()).toBe('😢 → 😌 · 9 Dec');
      TestBed.resetTestingModule();
      fakeSpotify();
      expect((await sadToCalm('it')).name()).toBe('😢 → 😌 · 9 dic');
    });
  });

  describe('When the moods are picked again without making the playlist again', () => {
    it('Then its songs, their faces, its name and its description stay those of the moods it was made for', async () => {
      expect.assertions(5);

      const { savePlaylist } = fakeSpotify();
      const playlist = await sadToCalm();
      const songs = playlist.songs().map(planned => `${planned.key} ${planned.face}`);
      // Back on the moods, the person adds joy to both, then comes back to the playlist without making it again.
      TestBed.inject(JourneyService).stepFace('feel', JOY);
      TestBed.inject(JourneyService).stepFace('goal', JOY);
      await playlist.resize(20);

      expect(playlist.songs().map(planned => `${planned.key} ${planned.face}`)).toEqual(songs);
      expect(playlist.name()).toBe('😢 → 😌 · 9 Dec');
      expect([strongestFaces(playlist.feel()), strongestFaces(playlist.goal())]).toEqual(['😢', '😌']);
      await playlist.save();
      expect(savePlaylist.mock.calls[0]?.[1]).toBe('😢 → 😌 · Glissando');
      TestBed.resetTestingModule();
      fakeSpotify();
      expect(TestBed.inject(PlaylistService).name()).toBe('😢 → 😌 · 9 Dec');
    });
  });

  it('Then a typed name wins, and an emptied one gives the day back when the list is copied', async () => {
    expect.assertions(3);

    fakeSpotify();
    const playlist = await sadToCalm();

    playlist.rename('Evening');
    expect(playlist.name()).toBe('Evening');
    playlist.rename('  ');
    expect(playlist.name()).toBe('  ');
    expect(playlist.asText().split('\n')[0]).toBe('😢 → 😌 · 9 Dec');
  });

  it('Then a new size is kept between six and fifty songs, and plans the playlist again', async () => {
    expect.assertions(3);

    fakeSpotify();
    const playlist = await sadToCalm();

    await playlist.resize(3);
    expect(playlist.songs()).toHaveLength(6);
    await playlist.resize(99);
    expect(playlist.songs()).toHaveLength(50);
    await playlist.resize(12.4);
    expect(playlist.size()).toBe(12);
  });

  describe('When few songs suit the way', () => {
    /** Three songs by each of eight artists, for the start and the end: a playlist of twenty takes two of each at most. */
    const fewSongs = (): AtlasSong[] =>
      Array.from({ length: 24 }, (_, at) =>
        testSong(`Song ${at}`, levels(at % 2 === 0 ? { sadness: 3 } : { peace: 3 }), { artist: `Artist ${at % 8}` }),
      );
    const fewIn = (came: AtlasLoaded['came']): FakeAtlas => {
      const atlas = new FakeAtlas();
      atlas.load.mockResolvedValue({ songs: fewSongs(), came, close: new Map() });
      return atlas;
    };

    it('Then it says it is shorter than asked, also after the page opens again, until a size they can fill', async () => {
      expect.assertions(3);

      fakeSpotify(true, fewIn('all'));
      const playlist = await sadToCalm();
      expect([playlist.songs().length < 20, playlist.shorter()]).toEqual([true, true]);

      TestBed.resetTestingModule();
      fakeSpotify(true, fewIn('all'));
      const again = TestBed.inject(PlaylistService);
      expect(again.shorter()).toBe(true);
      await again.resize(6);
      expect([again.songs().length, again.shorter()]).toEqual([6, false]);
    });

    it('Then it says so only once they are all in, not while they are gathered again', async () => {
      expect.assertions(2);

      fakeSpotify(true, fewIn('all'));
      const playlist = await sadToCalm();
      const building = playlist.build();

      expect(playlist.shorter()).toBe(false);
      await building;
      expect(playlist.shorter()).toBe(true);
    });

    it('Then without a part of the atlas it says that instead: the songs may be there', async () => {
      expect.assertions(2);

      fakeSpotify(true, fewIn('some'));
      const playlist = await sadToCalm();

      expect(playlist.songs().length).toBeLessThan(20);
      expect([playlist.withoutAtlas(), playlist.shorter()]).toEqual([true, false]);
    });
  });

  describe('When the person gives a 👍 or a 👎', () => {
    it('Then a liked song shows it, and a like on no song does nothing', async () => {
      expect.assertions(3);

      fakeSpotify();
      const playlist = await sadToCalm();

      expect(playlist.toggleLike(2)).toBe(true);
      expect(playlist.songs()[2]?.liked).toBe(true);
      expect(playlist.toggleLike(99)).toBe(false);
    });

    it('Then a changed song gives way to another, is avoided next time, and comes back with an undo', async () => {
      expect.assertions(6);

      fakeSpotify();
      const playlist = await sadToCalm();
      const before = playlist.songs()[4]?.song;
      const feedback = TestBed.inject(FeedbackService);

      expect(await playlist.change(4)).toBe(true);
      expect(playlist.songs()[4]?.song).not.toBe(before);
      expect(feedback.changed().has(songKey(before ?? { title: '', artist: '' }))).toBe(true);
      playlist.undo();
      expect(playlist.songs()[4]?.song).toBe(before);
      expect(feedback.changed().size).toBe(0);
      playlist.undo();
      expect(playlist.songs()[4]?.song).toBe(before);
    });

    it('Then a liked song changed and taken back is liked again', async () => {
      expect.assertions(3);

      fakeSpotify();
      const playlist = await sadToCalm();
      playlist.toggleLike(4);

      await playlist.change(4);
      expect(playlist.songs().some(planned => planned.liked)).toBe(false);
      playlist.undo();
      expect(playlist.songs()[4]?.liked).toBe(true);
      expect(TestBed.inject(FeedbackService).changed().size).toBe(0);
    });

    it('Then a song with nothing left to take its place stays as it was, liked, and is not avoided', async () => {
      expect.assertions(5);

      const atlas = new FakeAtlas();
      // As many songs as the playlist: once they are all in it, none is left.
      atlas.songs.set(Array.from({ length: 6 }, (_, index) => testSong(`Sad ${index}`, levels({ sadness: 3 }))));
      fakeSpotify(true, atlas);
      const playlist = await sadToCalm();
      await playlist.resize(6);
      playlist.toggleLike(0);

      expect(playlist.songs()).toHaveLength(6);
      expect(await playlist.change(0)).toBe(false);
      expect(TestBed.inject(FeedbackService).changed().size).toBe(0);
      expect(playlist.songs()[0]?.liked).toBe(true);
      expect(await playlist.change(99)).toBe(false);
    });
  });

  describe('When the person corrects the face of a song', () => {
    it('Then with a face of its stop it stays, shows that face, and the page opened again still knows it', async () => {
      expect.assertions(5);

      fakeSpotify();
      const playlist = await sadToCalm();
      const last = playlist.songs().at(-1);
      expect(await playlist.correct(19, PEACE)).toBe(false);
      expect(playlist.songs().at(-1)).toMatchObject({ key: last?.key, face: PEACE, corrected: true });
      expect(playlist.songs().at(-1)?.approximate).toBe(false);
      TestBed.resetTestingModule();
      fakeSpotify();
      const again = TestBed.inject(PlaylistService);
      expect(again.songs().at(-1)).toMatchObject({ key: last?.key, face: PEACE, corrected: true });
      expect(again.songs().filter(planned => planned.corrected)).toHaveLength(1);
    });

    it('Then with a face of another mood it leaves its place to a song of the stop, and is not avoided', async () => {
      expect.assertions(4);

      fakeSpotify();
      const playlist = await sadToCalm();
      const last = playlist.songs().at(-1);

      expect(await playlist.correct(19, JOY)).toBe(true);
      expect(playlist.songs().map(planned => planned.key)).not.toContain(last?.key);
      expect(playlist.songs().at(-1)?.face).toBe(PEACE);
      expect(TestBed.inject(FeedbackService).changed().size).toBe(0);
    });

    it('Then the next playlists take it where that face belongs, and no longer where the page had put it', async () => {
      expect.assertions(3);

      const atlas = new FakeAtlas();
      // Few sad songs and many calm ones, one of which is sad for the person: the sad half needs it.
      atlas.songs.set([
        ...Array.from({ length: 14 }, (_, index) => testSong(`Calm ${index}`, levels({ peace: 3 }))),
        ...Array.from({ length: 8 }, (_, index) => testSong(`Sad ${index}`, levels({ sadness: 3 }))),
      ]);
      fakeSpotify(true, atlas);
      const playlist = await sadToCalm();
      const size = playlist.songs().length;
      const wrong = playlist.songs().at(-1)?.key;
      await playlist.correct(size - 1, SADNESS);

      await playlist.build();
      const place = playlist.songs().findIndex(planned => planned.key === wrong);
      expect(place).toBeGreaterThan(-1);
      expect(place).toBeLessThan(size / 2);
      expect(playlist.songs()[place]?.face).toBe(SADNESS);
    });

    it('Then the undo gives back the song and the face it had, also one the person had given before', async () => {
      expect.assertions(5);

      fakeSpotify();
      const playlist = await sadToCalm();
      const before = playlist.songs().at(-1);
      const faces = TestBed.inject(FeedbackService).faces;

      await playlist.correct(19, JOY);
      playlist.undo();
      expect(playlist.songs().at(-1)).toEqual(before);
      expect(faces().size).toBe(0);
      await playlist.correct(19, PEACE);
      await playlist.correct(19, JOY);
      playlist.undo();
      expect(playlist.songs().at(-1)).toMatchObject({ key: before?.key, face: PEACE, corrected: true });
      expect([...faces().values()]).toEqual([PEACE]);
      playlist.undo();
      expect([...faces().values()]).toEqual([PEACE]);
    });

    it('Then with no song left for its place it stays as the nearest one, and no song at all does nothing', async () => {
      expect.assertions(4);

      const atlas = new FakeAtlas();
      atlas.songs.set(Array.from({ length: 6 }, (_, index) => testSong(`Sad ${index}`, levels({ sadness: 3 }))));
      fakeSpotify(true, atlas);
      const playlist = await sadToCalm();
      await playlist.resize(6);

      expect(await playlist.correct(0, JOY)).toBe(false);
      expect(playlist.songs()[0]).toMatchObject({ face: JOY, corrected: true, approximate: true });
      expect(await playlist.correct(99, JOY)).toBe(false);
      expect(TestBed.inject(FeedbackService).faces().size).toBe(1);
    });
  });

  describe('When the songs are looked up on Spotify', () => {
    const onSpotify = (title: string): SpotifyTrack => ({
      uri: `spotify:track:${title}`,
      url: `https://t/${title}`,
      cover: 'c',
    });

    it('Then each song gets its link and cover, and one Spotify lacks leaves its place to another', async () => {
      expect.assertions(5);

      const { findTrack } = fakeSpotify();
      const playlist = await sadToCalm();
      const missing = playlist.songs()[1]?.song.title;
      findTrack.mockImplementation(title => Promise.resolve(title === missing ? null : onSpotify(title)));

      await playlist.lookUp();
      await playlist.lookUp();

      expect(findTrack).toHaveBeenCalledTimes(21);
      expect(playlist.songs().map(({ link }) => link)).toStrictEqual(
        playlist.songs().map(({ song }) => `https://t/${song.title}`),
      );
      expect(TestBed.inject(FeedbackService).changed().size).toBe(0);

      // A new plan does without it too.
      await playlist.resize(24);
      expect(playlist.songs()).toHaveLength(24);
      expect(playlist.songs().map(({ song }) => song.title)).not.toContain(missing);
    });

    it('Then a song stays, with its search link, when Spotify lacks those tried in its place too', async () => {
      expect.assertions(3);

      const { findTrack } = fakeSpotify();
      const playlist = await sadToCalm();
      const others = new Set(playlist.songs().flatMap(({ song }, index) => (index === 1 ? [] : [song.title])));
      findTrack.mockImplementation(title => Promise.resolve(others.has(title) ? onSpotify(title) : null));

      await playlist.lookUp();

      expect(findTrack).toHaveBeenCalledTimes(20 + MISSING_SWAPS);
      expect(playlist.songs()[1]?.track).toBeNull();
      expect(playlist.songs()[1]?.link).toContain('https://open.spotify.com/search/');
    });

    it('Then a song changed while Spotify looks for it is not replaced twice', async () => {
      expect.assertions(2);

      const { findTrack } = fakeSpotify();
      const playlist = await sadToCalm();
      const tapped = playlist.songs()[1]?.song.title;
      findTrack.mockImplementation(async title => {
        if (title !== tapped) {
          return onSpotify(title);
        }
        await playlist.change(1);
        return null;
      });

      await playlist.lookUp();
      const chosen = playlist.songs()[1]?.song.title;
      await playlist.lookUp();

      expect(chosen).not.toBe(tapped);
      expect(playlist.songs()[1]?.link).toBe(`https://t/${chosen}`);
    });

    it('Then without an account nothing is looked up, and the look-up says why', async () => {
      expect.assertions(2);

      const { findTrack } = fakeSpotify(false);
      const failure = await (await sadToCalm()).lookUp();

      expect(findTrack).not.toHaveBeenCalled();
      expect(failure).toEqual(new SpotifyError('notConnected'));
    });

    it.each([
      ['Spotify not answering', new SpotifyError('unavailable')],
      ['the end of the quota', new SpotifyError('quota')],
      ['an unexpected error', new Error('boom')],
    ])('Then %s stops the searches that have not started, and the look-up says why', async (_, error) => {
      expect.assertions(2);

      const { findTrack } = fakeSpotify();
      const playlist = await sadToCalm();
      findTrack.mockRejectedValue(error);

      const failure = await playlist.lookUp();

      expect(findTrack).toHaveBeenCalledTimes(3);
      expect(failure).toBe(error);
    });

    it('Then the songs a failure left are looked up next time', async () => {
      expect.assertions(3);

      const { findTrack } = fakeSpotify();
      const playlist = await sadToCalm();
      findTrack.mockRejectedValueOnce(new SpotifyError('unavailable'));

      await playlist.lookUp();
      expect(playlist.songs().filter(planned => planned.track === undefined)).toHaveLength(18);
      expect(await playlist.lookUp()).toBeUndefined();
      expect(playlist.songs().every(planned => planned.track)).toBe(true);
    });
  });

  describe('When the person disconnects Spotify', () => {
    it('Then the songs of the playlists chosen knowing their listening are forgotten, also once planned again', async () => {
      expect.assertions(3);

      const { disconnect, taste } = fakeSpotify();
      taste.set({ songs: new Set(), artists: new Map(), families: [] });
      const playlist = await sadToCalm();
      const kept = (): unknown => JSON.parse(localStorage.getItem(STORAGE_KEYS.recent) ?? '[]');
      expect(kept()).toMatchObject([{ listening: true }]);

      disconnect();
      TestBed.tick();
      expect(kept()).toEqual([]);
      await playlist.resize(10);

      expect(kept()).toEqual([]);
    });

    it('Then the songs found there and the link of the playlist saved are forgotten at once', async () => {
      expect.assertions(3);

      const { disconnect } = fakeSpotify();
      const playlist = await sadToCalm();
      await playlist.lookUp();
      await playlist.save();
      expect([playlist.songs()[0]?.track?.cover, playlist.saved()?.count]).toEqual(['c', 20]);

      disconnect();
      TestBed.tick();

      expect([playlist.songs().some(planned => planned.track !== undefined), playlist.saved()]).toEqual([
        false,
        undefined,
      ]);
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.playlist) ?? '{}')).not.toHaveProperty('saved');
    });

    it('Then the songs Spotify finds after it are not kept, and the searches left stop', async () => {
      expect.assertions(3);

      const { findTrack, disconnect } = fakeSpotify();
      const playlist = await sadToCalm();
      const answers: (() => void)[] = [];
      let disconnected = false;
      // A search asks for a token first: once disconnected there is none.
      findTrack.mockImplementation(title =>
        disconnected
          ? Promise.reject(new SpotifyError('notConnected'))
          : new Promise(resolve => {
              answers.push(() => resolve({ uri: `spotify:track:${title}`, url: `https://t/${title}`, cover: 'c' }));
            }),
      );
      const lookUp = playlist.lookUp();
      await vi.waitFor(() => {
        if (answers.length < 3) {
          throw new Error('Not searching yet');
        }
      });

      disconnect();
      disconnected = true;
      TestBed.tick();
      answers.forEach(answer => answer());

      expect(await lookUp).toEqual(new SpotifyError('notConnected'));
      expect(playlist.songs().filter(planned => planned.track !== undefined)).toEqual([]);
      expect(findTrack).toHaveBeenCalledTimes(3);
    });

    it('Then a playlist Spotify saves after it leaves no link behind', async () => {
      expect.assertions(3);

      const { savePlaylist, disconnect } = fakeSpotify();
      const playlist = await sadToCalm();
      let answer = (): void => undefined;
      savePlaylist.mockImplementation(
        (name, _, uris) =>
          new Promise(resolve => {
            answer = () => resolve({ name, url: 'https://open.spotify.com/playlist/1', count: uris.length });
          }),
      );
      const saving = playlist.save();
      await vi.waitFor(() => {
        if (savePlaylist.mock.calls.length === 0) {
          throw new Error('Not saving yet');
        }
      });

      disconnect();
      TestBed.tick();
      answer();

      await expect(saving).rejects.toEqual(new SpotifyError('notConnected'));
      expect(playlist.saved()).toBeUndefined();
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.playlist) ?? '{}')).not.toHaveProperty('saved');
    });
  });

  describe('When it is saved', () => {
    it('Then it goes to Spotify with its name, a description of the moods and the songs found', async () => {
      expect.assertions(3);

      const { savePlaylist } = fakeSpotify();
      const playlist = await sadToCalm();
      playlist.rename('Evening');

      const saved = await playlist.save();

      expect(savePlaylist).toHaveBeenCalledWith(
        'Evening',
        '😢 → 😌 · Glissando',
        playlist.songs().map(planned => `spotify:track:${planned.song.title}`),
      );
      expect(saved.count).toBe(20);
      expect(playlist.saved()).toEqual(saved);
    });

    it('Then a save made while the songs are being looked up waits for them, and misses none', async () => {
      expect.assertions(2);

      const { findTrack, savePlaylist } = fakeSpotify();
      const playlist = await sadToCalm();
      const first = playlist.lookUp();

      await playlist.save();
      await first;

      expect(savePlaylist.mock.calls[0]?.[2]).toHaveLength(20);
      expect(findTrack).toHaveBeenCalledTimes(20);
    });

    it.each([
      ['the reason Spotify gave', new SpotifyError('notAllowed'), new SpotifyError('notAllowed')],
      ['Spotify not answering, after an unexpected error', new Error('boom'), new SpotifyError('unavailable')],
    ])(
      'Then a song Spotify did not answer for stops the save with %s, instead of being left out',
      async (_, error, expected) => {
        expect.assertions(2);

        const { findTrack, savePlaylist } = fakeSpotify();
        const playlist = await sadToCalm();
        // The first search fails, the two already started succeed: a save without the rule would keep those two.
        findTrack.mockRejectedValueOnce(error);

        await expect(playlist.save()).rejects.toEqual(expected);
        expect(savePlaylist).not.toHaveBeenCalled();
      },
    );

    it('Then a playlist Spotify has none of the songs of is not saved', async () => {
      expect.assertions(2);

      const { findTrack, savePlaylist } = fakeSpotify();
      const playlist = await sadToCalm();
      findTrack.mockResolvedValue(null);

      await expect(playlist.save()).rejects.toEqual(new SpotifyError('unavailable'));
      expect(savePlaylist).not.toHaveBeenCalled();
    });
  });

  it('Then the list as text has the name, then each song with its link', async () => {
    expect.assertions(2);

    fakeSpotify();
    const playlist = await sadToCalm();
    const [first] = playlist.songs();
    const lines = playlist.asText().split('\n');

    expect(lines.slice(0, 3)).toEqual(['😢 → 😌 · 9 Dec', '', `1. ${first?.song.title} — ${first?.song.artist}`]);
    expect(lines[3]).toBe(first?.link);
  });

  describe('When the listening of the person on Spotify is known', () => {
    it('Then the songs they play most, and the songs by artists they play, say so', async () => {
      expect.assertions(4);

      const { taste } = fakeSpotify();
      const playlist = await sadToCalm();
      const [first, second] = playlist.songs();
      expect(playlist.songs().every(planned => planned.familiar === undefined)).toBe(true);

      taste.set({
        songs: new Set([trackPair(first?.song.title ?? '', first?.song.artist ?? '')]),
        artists: new Map([[comparableName(second?.song.artist ?? ''), 1]]),
        families: [],
      });

      expect(playlist.songs()[0]?.familiar).toBe('song');
      expect(playlist.songs()[1]?.familiar).toBe('artist');
      expect(playlist.songs().filter(planned => planned.familiar === undefined).length).toBeGreaterThan(0);
    });

    it('Then the playlist says whether it was made knowing it, also after the page opens again', async () => {
      expect.assertions(4);

      const { taste } = fakeSpotify();
      const playlist = await sadToCalm();
      expect(playlist.withListening()).toBe(false);

      taste.set({ songs: new Set(), artists: new Map([['luciodalla', 1]]), families: ['songwriters'] });
      await playlist.build();
      expect(playlist.withListening()).toBe(true);

      TestBed.resetTestingModule();
      fakeSpotify();
      expect(TestBed.inject(PlaylistService).withListening()).toBe(true);
      TestBed.resetTestingModule();
      sessionStorage.setItem(STORAGE_KEYS.playlist, JSON.stringify({ stops: [], listening: 'yes' }));
      fakeSpotify();
      expect(TestBed.inject(PlaylistService).withListening()).toBe(false);
    });

    it('Then the playlist takes more songs by the artists close to theirs than without it', async () => {
      expect.assertions(2);

      const theirs = ['peace 3.0', 'peace 3.1', 'peace 3.2', 'peace 3.3'];
      const songs = testAtlas().map(song => ({ ...song, artistId: `id of ${song.title}` }));
      const taken = (playlist: PlaylistService): number =>
        playlist.songs().filter(planned => theirs.includes(planned.song.title)).length;
      const atlasOf = (close: readonly string[]): FakeAtlas => {
        const atlas = new FakeAtlas();
        atlas.songs.set(songs);
        atlas.close = new Map(close.map(title => [`id of ${title}`, 1]));
        return atlas;
      };
      fakeSpotify(true, atlasOf([]));
      const without = taken(await sadToCalm());
      TestBed.resetTestingModule();
      clearStorage();
      const atlas = atlasOf(theirs);
      const played = new Map([['someone', 2]]);
      fakeSpotify(true, atlas).taste.set({ songs: new Set(), artists: played, families: [] });

      // The same moment gives each song the same luck: only the listening can change the choice.
      expect(taken(await sadToCalm())).toBeGreaterThan(without);
      expect(atlas.load.mock.calls[0]?.[0].played).toBe(played);
    });
  });

  describe('When the page opens again in the same tab', () => {
    it('Then the playlist comes back as it was, saved or not', async () => {
      expect.assertions(6);

      fakeSpotify();
      const playlist = await sadToCalm();
      playlist.rename('Evening');
      await playlist.resize(8);
      await playlist.save();
      const songs = playlist.songs().map(planned => planned.key);
      TestBed.resetTestingModule();
      fakeSpotify();
      const again = TestBed.inject(PlaylistService);

      expect(again.songs().map(planned => planned.key)).toEqual(songs);
      expect(again.size()).toBe(8);
      expect(again.name()).toBe('Evening');
      expect(again.saved()?.count).toBe(8);
      expect(again.status()).toBe('ready');
      again.reset();
      expect([again.songs(), again.saved(), again.size(), again.status()]).toEqual([[], undefined, 20, 'idle']);
    });

    it('Then what is broken or unknown in the browser is left out', () => {
      const good = testSong('Black', levels({ sadness: 3 }), { origin: 'live', isrc: 'USSM19100001' });
      sessionStorage.setItem(
        STORAGE_KEYS.playlist,
        JSON.stringify({
          stops: [{ song: good, approximate: true }, { song: { title: 'No mood' } }, 7, { approximate: true }],
          size: 'big',
          made: 'today',
          saved: { name: 1 },
          failed: ['ReccoBeats', 'Nobody'],
        }),
      );
      fakeSpotify();
      const playlist = TestBed.inject(PlaylistService);

      expect(playlist.songs().map(planned => [planned.song, planned.approximate])).toEqual([[good, true]]);
      expect(playlist.failedSources()).toEqual(['ReccoBeats']);
      expect(playlist.size()).toBe(20);
      expect(playlist.saved()).toBeUndefined();
      expect(playlist.name()).toMatch(/ · \d+ \w+/);
      TestBed.resetTestingModule();
      sessionStorage.setItem(STORAGE_KEYS.playlist, '"nonsense"');
      fakeSpotify();
      expect(TestBed.inject(PlaylistService).songs()).toEqual([]);
      expect(TestBed.inject(PlaylistService).status()).toBe('idle');
    });

    it('Then each song shows the face of the stop it was planned for, also when the stops after it were left out', () => {
      // As sad as joyful: the stop decides which face each song shows.
      const torn = [
        testSong('Torn', levels({ sadness: 2, joy: 2 })),
        testSong('Torn too', levels({ sadness: 2, joy: 2 })),
      ];
      sessionStorage.setItem(
        STORAGE_KEYS.playlist,
        JSON.stringify({ stops: torn.map((song, stop) => ({ song, approximate: false, stop })), size: 20 }),
      );
      fakeSpotify();
      const journey = TestBed.inject(JourneyService);
      for (let tap = 0; tap < 3; tap += 1) {
        journey.stepFace('feel', SADNESS);
        journey.stepFace('goal', JOY);
      }

      // The second stop of twenty is still nearly as sad as the start.
      expect(
        TestBed.inject(PlaylistService)
          .songs()
          .map(planned => planned.face),
      ).toEqual([SADNESS, SADNESS]);
    });

    it('Then a song after stops left out in the middle shows the face of its own stop, not of its place', () => {
      const torn = [
        testSong('Torn', levels({ sadness: 2, joy: 2 })),
        testSong('Torn too', levels({ sadness: 2, joy: 2 })),
      ];
      // The second song took the sixteenth stop of twenty: the stops between were left out.
      sessionStorage.setItem(
        STORAGE_KEYS.playlist,
        JSON.stringify({
          stops: torn.map((song, place) => ({ song, approximate: false, stop: place * 15 })),
          size: 20,
        }),
      );
      fakeSpotify();
      const journey = TestBed.inject(JourneyService);
      for (let tap = 0; tap < 3; tap += 1) {
        journey.stepFace('feel', SADNESS);
        journey.stepFace('goal', JOY);
      }

      expect(
        TestBed.inject(PlaylistService)
          .songs()
          .map(planned => planned.face),
      ).toEqual([SADNESS, JOY]);
    });

    it('Then a change after the page opens again plans from the atlas, and from the songs found live', async () => {
      expect.assertions(3);

      const live = testSong('Found live', levels({ peace: 3 }), { origin: 'live', isrc: 'GBAYE0601498' });
      const discovery = new FakeDiscovery();
      discovery.discover.mockResolvedValue({ songs: [live], near: [], failed: [] });
      fakeSpotify(true, new FakeAtlas(), discovery);
      // A song by an artist the person typed comes before the songs as near the path.
      TestBed.inject(JourneyService).addArtist(live.artist);
      const playlist = await sadToCalm();
      expect(playlist.songs().some(planned => planned.song === live)).toBe(true);
      TestBed.resetTestingModule();
      const atlas = new FakeAtlas();
      fakeSpotify(true, atlas);
      const again = TestBed.inject(PlaylistService);

      expect(await again.change(0)).toBe(true);
      expect(atlas.load).toHaveBeenCalledTimes(1);
    });
  });

  describe('When the songs are gathered', () => {
    it('Then the playlist waits for the atlas and the open services, and says so', async () => {
      expect.assertions(4);

      const discovery = new FakeDiscovery();
      let answer: (found: Awaited<ReturnType<FakeDiscovery['discover']>>) => void = () => undefined;
      discovery.discover.mockReturnValue(new Promise(resolve => (answer = resolve)));
      fakeSpotify(true, new FakeAtlas(), discovery);
      const playlist = TestBed.inject(PlaylistService);
      expect(playlist.status()).toBe('idle');

      const building = playlist.build();
      expect([playlist.status(), playlist.songs()]).toEqual(['gathering', []]);
      await playlist.resize(10);
      expect(playlist.size()).toBe(10);
      answer({ songs: [], near: [], failed: ['ListenBrainz'] });
      await building;
      expect([playlist.status(), playlist.songs().length, playlist.failedSources()]).toEqual([
        'ready',
        10,
        ['ListenBrainz'],
      ]);
    });

    it('Then it asks the open services for the typed artists and the exact genres picked by hand', async () => {
      expect.assertions(2);

      const { discovery } = fakeSpotify();
      const journey = TestBed.inject(JourneyService);
      journey.addArtist('Lucio Dalla');
      journey.toggleStyle('songwriters', 'genres.style.italianSongwriters');
      await TestBed.inject(PlaylistService).build();

      expect(discovery.discover).toHaveBeenLastCalledWith({
        artists: ['Lucio Dalla'],
        radios: [{ tags: ["canzone d'autore"], family: 'songwriters', style: 'italianSongwriters' }],
      });

      journey.useFamilies(['rock']);
      await TestBed.inject(PlaylistService).build();
      // Genres the listening on Spotify suggested stay with the atlas: nothing read from Spotify leaves the browser.
      expect(discovery.discover).toHaveBeenLastCalledWith({ artists: ['Lucio Dalla'], radios: [] });
    });

    it('Then a family picked whole starts no radio, whether the listening picked it or the person did', async () => {
      expect.assertions(1);

      const { discovery } = fakeSpotify();
      const journey = TestBed.inject(JourneyService);
      journey.useFamilies(['pop', 'rock']);
      journey.toggleFamily('metal');
      journey.toggleStyle('jazz', 'genres.style.bebop');
      await TestBed.inject(PlaylistService).build();

      expect(discovery.discover).toHaveBeenLastCalledWith({
        artists: [],
        radios: [{ tags: ['bebop'], family: 'jazz', style: 'bebop' }],
      });
    });

    it('Then the artists the open services found near the typed ones count for the taste', async () => {
      expect.assertions(1);

      const near = (names: readonly string[]): FakeDiscovery => {
        const discovery = new FakeDiscovery();
        discovery.discover.mockResolvedValue({ songs: [], near: names, failed: [] });
        return discovery;
      };
      const theirs = ['peace 3.0', 'peace 3.1', 'peace 3.2', 'peace 3.3'];
      const taken = (playlist: PlaylistService): number =>
        playlist.songs().filter(planned => theirs.includes(planned.song.title)).length;
      fakeSpotify(true, new FakeAtlas(), near([]));
      const without = taken(await sadToCalm());
      TestBed.resetTestingModule();
      clearStorage();
      fakeSpotify(true, new FakeAtlas(), near(theirs.map(title => comparableName(`Artist of ${title}`))));

      expect(taken(await sadToCalm())).toBeGreaterThan(without);
    });

    it('Then without the atlas and without new songs the playlist fails, and a new try downloads the atlas again', async () => {
      expect.assertions(3);

      const atlas = offlineAtlas(1, [testSong('Back', levels({ joy: 1 }))]);
      fakeSpotify(true, atlas);
      const playlist = TestBed.inject(PlaylistService);

      await playlist.build();
      expect([playlist.status(), playlist.songs()]).toEqual(['failed', []]);
      await playlist.build();
      expect([playlist.status(), playlist.songs().map(planned => planned.song.title)]).toEqual(['ready', ['Back']]);
      expect(atlas.load).toHaveBeenCalledTimes(2);
    });

    it('Then a playlist made without the atlas says so, and a new size plans with the atlas once it downloads', async () => {
      expect.assertions(4);

      const live = testSong('Found live', levels({ sadness: 3 }), { origin: 'live', isrc: 'GBAYE0601498' });
      const discovery = new FakeDiscovery();
      discovery.discover.mockResolvedValue({ songs: [live], near: [], failed: [] });
      const atlas = offlineAtlas(1);
      fakeSpotify(true, atlas, discovery);
      const playlist = await sadToCalm();
      expect([playlist.status(), playlist.songs().length, playlist.withoutAtlas()]).toEqual(['ready', 1, true]);
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.playlist) ?? '{}')).toHaveProperty('withoutAtlas', true);

      await playlist.resize(20);

      expect([playlist.songs().length, playlist.withoutAtlas()]).toEqual([20, false]);
      expect(atlas.load).toHaveBeenCalledTimes(2);
    });

    it('Then a playlist made without a part of the atlas says so, and changes a song without asking for the atlas again', async () => {
      expect.assertions(4);

      const atlas = new FakeAtlas();
      atlas.load.mockResolvedValue({ songs: testAtlas(), came: 'some', close: new Map() });
      fakeSpotify(true, atlas);
      const playlist = await sadToCalm();
      expect([playlist.status(), playlist.withoutAtlas()]).toEqual(['ready', true]);

      await expect(playlist.change(0)).resolves.toBe(true);
      expect(atlas.load).toHaveBeenCalledTimes(1);
      atlas.load.mockResolvedValue({ songs: testAtlas(), came: 'all', close: new Map() });
      await playlist.build();

      expect(playlist.withoutAtlas()).toBe(false);
    });

    it('Then a build that ends after a newer one started is dropped', async () => {
      expect.assertions(2);

      const discovery = new FakeDiscovery();
      let first: (found: Awaited<ReturnType<FakeDiscovery['discover']>>) => void = () => undefined;
      discovery.discover.mockReturnValueOnce(new Promise(resolve => (first = resolve)));
      fakeSpotify(true, new FakeAtlas(), discovery);
      const playlist = TestBed.inject(PlaylistService);

      const old = playlist.build();
      await playlist.build();
      const songs = playlist.songs();
      first({ songs: [], near: [], failed: ['MusicBrainz'] });
      await old;

      expect(playlist.songs()).toBe(songs);
      expect(playlist.failedSources()).toEqual([]);
    });

    it('Then the songs of the last playlists come back less often', async () => {
      expect.assertions(1);

      fakeSpotify();
      const playlist = await sadToCalm();
      const first = playlist.songs().map(planned => planned.key);
      sameLuckLater();
      await playlist.build();

      expect(playlist.songs().filter(planned => first.includes(planned.key)).length).toBeLessThan(first.length / 2);
    });

    it('Then the playlist forgotten to make another one comes back less often too', async () => {
      expect.assertions(1);

      fakeSpotify();
      const playlist = await sadToCalm();
      const first = playlist.songs().map(planned => planned.key);
      // As the last screen does: the playlist is forgotten, then the same moods make another one.
      playlist.reset();
      sameLuckLater();
      await playlist.build();

      expect(playlist.songs().filter(planned => first.includes(planned.key)).length).toBeLessThan(first.length / 2);
    });

    it('Then they come back less often also once the page is closed and opened again', async () => {
      expect.assertions(1);

      fakeSpotify();
      const first = (await sadToCalm()).songs().map(planned => planned.key);
      // The tab is closed: only what the browser keeps across visits is left.
      sessionStorage.clear();
      TestBed.resetTestingModule();
      fakeSpotify();
      const again = TestBed.inject(PlaylistService);
      sameLuckLater();
      await again.build();

      expect(again.songs().filter(planned => first.includes(planned.key)).length).toBeLessThan(first.length / 2);
    });

    it('Then a playlist does not count against itself: a new size and the old one again give the same songs', async () => {
      expect.assertions(1);

      fakeSpotify();
      const playlist = await sadToCalm();
      const songs = playlist.songs().map(planned => planned.key);
      await playlist.resize(24);
      await playlist.resize(20);

      expect(playlist.songs().map(planned => planned.key)).toEqual(songs);
    });

    it('Then the playlist made again is forgotten in the browser at once: a page opened meanwhile does not bring it back', async () => {
      expect.assertions(1);

      const discovery = new FakeDiscovery();
      fakeSpotify(true, new FakeAtlas(), discovery);
      const playlist = await sadToCalm();
      await playlist.save();
      discovery.discover.mockReturnValue(new Promise(() => undefined));
      void playlist.build();
      TestBed.resetTestingModule();
      fakeSpotify();
      const again = TestBed.inject(PlaylistService);

      expect([again.status(), again.songs(), again.saved()]).toEqual(['idle', [], undefined]);
    });

    it('Then a song with no place near enough says it is only the nearest one left', async () => {
      expect.assertions(1);

      const atlas = new FakeAtlas();
      atlas.songs.set([testSong('Far', levels({ power: 3 })), testSong('Near', levels({ sadness: 3 }))]);
      fakeSpotify(true, atlas);
      const playlist = await sadToCalm();

      expect(playlist.songs().map(planned => [planned.song.title, planned.approximate])).toEqual([
        ['Near', false],
        ['Far', true],
      ]);
    });
  });

  describe('When the page opens again and the atlas does not download', () => {
    it('Then a change looks among the songs it has, and says when none is left', async () => {
      expect.assertions(2);

      fakeSpotify();
      await sadToCalm();
      TestBed.resetTestingModule();
      fakeSpotify(true, offlineAtlas());
      const again = TestBed.inject(PlaylistService);

      expect(await again.change(0)).toBe(false);
      expect(again.songs()).toHaveLength(20);
    });

    it('Then a new size plans from the songs the playlist has, and asks for the atlas again', async () => {
      expect.assertions(5);

      fakeSpotify();
      const songs = (await sadToCalm()).songs().map(planned => planned.key);
      TestBed.resetTestingModule();
      const atlas = offlineAtlas();
      fakeSpotify(true, atlas);
      const again = TestBed.inject(PlaylistService);

      await again.resize(10);
      const fromList = again.songs().filter(planned => songs.includes(planned.key));
      expect([fromList.length, again.songs().length, again.withoutAtlas()]).toEqual([10, 10, true]);
      await again.resize(20);

      // Its own twenty songs, planned again: the order of the stops may change.
      const restored = again.songs().map(planned => planned.key);
      expect([...restored].sort()).toEqual([...songs].sort());
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.playlist) ?? '{}')).toHaveProperty('stops.length', 20);
      expect(again.status()).toBe('ready');
      expect(atlas.load).toHaveBeenCalledTimes(2);
    });

    it('Then a playlist made without the atlas still says so', async () => {
      expect.assertions(1);

      const discovery = new FakeDiscovery();
      discovery.discover.mockResolvedValue({
        songs: [testSong('Live', levels({ sadness: 3 }), { origin: 'live' })],
        near: [],
        failed: [],
      });
      fakeSpotify(true, offlineAtlas(), discovery);
      await sadToCalm();
      TestBed.resetTestingModule();
      fakeSpotify(true, offlineAtlas());

      expect(TestBed.inject(PlaylistService).withoutAtlas()).toBe(true);
    });
  });

  describe('When the page opens again and the atlas takes time', () => {
    /** The playlist opened again, with an atlas that downloads when the test says. */
    const openedAgain = async (): Promise<{ again: PlaylistService; download: () => void }> => {
      fakeSpotify();
      await sadToCalm();
      TestBed.resetTestingModule();
      const atlas = new FakeAtlas();
      let download: () => void = () => undefined;
      atlas.load.mockReturnValue(
        new Promise(resolve => (download = (): void => resolve({ songs: testAtlas(), came: 'all', close: new Map() }))),
      );
      fakeSpotify(true, atlas);
      return { again: TestBed.inject(PlaylistService), download: () => download() };
    };

    it('Then a 👎 changes the song tapped, also when a new size planned the list again meanwhile', async () => {
      expect.assertions(4);

      const { again, download } = await openedAgain();
      const tapped = again.songs()[19]?.key;
      // The slider moved, then the last song was tapped: both wait for the atlas, and the new size plans first.
      const resizing = again.resize(6);
      const changing = again.change(19);
      download();
      await resizing;

      expect(await changing).toBe(true);
      expect([...TestBed.inject(FeedbackService).changed()]).toEqual([tapped]);
      expect(again.songs().map(planned => planned.key)).not.toContain(tapped);
      again.undo();
      expect(TestBed.inject(FeedbackService).changed().size).toBe(0);
    });

    it('Then a face corrected is remembered also when a new size left its song out meanwhile, and taken back', async () => {
      expect.assertions(4);

      const { again, download } = await openedAgain();
      const tapped = again.songs()[19]?.key ?? '';
      const resizing = again.resize(6);
      const correcting = again.correct(19, SADNESS);
      download();
      await resizing;

      expect(await correcting).toBe(true);
      expect(again.songs().map(planned => planned.key)).not.toContain(tapped);
      expect(TestBed.inject(FeedbackService).faces().get(tapped)).toBe(SADNESS);
      again.undo();
      expect(TestBed.inject(FeedbackService).faces().size).toBe(0);
    });

    it('Then a new size is dropped when another playlist is started meanwhile', async () => {
      expect.assertions(2);

      const { again, download } = await openedAgain();
      const resizing = again.resize(10);
      again.reset();
      download();
      await resizing;

      expect([again.status(), again.songs()]).toEqual(['idle', []]);
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.playlist) ?? '{}')).toHaveProperty('stops', []);
    });
  });
});
