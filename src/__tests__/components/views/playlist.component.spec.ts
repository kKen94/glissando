import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MOODS } from '@constants';
import { type AtlasSong, SpotifyError, type SpotifyTrack } from '@models';
import {
  ClipboardService,
  JourneyService,
  PathService,
  PlaylistService,
  SpotifyApiService,
  ToastService,
} from '@services';
import { PlaylistComponent } from '@views';

import {
  type Screen,
  byAutomation,
  clearStorage,
  forgetMedia,
  hasAutomation,
  showScreen,
  tap,
  textOf,
  useMedia,
} from '../../_dom';
import { FakeListening, provideListening } from '../../_listening';
import { storeConnection } from '../../_spotify';
import { TRANSLATIONS, textIn } from '../../_translations';

const SADNESS = MOODS.findIndex(mood => mood.id === 'sadness');
const PEACE = MOODS.findIndex(mood => mood.id === 'peace');

/** The moods of a playlist from sad to calm, and the playlist made from them. */
const makePlaylist = (): void => {
  const journey = TestBed.inject(JourneyService);
  journey.stepFace('feel', SADNESS);
  journey.stepFace('goal', PEACE);
  TestBed.inject(PlaylistService).build();
};

/** A Spotify that has every song but the second of the playlist, each with a cover. */
const fakeApi = {
  provide: SpotifyApiService,
  useValue: {
    findTrack: (title: string): Promise<SpotifyTrack | null> =>
      Promise.resolve(
        title === TestBed.inject(PlaylistService).songs()[1]?.song.title
          ? null
          : { uri: `spotify:track:${title}`, url: `https://t/${title}`, cover: 'https://i/c.jpg' },
      ),
    savePlaylist: vi.fn(),
  },
};

const playlistScreen = async (
  setUp: () => void = () => undefined,
  connected = false,
  listening?: FakeListening,
): Promise<Screen<PlaylistComponent>> =>
  showScreen(PlaylistComponent, {
    providers: [fakeApi, ...(listening ? [provideListening(listening)] : [])],
    setUp: () => {
      if (connected) {
        storeConnection();
      }
      makePlaylist();
      setUp();
    },
  });

const toast = (): string | undefined => TestBed.inject(ToastService).current()?.text;

const setInput = async (screen: Screen<PlaylistComponent>, id: string, value: string): Promise<void> => {
  const input = byAutomation<HTMLInputElement>(screen.page, id);
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await screen.fixture.whenStable();
};

describe('Given the screen of the playlist', () => {
  afterEach(() => {
    forgetMedia();
    clearStorage();
  });

  it('Then it shows the songs from the start to the arrival, with the length of the playlist', async () => {
    expect.assertions(4);

    const { page } = await playlistScreen();

    expect(page.querySelectorAll('.track')).toHaveLength(20);
    expect(textOf(page, 'playlist-length')).toBe('20 songs · about 1 h 20 min');
    expect(byAutomation<HTMLInputElement>(page, 'playlist-name').value).toMatch(/^😢 → 😌 · /);
    expect(page.querySelector('.band')?.textContent?.replace(/\s+/g, '')).toBe('😢😌');
  });

  it('Then the slider changes the number of songs, and the length says it in minutes or hours', async () => {
    expect.assertions(3);

    const screen = await playlistScreen();

    await setInput(screen, 'playlist-size', '15');
    expect(textOf(screen.page, 'playlist-length')).toBe('15 songs · about 1 h');
    await setInput(screen, 'playlist-size', '6');
    expect(textOf(screen.page, 'playlist-length')).toBe('6 songs · about 24 min');
    expect(screen.page.querySelectorAll('.track')).toHaveLength(6);
  });

  it('Then a name typed is kept, and events from elsewhere are ignored', async () => {
    expect.assertions(2);

    const screen = await playlistScreen();

    await setInput(screen, 'playlist-name', 'Evening');
    screen.fixture.componentInstance['rename'](new Event('input'));
    screen.fixture.componentInstance['resize'](new Event('input'));

    expect(TestBed.inject(PlaylistService).name()).toBe('Evening');
    expect(TestBed.inject(PlaylistService).size()).toBe(20);
  });

  describe('When the person gives a 👍 or a 👎', () => {
    it('Then the first 👍 says what it does, and the next ones say nothing', async () => {
      expect.assertions(4);

      const { fixture, page } = await playlistScreen();
      const likes = page.querySelectorAll<HTMLButtonElement>('[data-automation="like"]');

      likes[0]?.click();
      await fixture.whenStable();
      expect(likes[0]?.getAttribute('aria-pressed')).toBe('true');
      expect(toast()).toBe('playlist.liked');
      TestBed.inject(ToastService).dismiss();
      likes[0]?.click();
      likes[1]?.click();
      await fixture.whenStable();
      expect(likes[0]?.getAttribute('aria-pressed')).toBe('false');
      expect(toast()).toBeUndefined();
    });

    it('Then a 👎 changes the song, and the message can take it back', async () => {
      expect.assertions(3);

      const { fixture, page } = await playlistScreen();
      const before = page.querySelector('.track b')?.textContent;

      page.querySelector<HTMLButtonElement>('[data-automation="change"]')?.click();
      await fixture.whenStable();
      expect(page.querySelector('.track b')?.textContent).not.toBe(before);
      expect(toast()).toBe('playlist.changed');
      // The message lives in the frame of the screens: its undo is called as its button would.
      TestBed.inject(ToastService).current()?.undo?.();
      await fixture.whenStable();
      expect(page.querySelector('.track b')?.textContent).toBe(before);
    });

    it('Then a 👎 with no song left to take its place says so', async () => {
      expect.assertions(1);

      const { fixture, page } = await playlistScreen(() => {
        vi.spyOn(TestBed.inject(PathService), 'replacement').mockReturnValue(undefined);
      });
      page.querySelector<HTMLButtonElement>('[data-automation="change"]')?.click();
      await fixture.whenStable();

      expect(toast()).toBe('playlist.noMoreSongs');
    });
  });

  describe('When the person has no Spotify account connected', () => {
    it('Then the list is copied as text, or the person is told to copy it by hand', async () => {
      expect.assertions(3);

      const copy = vi.fn<ClipboardService['copy']>().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      const { fixture } = await playlistScreen(() => Object.assign(TestBed.inject(ClipboardService), { copy }));

      await tap(fixture, 'copy-list');
      expect(copy.mock.calls[0]?.[0]).toMatch(/^😢 → 😌 · .+\n\n1\. /);
      expect(toast()).toBe('playlist.copied');
      await tap(fixture, 'copy-list');
      expect(toast()).toBe('common.copyFailTouch');
    });

    it('Then a mouse is told to copy by hand with its own words', async () => {
      expect.assertions(1);

      useMedia({ fine: true });
      const copy = vi.fn<ClipboardService['copy']>().mockResolvedValue(false);
      const { fixture } = await playlistScreen(() => Object.assign(TestBed.inject(ClipboardService), { copy }));
      await tap(fixture, 'copy-list');

      expect(toast()).toBe('common.copyFailMouse');
    });

    it('Then the hint leads to the key, and the choice of Spotify is remembered', async () => {
      expect.assertions(2);

      const { fixture, navigate } = await playlistScreen();
      await tap(fixture, 'connect');

      expect(navigate).toHaveBeenCalledWith(['key']);
      expect(TestBed.inject(JourneyService).mode()).toBe('spotify');
    });

    it('Then songs show placeholder covers, and a wide window keeps the action beside the list', async () => {
      expect.assertions(3);

      useMedia({ wide: true });
      const { page } = await playlistScreen();

      expect(page.querySelector('img.cover')).toBeNull();
      expect(page.querySelector('.side [data-automation="copy-list"]')).not.toBeNull();
      expect(page.querySelector('.bar')).toBeNull();
    });
  });

  describe('When the person has a Spotify account connected', () => {
    it('Then the songs get their covers, a song Spotify lacks says so, and there is no hint', async () => {
      expect.assertions(3);

      const { fixture, page } = await playlistScreen(() => undefined, true);
      await vi.waitFor(async () => {
        await fixture.whenStable();
        if (page.querySelectorAll('img.cover').length < 19) {
          throw new Error('Covers not there yet');
        }
      });

      expect(page.querySelectorAll('img.cover')).toHaveLength(19);
      expect(byAutomation(page, 'track-1').textContent).toContain(TRANSLATIONS.en['playlist.missing']);
      expect(hasAutomation(page, 'connect')).toBe(false);
    });

    it('Then adding saves the playlist and goes to the last screen', async () => {
      expect.assertions(2);

      const { fixture, navigate } = await playlistScreen(() => {
        vi.spyOn(TestBed.inject(PlaylistService), 'save').mockResolvedValue({ name: 'n', url: 'u', count: 20 });
      }, true);
      await tap(fixture, 'add');
      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledWith(['done']);
      expect(byAutomation<HTMLButtonElement>(fixture.nativeElement as HTMLElement, 'add').disabled).toBe(false);
    });

    it.each([
      [new SpotifyError('notConnected'), 'playlist.reconnect'],
      [new SpotifyError('quota'), 'playlist.failed'],
      [new Error('boom'), 'playlist.failed'],
    ])('Then a failure to save says what to do (%s)', async (error, text) => {
      expect.assertions(1);

      const { fixture } = await playlistScreen(() => {
        vi.spyOn(TestBed.inject(PlaylistService), 'save').mockRejectedValue(error);
      }, true);
      await tap(fixture, 'add');
      await fixture.whenStable();

      expect(toast()).toBe(text);
    });

    it('Then the button says it is adding while it does', async () => {
      expect.assertions(1);

      const { fixture, page } = await playlistScreen(() => {
        vi.spyOn(TestBed.inject(PlaylistService), 'save').mockReturnValue(new Promise(() => undefined));
      }, true);
      await tap(fixture, 'add');

      expect(textOf(page, 'add')).toBe(TRANSLATIONS.en['playlist.adding']);
    });
  });

  it('Then a placeholder cover mixes the two strongest faces of a song, or the first face of a song without any', async () => {
    expect.assertions(3);

    const { fixture } = await playlistScreen();
    const song = (moods: number[]): AtlasSong => ({
      title: 't',
      artist: 'a',
      moods,
      families: [],
      decade: null,
      lyrics: null,
    });
    const placeholder = (moods: number[]): string => fixture.componentInstance['placeholder'](song(moods), 0);

    expect(placeholder([0, 3, 1])).toContain(`linear-gradient(135deg, ${MOODS[1].color}, ${MOODS[2].color})`);
    expect(placeholder([0, 2])).toContain(`linear-gradient(135deg, ${MOODS[1].color}, ${MOODS[1].color})`);
    expect(placeholder([])).toContain(`linear-gradient(135deg, ${MOODS[0].color}, ${MOODS[0].color})`);
  });

  describe('When Spotify is connected and the listening is read', () => {
    it('Then a playlist made before the listening was read can be made again with it, once', async () => {
      expect.assertions(4);

      const listening = new FakeListening();
      listening.state.set('loading');
      const screen = await playlistScreen(undefined, true, listening);
      expect(textOf(screen.page, 'listening-reading')).toBe(TRANSLATIONS.en['listening.reading']);

      listening.ready({ families: ['songwriters'] });
      await screen.fixture.whenStable();
      expect(textOf(screen.page, 'listening-rebuild')).toContain(TRANSLATIONS.en['listening.rebuild']);
      await tap(screen.fixture, 'rebuild');

      expect(toast()).toBe('playlist.rebuilt');
      expect(hasAutomation(screen.page, 'listening-rebuild')).toBe(false);
    });

    it('Then a song the person plays says so, on screen and to a screen reader, with Spotify lacking it too', async () => {
      expect.assertions(4);

      const listening = new FakeListening().ready();
      const screen = await playlistScreen(undefined, true, listening);
      const [first, second] = TestBed.inject(PlaylistService).songs();
      listening.ready({ songs: new Set([first?.key ?? '']), artists: new Set(['nobody']) });
      await screen.fixture.whenStable();

      const top = textIn('en', 'playlist.topSong');
      const row = byAutomation(screen.page, 'track-0');
      expect(row.querySelector('[data-automation="track-note"]')?.textContent?.trim()).toBe(top);
      expect(row.querySelector('a')?.getAttribute('aria-label')).toBe(
        `${first?.song.title}, ${first?.song.artist}, ${top}. ${textIn('en', 'playlist.open')}`,
      );

      listening.ready({ songs: new Set([second?.key ?? '']) });
      await screen.fixture.whenStable();
      expect(byAutomation(screen.page, 'track-1').querySelector('small')?.textContent?.trim()).toBe(
        `${top} · ${textIn('en', 'playlist.missing')}`,
      );
      expect(byAutomation(screen.page, 'track-1').querySelector('small')?.classList.contains('familiar')).toBe(true);
    });
  });
});
