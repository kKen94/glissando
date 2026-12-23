import { type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LIKED_WEIGHT, LISTENING_BUDGET_MS, SPOTIFY_SCOPES, TOP_RANGES } from '@constants';
import { SpotifyError, type TopArtist } from '@models';
import { ListeningService, SpotifyApiService, SpotifyAuthService } from '@services';

import { FakeAtlas, provideFakeAtlas, testSong } from '../_atlas';

const LUCIO: TopArtist = { name: 'Lucio Dalla', genres: ['cantautori'] };
const RADIOHEAD: TopArtist = { name: 'Radiohead', genres: ['art rock'] };

/** A reading with a connection the test changes, and a Spotify whose answers the test sets. */
const reading = ({
  connected = true,
  scopes = [...SPOTIFY_SCOPES] as readonly string[],
  atlas = new FakeAtlas(),
} = {}): {
  listening: ListeningService;
  connection: WritableSignal<number>;
  topArtists: ReturnType<typeof vi.fn<SpotifyApiService['topArtists']>>;
  topTracks: ReturnType<typeof vi.fn<SpotifyApiService['topTracks']>>;
  likedTracks: ReturnType<typeof vi.fn<SpotifyApiService['likedTracks']>>;
} => {
  const connection = signal(1);
  const topArtists = vi.fn<SpotifyApiService['topArtists']>(() => Promise.resolve([LUCIO]));
  const topTracks = vi.fn<SpotifyApiService['topTracks']>(() =>
    Promise.resolve([{ title: 'Caruso', artists: ['Lucio Dalla'] }]),
  );
  const likedTracks = vi.fn<SpotifyApiService['likedTracks']>(() =>
    Promise.resolve([{ title: 'Piazza Grande', artists: ['Lucio Dalla'] }]),
  );
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SpotifyAuthService,
        useValue: {
          connected: signal(connected),
          connection,
          granted: (scope: string): boolean => scopes.includes(scope),
        },
      },
      { provide: SpotifyApiService, useValue: { topArtists, topTracks, likedTracks } },
      ...provideFakeAtlas(atlas),
    ],
  });
  return { listening: TestBed.inject(ListeningService), connection, topArtists, topTracks, likedTracks };
};

describe('Given the reading of what a person plays most on Spotify', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('Then without an account there is nothing to read, and an account without a permission asks for it', async () => {
    expect.assertions(6);

    const off = reading({ connected: false });
    expect(off.listening.state()).toBe('off');
    await off.listening.ensure();
    expect(off.topArtists).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const old = reading({ scopes: ['playlist-modify-private'] });
    expect(old.listening.state()).toBe('needsPermission');
    await old.listening.ensure();
    expect(old.topTracks).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const beforeLiked = reading({ scopes: ['playlist-modify-private', 'user-top-read'] });
    expect(beforeLiked.listening.state()).toBe('needsPermission');
    await beforeLiked.listening.ensure();
    expect(beforeLiked.likedTracks).not.toHaveBeenCalled();
  });

  it('Then the three periods and the liked songs are read once for every screen that asks, and kept', async () => {
    expect.assertions(9);

    const atlas = new FakeAtlas();
    const { listening, topArtists, topTracks, likedTracks } = reading({ atlas });
    expect(listening.state()).toBe('idle');
    const first = listening.ensure();
    const second = listening.ensure();
    expect(listening.state()).toBe('loading');
    await Promise.all([first, second]);
    await listening.ensure();

    expect(topArtists.mock.calls.map(([range]) => range)).toEqual([...TOP_RANGES]);
    expect(topTracks.mock.calls.map(([range]) => range)).toEqual([...TOP_RANGES]);
    expect(likedTracks).toHaveBeenCalledTimes(1);
    expect(listening.state()).toBe('ready');
    expect(listening.taste()).toEqual({
      artists: new Map([['luciodalla', expect.closeTo(2 * TOP_RANGES.length + LIKED_WEIGHT)]]),
      songs: new Set(['caruso|luciodalla', 'piazzagrande|luciodalla']),
      families: ['songwriters'],
    });
    await listening.retry();
    expect(topArtists).toHaveBeenCalledTimes(3);
    // The map of the artists comes meanwhile, for the playlist.
    expect(atlas.map).toHaveBeenCalledTimes(1);
  });

  it('Then one failed call fails the whole reading, which is read again only when asked', async () => {
    expect.assertions(6);

    const { listening, topArtists, topTracks, likedTracks } = reading();
    topTracks.mockRejectedValueOnce(new SpotifyError('notAllowed'));
    likedTracks.mockReturnValueOnce(new Promise(() => undefined));
    await listening.ensure();
    expect(listening.state()).toBe('failed');
    // The liked songs still being read stop with it.
    expect(likedTracks.mock.calls[0]?.[0]?.aborted).toBe(true);
    expect(listening.taste()).toBeUndefined();
    await listening.ensure();
    expect(topArtists).toHaveBeenCalledTimes(3);

    await listening.retry();
    expect(topArtists).toHaveBeenCalledTimes(6);
    expect(listening.state()).toBe('ready');
  });

  it('Then liked songs that fail fail the whole reading too', async () => {
    expect.assertions(2);

    const { listening, likedTracks } = reading();
    likedTracks.mockRejectedValueOnce(new SpotifyError('quota'));
    await listening.ensure();
    expect(listening.state()).toBe('failed');
    await listening.retry();
    expect(listening.state()).toBe('ready');
  });

  it('Then a reading past its time fails, instead of waiting for ever, and ends the calls still running', async () => {
    expect.assertions(3);

    vi.useFakeTimers();
    const { listening, topArtists, likedTracks } = reading();
    topArtists.mockReturnValue(new Promise(() => undefined));
    likedTracks.mockReturnValue(new Promise(() => undefined));
    const read = listening.ensure();
    const stops = [...topArtists.mock.calls.map(([, stop]) => stop), likedTracks.mock.calls[0]?.[0]];
    await vi.advanceTimersByTimeAsync(LISTENING_BUDGET_MS - 1);
    expect([listening.state(), stops.map(stop => stop?.aborted)]).toEqual(['loading', [false, false, false, false]]);
    await vi.advanceTimersByTimeAsync(1);
    await read;
    expect(listening.state()).toBe('failed');
    // A new try after it runs alone: the calls of the reading that failed stop sending.
    expect(stops.map(stop => stop?.aborted)).toEqual([true, true, true, true]);
  });

  it('Then what was read for one connection is not taken for the next one', async () => {
    expect.assertions(4);

    const { listening, connection, topArtists } = reading();
    await listening.ensure();
    connection.set(2);
    expect(listening.state()).toBe('idle');
    expect(listening.taste()).toBeUndefined();
    await listening.ensure();
    expect(topArtists).toHaveBeenCalledTimes(6);
    expect(listening.state()).toBe('ready');
  });

  it('Then a reading forgotten, or overtaken by a newer connection, keeps nothing when it ends', async () => {
    expect.assertions(3);

    const { listening, connection, topArtists, topTracks, likedTracks } = reading();
    likedTracks.mockResolvedValue([]);
    let open = (): void => undefined;
    const gate = new Promise<void>(resolve => {
      open = resolve;
    });
    topTracks.mockResolvedValue([]);
    topArtists.mockImplementation(async () => {
      await gate;
      return [LUCIO];
    });
    const forgotten = listening.ensure();
    listening.clear();
    expect(listening.state()).toBe('idle');

    const overtaken = listening.ensure();
    connection.set(2);
    topArtists.mockResolvedValue([RADIOHEAD]);
    await listening.ensure();
    open();
    await Promise.all([forgotten, overtaken]);

    expect(listening.state()).toBe('ready');
    expect([...(listening.taste()?.artists.keys() ?? [])]).toEqual(['radiohead']);
  });

  it('Then an artist with no genres gets the families the atlas gives them, and an atlas that fails stops nothing', async () => {
    expect.assertions(3);

    const atlas = new FakeAtlas();
    atlas.songs.set([
      testSong('Caruso', [0, 0, 3, 0, 0, 0, 0, 0, 0, 0], { artist: 'Lucio Dalla', families: ['songwriters'] }),
    ]);
    const known = reading({ atlas });
    known.topArtists.mockResolvedValue([{ name: 'Lucio Dalla', genres: [] }]);
    await known.listening.ensure();
    expect(known.listening.taste()?.families).toEqual(['songwriters']);

    TestBed.resetTestingModule();
    const broken = new FakeAtlas();
    broken.ready.mockRejectedValue(new Error('offline'));
    broken.map.mockRejectedValue(new Error('offline'));
    broken.songs.set([]);
    const offline = reading({ atlas: broken });
    offline.topArtists.mockResolvedValue([{ name: 'Lucio Dalla', genres: [] }]);
    await offline.listening.ensure();
    expect(offline.listening.state()).toBe('ready');
    expect(offline.listening.taste()?.families).toEqual([]);
  });
});
