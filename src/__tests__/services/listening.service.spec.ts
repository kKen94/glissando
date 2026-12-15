import { type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LISTENING_BUDGET_MS, SPOTIFY_SCOPES, TOP_RANGES } from '@constants';
import { type ListenedTrack, SpotifyError, type TopArtist, type TopRange } from '@models';
import { ListeningService, SpotifyApiService, SpotifyAuthService } from '@services';

const LUCIO: TopArtist = { name: 'Lucio Dalla', genres: ['cantautori'] };
const RADIOHEAD: TopArtist = { name: 'Radiohead', genres: ['art rock'] };

/** A reading with a connection the test changes, and a Spotify whose answers the test sets. */
const reading = ({ connected = true, scopes = [...SPOTIFY_SCOPES] as readonly string[] } = {}): {
  listening: ListeningService;
  connection: WritableSignal<number>;
  topArtists: ReturnType<typeof vi.fn<(range: TopRange) => Promise<readonly TopArtist[]>>>;
  topTracks: ReturnType<typeof vi.fn<(range: TopRange) => Promise<readonly ListenedTrack[]>>>;
  likedTracks: ReturnType<typeof vi.fn<() => Promise<readonly ListenedTrack[]>>>;
} => {
  const connection = signal(1);
  const topArtists = vi.fn<(range: TopRange) => Promise<readonly TopArtist[]>>(() => Promise.resolve([LUCIO]));
  const topTracks = vi.fn<(range: TopRange) => Promise<readonly ListenedTrack[]>>(() =>
    Promise.resolve([{ title: 'Caruso', artists: ['Lucio Dalla'] }]),
  );
  const likedTracks = vi.fn<() => Promise<readonly ListenedTrack[]>>(() =>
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
    expect.assertions(8);

    const { listening, topArtists, topTracks, likedTracks } = reading();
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
      artists: new Set(['luciodalla']),
      songs: new Set(['Caruso — Lucio Dalla', 'Piazza Grande — Lucio Dalla']),
      families: ['songwriters'],
    });
    await listening.retry();
    expect(topArtists).toHaveBeenCalledTimes(3);
  });

  it('Then one failed call fails the whole reading, which is read again only when asked', async () => {
    expect.assertions(5);

    const { listening, topArtists, topTracks } = reading();
    topTracks.mockRejectedValueOnce(new SpotifyError('notAllowed'));
    await listening.ensure();
    expect(listening.state()).toBe('failed');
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

  it('Then a reading past its time fails, instead of waiting for ever', async () => {
    expect.assertions(2);

    vi.useFakeTimers();
    const { listening, topArtists } = reading();
    topArtists.mockReturnValue(new Promise(() => undefined));
    const read = listening.ensure();
    await vi.advanceTimersByTimeAsync(LISTENING_BUDGET_MS - 1);
    expect(listening.state()).toBe('loading');
    await vi.advanceTimersByTimeAsync(1);
    await read;
    expect(listening.state()).toBe('failed');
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
    expect(listening.taste()?.artists).toEqual(new Set(['radiohead']));
  });
});
