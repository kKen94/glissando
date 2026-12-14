import { type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MOODS, STORAGE_KEYS } from '@constants';
import { comparableName, songKey } from '@helpers';
import { type ListeningTaste, SpotifyError, type SpotifyTrack } from '@models';
import {
  FeedbackService,
  JourneyService,
  LanguageService,
  ListeningService,
  PathService,
  PlaylistService,
  SpotifyApiService,
  SpotifyAuthService,
} from '@services';

import { clearStorage } from '../_dom';
import { provideTestTranslations } from '../_translations';

const SADNESS = MOODS.findIndex(mood => mood.id === 'sadness');
const PEACE = MOODS.findIndex(mood => mood.id === 'peace');

/**
 * A fake Spotify: an account connected or not, searches and saves the test answers, and the person's listening as the
 * test sets it, unknown at first.
 */
const fakeSpotify = (
  connected = true,
): {
  findTrack: ReturnType<typeof vi.fn<SpotifyApiService['findTrack']>>;
  savePlaylist: ReturnType<typeof vi.fn<SpotifyApiService['savePlaylist']>>;
  taste: WritableSignal<ListeningTaste | undefined>;
} => {
  const taste = signal<ListeningTaste | undefined>(undefined);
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
      { provide: SpotifyAuthService, useValue: { connected: signal(connected) } },
      { provide: ListeningService, useValue: { taste } },
    ],
  });
  return { findTrack, savePlaylist, taste };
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
  playlist.build();
  return playlist;
};

describe('Given the playlist being made', () => {
  afterEach(() => {
    vi.useRealTimers();
    clearStorage();
  });

  describe('When it is built', () => {
    it('Then it has the usual size, each song with the face of its stop and a link to look for it', async () => {
      expect.assertions(6);

      fakeSpotify();
      const playlist = await sadToCalm();
      const [first] = playlist.songs();

      expect(playlist.songs()).toHaveLength(20);
      expect(playlist.minutes()).toBe(80);
      expect(first?.face).toBe('😢');
      expect(playlist.songs().at(-1)?.face).toBe('😌');
      expect(first?.track).toBeUndefined();
      expect(first?.link).toBe(
        `https://open.spotify.com/search/${encodeURIComponent(`${first?.song.title} ${first?.song.artist}`)}`,
      );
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

    playlist.resize(3);
    expect(playlist.songs()).toHaveLength(6);
    playlist.resize(99);
    expect(playlist.songs()).toHaveLength(50);
    playlist.resize(12.4);
    expect(playlist.size()).toBe(12);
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

      expect(playlist.change(4)).toBe(true);
      expect(playlist.songs()[4]?.song).not.toBe(before);
      expect(feedback.changed().has(songKey(before ?? { title: '', artist: '' }))).toBe(true);
      playlist.undo();
      expect(playlist.songs()[4]?.song).toBe(before);
      expect(feedback.changed().size).toBe(0);
      playlist.undo();
      expect(playlist.songs()[4]?.song).toBe(before);
    });

    it('Then a song with nothing left to take its place stays, and is not avoided', async () => {
      expect.assertions(3);

      fakeSpotify();
      const playlist = await sadToCalm();
      vi.spyOn(TestBed.inject(PathService), 'replacement').mockReturnValue(undefined);

      expect(playlist.change(0)).toBe(false);
      expect(TestBed.inject(FeedbackService).changed().size).toBe(0);
      expect(playlist.change(99)).toBe(false);
    });
  });

  describe('When the songs are looked up on Spotify', () => {
    it('Then each song gets its link and cover, and a song Spotify lacks keeps its search link', async () => {
      expect.assertions(4);

      const { findTrack } = fakeSpotify();
      const playlist = await sadToCalm();
      const missing = playlist.songs()[1]?.song.title;
      findTrack.mockImplementation(title =>
        Promise.resolve(
          title === missing ? null : { uri: `spotify:track:${title}`, url: `https://t/${title}`, cover: 'c' },
        ),
      );

      await playlist.lookUp();
      await playlist.lookUp();

      expect(findTrack).toHaveBeenCalledTimes(20);
      expect(playlist.songs()[0]?.link).toBe(`https://t/${playlist.songs()[0]?.song.title}`);
      expect(playlist.songs()[1]?.track).toBeNull();
      expect(playlist.songs()[1]?.link).toContain('https://open.spotify.com/search/');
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
        songs: new Set([first?.key ?? '']),
        artists: new Set([comparableName(second?.song.artist ?? '')]),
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

      taste.set({ songs: new Set(), artists: new Set(['lucio dalla']), families: ['songwriters'] });
      playlist.build();
      expect(playlist.withListening()).toBe(true);

      TestBed.resetTestingModule();
      fakeSpotify();
      expect(TestBed.inject(PlaylistService).withListening()).toBe(true);
      TestBed.resetTestingModule();
      sessionStorage.setItem(STORAGE_KEYS.playlist, JSON.stringify({ songs: [], listening: 'yes' }));
      fakeSpotify();
      expect(TestBed.inject(PlaylistService).withListening()).toBe(false);
    });

    it('Then the songs they play most come before others as near the path', async () => {
      expect.assertions(2);

      const { taste } = fakeSpotify();
      const plan = vi.spyOn(PathService.prototype, 'plan');
      taste.set({ songs: new Set(['Caruso — Lucio Dalla']), artists: new Set(['lucio dalla']), families: [] });
      await sadToCalm();

      const preferences = plan.mock.calls.at(-1)?.[0].preferences;
      expect(preferences?.listenedSongs).toEqual(new Set(['Caruso — Lucio Dalla']));
      expect(preferences?.listenedArtists).toEqual(new Set(['lucio dalla']));
    });
  });

  describe('When the page opens again in the same tab', () => {
    it('Then the playlist comes back as it was, saved or not', async () => {
      expect.assertions(5);

      fakeSpotify();
      const playlist = await sadToCalm();
      playlist.rename('Evening');
      playlist.resize(8);
      await playlist.save();
      const songs = playlist.songs().map(planned => planned.key);
      TestBed.resetTestingModule();
      fakeSpotify();
      const again = TestBed.inject(PlaylistService);

      expect(again.songs().map(planned => planned.key)).toEqual(songs);
      expect(again.size()).toBe(8);
      expect(again.name()).toBe('Evening');
      expect(again.saved()?.count).toBe(8);
      again.reset();
      expect([again.songs(), again.saved(), again.size()]).toEqual([[], undefined, 20]);
    });

    it('Then what is broken or unknown in the browser is left out', () => {
      sessionStorage.setItem(
        STORAGE_KEYS.playlist,
        JSON.stringify({
          songs: ['Black — Pearl Jam', 'Unknown — Nobody', 7],
          size: 'big',
          made: 'today',
          saved: { name: 1 },
        }),
      );
      fakeSpotify();
      const playlist = TestBed.inject(PlaylistService);

      expect(playlist.songs().map(planned => planned.key)).toEqual(['Black — Pearl Jam']);
      expect(playlist.size()).toBe(20);
      expect(playlist.saved()).toBeUndefined();
      expect(playlist.name()).toMatch(/ · \d+ \w+/);
      TestBed.resetTestingModule();
      sessionStorage.setItem(STORAGE_KEYS.playlist, '"nonsense"');
      fakeSpotify();
      expect(TestBed.inject(PlaylistService).songs()).toEqual([]);
    });
  });
});
