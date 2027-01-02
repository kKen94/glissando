import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MOODS, SIZE_SETTLE_MS } from '@constants';
import { trackPair } from '@helpers';
import { type AtlasSong, SpotifyError } from '@models';
import { ClipboardService, JourneyService, PlaylistService, SpotifyApiService, ToastService } from '@services';
import { PlaylistComponent } from '@views';

import { FakeAtlas, FakeDiscovery, levels, offlineAtlas, provideFakeAtlas, testSong } from '../../_atlas';

import {
  type Screen,
  byAutomation,
  clearStorage,
  facesIn,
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
const JOY = MOODS.findIndex(mood => mood.id === 'joy');

/** The moods of a playlist from sad to calm. */
const sadToCalm = (): void => {
  const journey = TestBed.inject(JourneyService);
  journey.stepFace('feel', SADNESS);
  journey.stepFace('goal', PEACE);
};

/** A Spotify that has every song but the second of the playlist, each with a cover. */
const fakeApi = {
  provide: SpotifyApiService,
  // The injector of the test: a search still running when it ends finds nothing there, and stops.
  deps: [Injector],
  useFactory: (injector: Injector): Partial<SpotifyApiService> => ({
    findTrack: title =>
      Promise.resolve(
        title === injector.get(PlaylistService).songs()[1]?.song.title
          ? null
          : { uri: `spotify:track:${title}`, url: `https://t/${title}`, cover: 'https://i/c.jpg' },
      ),
    savePlaylist: vi.fn(),
  }),
};

const playlistScreen = async (
  setUp: () => void = () => undefined,
  connected = false,
  listening?: FakeListening,
  atlas = new FakeAtlas(),
  discovery = new FakeDiscovery(),
): Promise<Screen<PlaylistComponent>> =>
  showScreen(PlaylistComponent, {
    providers: [fakeApi, ...provideFakeAtlas(atlas, discovery), ...(listening ? [provideListening(listening)] : [])],
    setUp: async () => {
      if (connected) {
        storeConnection();
      }
      sadToCalm();
      await TestBed.inject(PlaylistService).build();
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

/** Moves the size slider to a number, without letting it go. */
const slideTo = (screen: Screen<PlaylistComponent>, value: number): void => {
  const slider = byAutomation<HTMLInputElement>(screen.page, 'playlist-size');
  slider.value = String(value);
  slider.dispatchEvent(new Event('input'));
};

/** Lets the size slider go, as the end of a drag or a key does. */
const letGo = async (screen: Screen<PlaylistComponent>): Promise<void> => {
  byAutomation(screen.page, 'playlist-size').dispatchEvent(new Event('change'));
  await screen.fixture.whenStable();
};

describe('Given the screen of the playlist', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    forgetMedia();
    clearStorage();
  });

  it('Then it shows the songs from the start to the arrival, with the length of the playlist', async () => {
    expect.assertions(5);

    const { page } = await playlistScreen();

    expect(page.querySelectorAll('.track')).toHaveLength(20);
    expect(textOf(page, 'playlist-length')).toBe('20 songs · about 1 h 20 min');
    expect(byAutomation<HTMLInputElement>(page, 'playlist-name').value).toMatch(/^💧 → 🪷 · /);
    expect(facesIn(byAutomation(page, 'band'))).toEqual(['sadness', 'peace']);
    const { songs } = TestBed.inject(PlaylistService);
    expect(facesIn(byAutomation(page, 'tracks'))).toEqual(songs().map(({ face }) => MOODS[face]?.id));
  });

  it('Then the slider changes the number of songs, and the length says it in minutes or hours', async () => {
    expect.assertions(3);

    const screen = await playlistScreen();

    slideTo(screen, 15);
    await letGo(screen);
    expect(textOf(screen.page, 'playlist-length')).toBe('15 songs · about 1 h');
    slideTo(screen, 6);
    await letGo(screen);
    expect(textOf(screen.page, 'playlist-length')).toBe('6 songs · about 24 min');
    expect(screen.page.querySelectorAll('.track')).toHaveLength(6);
  });

  it('Then with few songs that suit, a line under the slider says why it is shorter, and goes with a size they fill', async () => {
    expect.assertions(4);

    // Three songs by each of eight artists: a playlist of twenty takes two of each at most.
    const atlas = new FakeAtlas();
    atlas.songs.set(
      Array.from({ length: 24 }, (_, at) =>
        testSong(`Song ${at}`, levels(at % 2 === 0 ? { sadness: 3 } : { peace: 3 }), { artist: `Artist ${at % 8}` }),
      ),
    );
    const screen = await playlistScreen(undefined, false, undefined, atlas);
    // The region stays, so a screen reader says the line as it comes.
    const region = screen.page.querySelector('.side [role="status"]');

    expect(textOf(screen.page, 'shorter')).toBe(textIn('en', 'playlist.shorter'));
    expect(region?.contains(byAutomation(screen.page, 'shorter'))).toBe(true);
    slideTo(screen, 6);
    await letGo(screen);
    expect(hasAutomation(screen.page, 'shorter')).toBe(false);
    expect(screen.page.querySelector('.side [role="status"]')).toBe(region);
  });

  describe('When the slider is dragged', () => {
    it('Then the count follows it at once, and the list is planned once, when the slider rests', async () => {
      expect.assertions(5);

      const screen = await playlistScreen();
      const resize = vi.spyOn(TestBed.inject(PlaylistService), 'resize');
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

      for (let size = 21; size <= 30; size += 1) {
        slideTo(screen, size);
        await vi.advanceTimersByTimeAsync(SIZE_SETTLE_MS / 5);
      }
      screen.fixture.detectChanges();
      expect(textOf(screen.page, 'playlist-length')).toBe('30 songs · about 2 h');
      expect([resize.mock.calls.length, screen.page.querySelectorAll('.track').length]).toEqual([0, 20]);

      await vi.advanceTimersByTimeAsync(SIZE_SETTLE_MS);
      screen.fixture.detectChanges();
      expect(resize.mock.calls).toEqual([[30]]);
      expect(screen.page.querySelectorAll('.track')).toHaveLength(30);
      expect(textOf(screen.page, 'playlist-length')).toBe('30 songs · about 2 h');
    });

    it('Then letting it go plans the list at once, and a number picked while it is planned keeps showing', async () => {
      expect.assertions(3);

      const screen = await playlistScreen();
      const playlist = TestBed.inject(PlaylistService);
      let planned: () => void = () => undefined;
      // The first plan takes its time, as while the atlas downloads.
      vi.spyOn(playlist, 'resize').mockImplementationOnce(
        size =>
          new Promise(resolve => {
            planned = () => {
              playlist.size.set(size);
              resolve();
            };
          }),
      );

      slideTo(screen, 10);
      await letGo(screen);
      slideTo(screen, 12);
      planned();
      await screen.fixture.whenStable();
      expect(textOf(screen.page, 'playlist-length')).toBe('12 songs · about 48 min');
      await letGo(screen);
      expect(playlist.songs()).toHaveLength(12);
      expect(textOf(screen.page, 'playlist-length')).toBe('12 songs · about 48 min');
    });
  });

  it('Then a name typed is kept, and events from elsewhere are ignored', async () => {
    expect.assertions(3);

    const screen = await playlistScreen();
    const resize = vi.spyOn(TestBed.inject(PlaylistService), 'resize');

    await setInput(screen, 'playlist-name', 'Evening');
    screen.fixture.componentInstance['rename'](new Event('input'));
    screen.fixture.componentInstance['pickSize'](new Event('input'));
    // A slider let go without having moved asks for nothing.
    await letGo(screen);

    expect(TestBed.inject(PlaylistService).name()).toBe('Evening');
    expect(TestBed.inject(PlaylistService).size()).toBe(20);
    expect(resize).not.toHaveBeenCalled();
  });

  it('Then the band and the faces stay those of the moods the playlist was made for, as the moods change', async () => {
    expect.assertions(2);

    const { fixture, page } = await playlistScreen();
    const faces = facesIn(byAutomation(page, 'tracks'));
    TestBed.inject(JourneyService).stepFace('feel', JOY);
    TestBed.inject(JourneyService).stepFace('goal', JOY);
    await fixture.whenStable();

    expect(facesIn(byAutomation(page, 'band'))).toEqual(['sadness', 'peace']);
    expect(facesIn(byAutomation(page, 'tracks'))).toEqual(faces);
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
      expect.assertions(4);

      const { fixture, page } = await playlistScreen();
      const before = page.querySelector('.track b')?.textContent;

      page.querySelector<HTMLButtonElement>('[data-automation="change"]')?.click();
      await fixture.whenStable();
      expect(page.querySelector('.track b')?.textContent).not.toBe(before);
      // The button tapped went with its song: the person goes on from the one of the new song.
      expect(document.activeElement).toBe(page.querySelector('[data-automation="change"]'));
      expect(toast()).toBe('playlist.changed');
      // The message lives in the frame of the screens: its undo is called as its button would.
      TestBed.inject(ToastService).current()?.undo?.();
      await fixture.whenStable();
      expect(page.querySelector('.track b')?.textContent).toBe(before);
    });

    it('Then a 👎 with no song left to take its place says so', async () => {
      expect.assertions(1);

      const { fixture, page } = await playlistScreen(() => {
        vi.spyOn(TestBed.inject(PlaylistService), 'change').mockResolvedValue(false);
      });
      page.querySelector<HTMLButtonElement>('[data-automation="change"]')?.click();
      await fixture.whenStable();

      expect(toast()).toBe('playlist.noMoreSongs');
    });
  });

  describe('When the person taps the face of a song', () => {
    /** Opens the ten faces under the song at a place of the list. */
    const openFaces = async ({ page, fixture }: Screen<PlaylistComponent>, place: number): Promise<HTMLElement> => {
      const face = page.querySelectorAll<HTMLButtonElement>('[data-automation="face"]')[place] as HTMLButtonElement;
      face.click();
      await fixture.whenStable();
      return face;
    };

    it('Then the ten faces open under it, one song at a time, and close with a second tap or Escape', async () => {
      expect.assertions(6);

      const screen = await playlistScreen();
      const { page, fixture } = screen;
      const first = await openFaces(screen, 0);
      expect([first.getAttribute('aria-expanded'), first.getAttribute('aria-label')]).toEqual([
        'true',
        'Face: sadness. Change it',
      ]);
      const second = await openFaces(screen, 1);
      expect(page.querySelectorAll('gls-face-picker')).toHaveLength(1);
      expect(page.querySelectorAll('.track')[1]?.querySelector('gls-face-picker')).not.toBeNull();
      byAutomation(page, 'pick-joy').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();
      expect(page.querySelector('gls-face-picker')).toBeNull();
      expect(document.activeElement).toBe(second);
      await openFaces(screen, 0);
      await openFaces(screen, 0);
      expect(page.querySelector('gls-face-picker')).toBeNull();
    });

    it('Then a face of its stop stays on it, the message says so, and the line about the faces goes', async () => {
      expect.assertions(6);

      const screen = await playlistScreen();
      const { page } = screen;
      const title = page.querySelector('.track b')?.textContent;
      expect(textOf(page, 'face-hint')).toBe(textIn('en', 'playlist.face.hint'));
      await openFaces(screen, 0);
      await tap(screen.fixture, 'pick-sadness');

      expect(page.querySelector('.track b')?.textContent).toBe(title);
      expect(page.querySelector('.stage')?.classList.contains('corrected')).toBe(true);
      expect(TestBed.inject(ToastService).current()).toMatchObject({
        text: 'playlist.face.kept',
        face: { id: 'sadness' },
      });
      expect(hasAutomation(page, 'face-hint')).toBe(false);
      expect(document.activeElement).toBe(page.querySelector('.stage'));
    });

    it('Then a face of another mood changes the song, and the message can take both back', async () => {
      expect.assertions(5);

      const screen = await playlistScreen();
      const { page, fixture } = screen;
      const title = page.querySelector('.track b')?.textContent;
      await openFaces(screen, 0);
      await tap(screen.fixture, 'pick-joy');

      expect(page.querySelector('.track b')?.textContent).not.toBe(title);
      expect(toast()).toBe('playlist.face.moved');
      expect(document.activeElement).toBe(page.querySelector('.stage'));
      TestBed.inject(ToastService).current()?.undo?.();
      await fixture.whenStable();
      expect(page.querySelector('.track b')?.textContent).toBe(title);
      expect(page.querySelector('.stage')?.classList.contains('corrected')).toBe(false);
    });

    it('Then a song nobody read no longer says its mood comes from the sound: the person said it', async () => {
      expect.assertions(2);

      const atlas = new FakeAtlas();
      atlas.songs.update(songs => songs.map(song => ({ ...song, read: false })));
      const screen = await playlistScreen(undefined, false, undefined, atlas);
      const note = (): string | undefined =>
        screen.page.querySelector('.track')?.querySelector('[data-automation="track-note"]')?.textContent?.trim();

      expect(note()).toBe(textIn('en', 'playlist.soundOnly'));
      await openFaces(screen, 0);
      await tap(screen.fixture, 'pick-sadness');
      expect(note()).toBeUndefined();
    });
  });

  describe('When the person has no Spotify account connected', () => {
    it('Then the list is copied as text, or the person is told to copy it by hand', async () => {
      expect.assertions(3);

      const copy = vi.fn<ClipboardService['copy']>().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      const { fixture } = await playlistScreen(() => Object.assign(TestBed.inject(ClipboardService), { copy }));

      await tap(fixture, 'copy-list');
      expect(copy.mock.calls[0]?.[0]).toMatch(/^💧 → 🪷 · .+\n\n1\. /);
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
      // This Spotify lacks every song tried in the second place too.
      await TestBed.inject(PlaylistService).lookUp();
      await fixture.whenStable();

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
    const song = (moods: number[]): AtlasSong => testSong('t', moods);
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
      await TestBed.inject(PlaylistService).lookUp();
      const [first, second] = TestBed.inject(PlaylistService).songs();
      listening.ready({
        songs: new Set([trackPair(first?.song.title ?? '', first?.song.artist ?? '')]),
        artists: new Map([['nobody', 1]]),
      });
      await screen.fixture.whenStable();

      const top = textIn('en', 'playlist.topSong');
      const row = byAutomation(screen.page, 'track-0');
      expect(row.querySelector('[data-automation="track-note"]')?.textContent?.trim()).toBe(top);
      expect(row.querySelector('a')?.getAttribute('aria-label')).toBe(
        `${first?.song.title}, ${first?.song.artist}, ${top}. ${textIn('en', 'playlist.open')}`,
      );

      listening.ready({ songs: new Set([trackPair(second?.song.title ?? '', second?.song.artist ?? '')]) });
      await screen.fixture.whenStable();
      expect(byAutomation(screen.page, 'track-1').querySelector('small')?.textContent?.trim()).toBe(
        `${top} · ${textIn('en', 'playlist.missing')}`,
      );
      expect(byAutomation(screen.page, 'track-1').querySelector('small')?.classList.contains('familiar')).toBe(true);
    });
  });

  describe('When the songs are being gathered', () => {
    it('Then the screen says it is looking for them, and nothing can be added or copied yet', async () => {
      expect.assertions(4);

      const discovery = new FakeDiscovery();
      discovery.discover.mockReturnValue(new Promise(() => undefined));
      const { page } = await showScreen(PlaylistComponent, {
        providers: [fakeApi, ...provideFakeAtlas(new FakeAtlas(), discovery)],
        setUp: () => {
          sadToCalm();
          void TestBed.inject(PlaylistService).build();
        },
      });

      expect(textOf(page, 'gathering')).toBe(TRANSLATIONS.en['playlist.gathering']);
      expect(byAutomation(page, 'gathering').getAttribute('role')).toBe('status');
      expect(byAutomation<HTMLButtonElement>(page, 'copy-list').disabled).toBe(true);
      expect(page.querySelectorAll('.track')).toHaveLength(0);
    });

    it('Then the count says the number of songs asked for, also as the slider moves, not a playlist of none', async () => {
      expect.assertions(2);

      const discovery = new FakeDiscovery();
      discovery.discover.mockReturnValue(new Promise(() => undefined));
      const screen = await showScreen(PlaylistComponent, {
        providers: [fakeApi, ...provideFakeAtlas(new FakeAtlas(), discovery)],
        setUp: () => {
          sadToCalm();
          void TestBed.inject(PlaylistService).build();
        },
      });

      expect(textOf(screen.page, 'playlist-length')).toBe('20 songs · about 1 h 20 min');
      slideTo(screen, 30);
      await letGo(screen);
      expect(textOf(screen.page, 'playlist-length')).toBe('30 songs · about 2 h');
    });

    it('Then with no songs at all it says why, and a new try downloads the atlas again and makes the playlist', async () => {
      expect.assertions(6);

      const atlas = offlineAtlas(1);
      const discovery = new FakeDiscovery();
      const screen = await playlistScreen(undefined, false, undefined, atlas, discovery);

      expect(textOf(screen.page, 'no-songs')).toContain(TRANSLATIONS.en['playlist.noSongs']);
      expect(byAutomation(screen.page, 'no-songs').getAttribute('role')).toBe('alert');
      expect(textOf(screen.page, 'playlist-length')).toBe('20 songs · about 1 h 20 min');
      await tap(screen.fixture, 'retry');
      await vi.waitFor(() => {
        if (screen.page.querySelectorAll('.track').length === 0) {
          throw new Error('Not made yet');
        }
      });
      await screen.fixture.whenStable();

      expect([atlas.load.mock.calls.length, discovery.discover.mock.calls.length]).toEqual([2, 2]);
      expect(screen.page.querySelectorAll('.track')).toHaveLength(20);
      // The button went with the failure: the focus waits on the heading of the list, not at the top of the page.
      expect(document.activeElement?.textContent?.trim()).toBe(TRANSLATIONS.en['playlist.preview']);
    });

    it('Then a playlist made without the atlas says so, and a new try makes it with the atlas', async () => {
      expect.assertions(4);

      const atlas = offlineAtlas(1);
      const discovery = new FakeDiscovery();
      discovery.discover.mockResolvedValue({
        songs: [testSong('Found live', levels({ sadness: 3 }), { origin: 'live' })],
        near: [],
        failed: [],
      });
      const screen = await playlistScreen(undefined, false, undefined, atlas, discovery);

      expect(screen.page.querySelectorAll('.track')).toHaveLength(1);
      expect(textOf(screen.page, 'without-atlas')).toContain(TRANSLATIONS.en['playlist.withoutAtlas']);
      await tap(screen.fixture, 'retry-atlas');
      await vi.waitFor(() => {
        if (screen.page.querySelectorAll('.track').length < 20) {
          throw new Error('Not made yet');
        }
      });
      await screen.fixture.whenStable();

      expect(hasAutomation(screen.page, 'without-atlas')).toBe(false);
      expect(document.activeElement?.textContent?.trim()).toBe(TRANSLATIONS.en['playlist.preview']);
    });

    it('Then the services that did not answer in time are named, in the language of the page', async () => {
      expect.assertions(1);

      const discovery = new FakeDiscovery();
      discovery.discover.mockResolvedValue({ songs: [], near: [], failed: ['ListenBrainz', 'ReccoBeats'] });
      const { page } = await playlistScreen(undefined, false, undefined, new FakeAtlas(), discovery);

      expect(textOf(page, 'late-sources')).toBe(
        textIn('en', 'playlist.late').replace('{{sources}}', 'ListenBrainz and ReccoBeats'),
      );
    });

    it('Then a browser that cannot write lists names them too, and shows the songs', async () => {
      expect.assertions(2);

      // Safari on the macOS of 2019.
      vi.stubGlobal('Intl', { DateTimeFormat: Intl.DateTimeFormat });
      const discovery = new FakeDiscovery();
      discovery.discover.mockResolvedValue({ songs: [], near: [], failed: ['ListenBrainz', 'ReccoBeats'] });
      const { page } = await playlistScreen(undefined, false, undefined, new FakeAtlas(), discovery);

      expect(textOf(page, 'late-sources')).toBe(
        textIn('en', 'playlist.late').replace('{{sources}}', 'ListenBrainz, ReccoBeats'),
      );
      expect(page.querySelectorAll('.track')).toHaveLength(20);
    });

    it('Then a song found live says its mood comes from the sound, and a far one that it is the nearest', async () => {
      expect.assertions(2);

      const atlas = new FakeAtlas();
      atlas.songs.set([
        testSong('Sad', levels({ sadness: 3 }), { read: false }),
        testSong('Loud', levels({ power: 3 })),
      ]);
      const { page } = await playlistScreen(undefined, false, undefined, atlas);

      expect(byAutomation(page, 'track-0').querySelector('small')?.textContent?.trim()).toBe(
        textIn('en', 'playlist.soundOnly'),
      );
      expect(byAutomation(page, 'track-1').querySelector('small')?.textContent?.trim()).toBe(
        textIn('en', 'playlist.approximate'),
      );
    });
  });
});
