import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { NO_MOODS, PLAYLIST_SIZE, SEARCH_CONCURRENCY, SPOTIFY_OPEN_URL, STORAGE_KEYS } from '@constants';
import {
  asFelt,
  clampSize,
  comparableName,
  correctedStop,
  dayName,
  familiarityOf,
  hasMood,
  isRecord,
  levelsOf,
  pathStops,
  plainText,
  planPath,
  playlistText,
  radiosOf,
  replacementFor,
  seedOf,
  shownFace,
  songKey,
  songsToPlan,
  stopLevels,
  storedSources,
  storedStops,
  strongestFaces,
} from '@helpers';
import {
  type AtlasLoaded,
  type AtlasSong,
  type DiscoverySeeds,
  type MoodLevels,
  type MoodStep,
  type OpenSource,
  type PathRequest,
  type PathStop,
  type PlannedSong,
  type PlaylistStatus,
  type SavedPlaylist,
  SpotifyError,
  type SpotifyTrack,
} from '@models';

import { AtlasService } from './atlas.service';
import { DiscoveryService } from './discovery.service';
import { FeedbackService } from './feedback.service';
import { JourneyService } from './journey.service';
import { LanguageService } from './language.service';
import { ListeningService } from './listening.service';
import { RecentService } from './recent.service';
import { SpotifyApiService } from './spotify-api.service';
import { SpotifyAuthService } from './spotify-auth.service';
import { StorageService } from './storage.service';

/**
 * The playlist being made: its songs, name and size, what the person says of its songs, and saving it in Spotify. Its songs
 * come from the atlas and from the open services, asked while it is made; it lasts until the tab closes, so it survives
 * the trip to Spotify's sign-in page.
 */
@Injectable({ providedIn: 'root' })
export class PlaylistService {
  private readonly atlas = inject(AtlasService);
  private readonly discovery = inject(DiscoveryService);
  private readonly journey = inject(JourneyService);
  private readonly feedback = inject(FeedbackService);
  private readonly api = inject(SpotifyApiService);
  private readonly auth = inject(SpotifyAuthService);
  private readonly language = inject(LanguageService);
  private readonly listening = inject(ListeningService);
  private readonly recent = inject(RecentService);
  private readonly storage = inject(StorageService);
  private readonly list = signal<readonly PathStop[]>([]);
  private readonly state = signal<PlaylistStatus>('idle');
  private readonly late = signal<readonly OpenSource[]>([]);
  private readonly atlasMissing = signal(false);
  /** The moods the playlist was made for: moods picked later change neither its songs nor its name. */
  private readonly moods = signal<Readonly<Record<MoodStep, MoodLevels>>>({ feel: NO_MOODS, goal: NO_MOODS });
  private readonly madeWithListening = signal(false);
  private readonly tracks = signal<ReadonlyMap<string, SpotifyTrack | null>>(new Map());
  private readonly typedName = signal<string | undefined>(undefined);
  /** The look-up in progress: the next one waits for it, so a save never misses a song still being looked up. */
  private searching: Promise<unknown> = Promise.resolve(undefined);
  private readonly made = signal(new Date());
  private readonly savedPlaylist = signal<SavedPlaylist | undefined>(undefined);
  /** Takes back the last song changed or face corrected; none once the list is planned again. */
  private takeBack: (() => void) | undefined;
  /** The songs the playlist is planned from: the atlas once it is in, and {@link known}. */
  private pool: readonly AtlasSong[] = [];
  /** How much of the atlas the pool has: while it has none, each new plan asks for the atlas again. */
  private atlasIn: 'none' | AtlasLoaded['came'] = 'none';
  /** The songs to plan from besides the atlas: the songs found live; after the page opens again, the list's songs. */
  private known: readonly AtlasSong[] = [];
  /** The artists the open services found near the typed ones, as comparable names. */
  private near: readonly string[] = [];
  private seed = 0;
  /** Counts the builds, so a build that ends after a newer one started is dropped. */
  private builds = 0;

  /** How many songs the person asked for. */
  readonly size = signal<number>(PLAYLIST_SIZE.standard);

  /** Where the playlist stands. */
  readonly status = this.state.asReadonly();

  /** The open services that did not answer in time while the playlist was made. */
  readonly failedSources = this.late.asReadonly();

  /** Whether the songs were planned without the atlas, or without a part of it, which did not download. */
  readonly withoutAtlas = this.atlasMissing.asReadonly();

  /** The mood the playlist starts from. */
  readonly feel = computed(() => this.moods().feel);

  /** The mood the playlist arrives at. */
  readonly goal = computed(() => this.moods().goal);

  /** The playlist saved in Spotify, once it is. */
  readonly saved = this.savedPlaylist.asReadonly();

  /** Whether the songs were chosen knowing the person's listening on Spotify. */
  readonly withListening = this.madeWithListening.asReadonly();

  /** The songs, in order. */
  readonly songs = computed<readonly PlannedSong[]>(() => {
    const list = this.list();
    const stops = pathStops(this.feel(), this.goal(), this.size());
    const liked = this.feedback.liked();
    const faces = this.feedback.faces();
    const tracks = this.tracks();
    const taste = this.listening.taste();
    return list.map(({ song, approximate, stop }) => {
      const key = songKey(song);
      const track = tracks.get(key);
      return {
        song,
        key,
        // The stop the song was planned for; while a new size is being planned, the last stop of the new size.
        face: shownFace(song.moods, stopLevels(stops, stop)),
        corrected: faces.has(key),
        liked: liked.has(key),
        track,
        link:
          track?.url ?? `${SPOTIFY_OPEN_URL}/search/${encodeURIComponent(plainText(`${song.title} ${song.artist}`))}`,
        familiar: familiarityOf(song, taste),
        approximate,
      };
    });
  });

  /** The name as the person typed it, or the faces of the two moods and the day, such as "😢 → 😌 · 9 Dec". */
  readonly name = computed(() => this.typedName() ?? this.defaultName());

  constructor() {
    this.restore();
    // What came from Spotify goes with the connection: the songs found there and the link of the playlist saved.
    effect(() => {
      if (!this.auth.connected()) {
        untracked(() => this.forgetSpotify());
      }
    });
  }

  /**
   * Makes the playlist for the moods picked now: downloads the atlas, asks the open services for new songs near the
   * typed artists and the genres picked, then plans the way from one mood to the other.
   *
   * @returns When the playlist is ready, or failed.
   */
  async build(): Promise<void> {
    const build = ++this.builds;
    this.made.set(new Date());
    this.seed = seedOf(this.made());
    this.moods.set({ feel: this.journey.feel(), goal: this.journey.goal() });
    this.state.set('gathering');
    this.list.set([]);
    this.savedPlaylist.set(undefined);
    this.takeBack = undefined;
    // The playlist replaced is forgotten in the browser too: a page opened again meanwhile does not bring it back.
    this.persist();
    const [songs, found] = await Promise.all([this.atlasSongs(), this.discovery.discover(this.seeds())]);
    if (build !== this.builds) {
      return;
    }
    this.known = found.songs;
    this.usePool(songs);
    this.near = found.near;
    this.late.set(found.failed);
    this.plan();
    this.madeWithListening.set(this.listening.taste() !== undefined);
    this.state.set(this.list().length > 0 ? 'ready' : 'failed');
    this.persist();
  }

  /** Forgets the playlist, to make another one. */
  reset(): void {
    this.builds += 1;
    this.list.set([]);
    this.state.set('idle');
    this.typedName.set(undefined);
    this.size.set(PLAYLIST_SIZE.standard);
    this.savedPlaylist.set(undefined);
    this.takeBack = undefined;
    this.persist();
  }

  /**
   * Changes how many songs the playlist has, and plans it again from the same songs. Without the atlas, the songs of
   * the list are all there is to plan from.
   *
   * @param size The number of songs, kept between the smallest and the largest size.
   * @returns When the new list is planned.
   */
  async resize(size: number): Promise<void> {
    this.size.set(clampSize(size));
    if (this.state() !== 'ready') {
      // A build in progress takes the new size when it plans.
      return;
    }
    const build = this.builds;
    await this.ensurePool();
    // A playlist made or forgotten while the atlas downloaded is not this one: there is nothing left to plan.
    if (build === this.builds) {
      this.plan();
      this.persist();
    }
  }

  /**
   * Names the playlist. A name left empty becomes the default one when the playlist is saved.
   *
   * @param name The name as typed.
   */
  rename(name: string): void {
    this.typedName.set(name);
    this.persist();
  }

  /**
   * Likes a song, or takes the like back.
   *
   * @param index The song's place.
   * @returns Whether it is liked now.
   */
  toggleLike(index: number): boolean {
    const stop = this.list()[index];
    return stop ? this.feedback.toggleLike(songKey(stop.song)) : false;
  }

  /**
   * Changes a song for the best one left for its place, and remembers to leave it out of the next playlists. A song
   * nothing can replace stays as it was, liked or not, and is not left out.
   *
   * @param index The song's place, when the person taps it.
   * @returns Whether the song left the list.
   */
  async change(index: number): Promise<boolean> {
    const tapped = this.list()[index];
    if (!tapped) {
      return false;
    }
    await this.ensurePool();
    const key = songKey(tapped.song);
    const place = this.placeOf(key);
    const stop = this.list()[place];
    if (!stop) {
      // A new plan already left it out: the 👎 still keeps it out of the next playlists.
      const liked = this.feedback.change(key);
      this.takeBack = () => this.feedback.unchange(key, liked);
      return true;
    }
    const next = replacementFor(this.request(), this.felt(), this.list(), place);
    if (!next) {
      return false;
    }
    const liked = this.feedback.change(key);
    this.takeBack = () => {
      this.feedback.unchange(key, liked);
      this.put(place, stop);
    };
    this.put(place, next);
    return true;
  }

  /**
   * Gives a song the face the person feels, and remembers it for the next playlists. When that face is not one of the
   * song's stop, the best song left takes its place; with none left, it stays as the nearest one.
   *
   * @param index The song's place, when the person picks the face.
   * @param face The face, by its place in MOODS.
   * @returns Whether the song left the list.
   */
  async correct(index: number, face: number): Promise<boolean> {
    const tapped = this.list()[index];
    if (!tapped) {
      return false;
    }
    const key = songKey(tapped.song);
    const before = this.feedback.correct(key, face);
    await this.ensurePool();
    const place = this.placeOf(key);
    const stop = this.list()[place];
    if (!stop) {
      // A new plan, made knowing the face, already left it out.
      this.takeBack = () => void this.feedback.correct(key, before);
      return true;
    }
    this.takeBack = () => {
      this.feedback.correct(key, before);
      this.put(place, stop);
    };
    this.put(place, correctedStop(this.request(), this.felt(), this.list(), place, face));
    return this.placeOf(key) < 0;
  }

  /**
   * Takes back the last song changed or face corrected: the song comes back to its place as it was, liked again if it
   * was, with the face it had.
   */
  undo(): void {
    const takeBack = this.takeBack;
    this.takeBack = undefined;
    takeBack?.();
  }

  /**
   * Looks the songs up on Spotify, a few at a time, for their covers and links, after any look-up in progress.
   *
   * @returns What stopped the look-up, such as a {@link SpotifyError}; undefined when Spotify answered for every song.
   */
  lookUp(): Promise<unknown> {
    const run = this.searching.then(() => this.searchMissing());
    this.searching = run;
    return run;
  }

  /**
   * Saves the playlist in the person's Spotify, with the songs Spotify has.
   *
   * @returns The saved playlist.
   * @throws {SpotifyError} When Spotify refuses or does not answer, or has none of the songs; `notConnected` when the
   *   person disconnected before it was saved.
   */
  async save(): Promise<SavedPlaylist> {
    const connection = this.auth.connection();
    const failure = await this.lookUp();
    const songs = this.songs();
    // A song Spotify did not answer for is never left out in silence: the save fails, with the reason.
    if (songs.some(planned => planned.track === undefined)) {
      throw failure instanceof SpotifyError ? failure : new SpotifyError('unavailable');
    }
    const uris = songs.flatMap(planned => (planned.track ? [planned.track.uri] : []));
    if (uris.length === 0) {
      throw new SpotifyError('unavailable');
    }
    const saved = await this.api.savePlaylist(this.finalName(), `${this.faces()} · Glissando`, uris);
    // Saved while the person disconnected: the page keeps no link to it, as it keeps nothing of a connection that ended.
    if (this.auth.connection() !== connection) {
      throw new SpotifyError('notConnected');
    }
    this.savedPlaylist.set(saved);
    this.persist();
    return saved;
  }

  /** The playlist as text, to paste anywhere: the name, then each song with its link. */
  asText(): string {
    return playlistText(this.finalName(), this.songs());
  }

  /** Where a song is in the list by now: while the atlas downloaded, a new size may have planned the list again. */
  private placeOf(key: string): number {
    return this.list().findIndex(stop => songKey(stop.song) === key);
  }

  /** Puts a song at a place of the list, instead of the one there. */
  private put(place: number, stop: PathStop): void {
    this.list.update(list => list.map((other, at) => (at === place ? stop : other)));
    this.persist();
  }

  /** The pool as the person feels it, with the faces they gave to its songs. */
  private felt(): readonly AtlasSong[] {
    return asFelt(this.pool, this.feedback.faces());
  }

  /** Never rejects: what stops the searches is returned, so the chain of look-ups goes on. */
  private async searchMissing(): Promise<unknown> {
    if (!this.auth.connected()) {
      return new SpotifyError('notConnected');
    }
    const connection = this.auth.connection();
    const queue = this.list()
      .map(stop => stop.song)
      .filter(song => !this.tracks().has(songKey(song)));
    let failure: unknown;
    const worker = async (): Promise<void> => {
      for (let song = queue.shift(); song && failure === undefined; song = queue.shift()) {
        try {
          const track = await this.api.findTrack(song.title, song.artist, song.isrc);
          // An answer that arrives after the person disconnected is dropped, and stops the searches left.
          if (this.auth.connection() !== connection) {
            throw new SpotifyError('notConnected');
          }
          const key = songKey(song);
          this.tracks.update(tracks => new Map(tracks).set(key, track));
        } catch (error) {
          // The first failure stops the searches not started yet: without an account, permission or quota the next
          // ones would fail too, and a Spotify that does not answer would make each one wait for its timeout. The
          // songs left are looked up again next time.
          failure ??= error;
        }
      }
    };
    await Promise.all(Array.from({ length: SEARCH_CONCURRENCY }, worker));
    return failure;
  }

  /** The songs to plan from, as a list is planned again or changed: the atlas is asked again until it is in. */
  private async ensurePool(): Promise<void> {
    if (this.atlasIn === 'none') {
      this.seed ||= seedOf(this.made());
      this.usePool(await this.atlasSongs());
    }
  }

  /** The songs of the atlas the playlist may need; undefined when they do not download. */
  private atlasSongs(): Promise<AtlasLoaded | undefined> {
    const played = this.listening.taste()?.artists ?? new Set<string>();
    return this.atlas.load(this.journey.wanted(this.seed, played)).catch(() => undefined);
  }

  /** Takes the songs to plan from: what came of the atlas, and the songs known besides it. */
  private usePool(atlas: AtlasLoaded | undefined): void {
    this.atlasIn = atlas?.came ?? 'none';
    this.pool = songsToPlan(atlas, this.known, this.made());
  }

  /** Plans the list from the pool for the size asked: a change before it can no longer be taken back. */
  private plan(): void {
    this.list.set(planPath(this.request(), this.felt()));
    this.atlasMissing.set(this.atlasIn !== 'all');
    this.takeBack = undefined;
  }

  /**
   * Where to look for new songs: the typed artists, and the genres the person picked by hand. Never anything read from
   * Spotify: the families its listening picked stay with the atlas, also next to genres picked by hand.
   */
  private seeds(): DiscoverySeeds {
    return { artists: this.journey.artists(), radios: radiosOf(this.journey.handPickedGenres()) };
  }

  /** The name a saved or copied playlist gets: the one typed, or the default one when it was left empty. */
  private finalName(): string {
    return this.name().trim() || this.defaultName();
  }

  private request(): PathRequest {
    const taste = this.listening.taste();
    const artists = this.journey.artists();
    return {
      feel: this.feel(),
      goal: this.goal(),
      size: this.size(),
      seed: this.seed,
      preferences: {
        genres: this.journey.genres(),
        decades: new Set(this.journey.decades()),
        lyrics: new Set(this.journey.lyrics()),
        artists,
        liked: this.feedback.liked(),
        avoided: this.feedback.changed(),
        listenedSongs: taste?.songs ?? new Set(),
        listenedArtists: taste?.artists ?? new Set(),
        nearTyped: new Set([...this.near, ...this.atlas.nearOf(artists.map(comparableName))]),
        nearListened: this.atlas.nearOf(taste?.artists ?? []),
        recent: this.recent.besides(this.made().getTime()),
      },
    };
  }

  private defaultName(): string {
    return `${this.faces()} · ${dayName(this.made(), this.language.current())}`;
  }

  /** The faces of the two moods, such as "😢 → 😌". */
  private faces(): string {
    return `${strongestFaces(this.feel())} → ${strongestFaces(this.goal())}`;
  }

  private forgetSpotify(): void {
    this.recent.forgetListening();
    this.tracks.set(new Map());
    if (this.savedPlaylist() !== undefined) {
      this.savedPlaylist.set(undefined);
      this.persist();
    }
  }

  /**
   * Keeps the playlist for this visit, and its songs for the next playlists; nothing of a playlist chosen knowing the
   * listening stays for those once Spotify is disconnected.
   */
  private persist(): void {
    const songs = this.list().map(stop => songKey(stop.song));
    const listening = this.madeWithListening();
    if (songs.length > 0 && (!listening || this.auth.connected())) {
      this.recent.keep({ made: this.made().getTime(), songs, listening });
    }
    this.storage.write('session', STORAGE_KEYS.playlist, {
      stops: this.list(),
      ...this.moods(),
      size: this.size(),
      name: this.typedName() ?? null,
      made: this.made().getTime(),
      saved: this.savedPlaylist(),
      listening,
      withoutAtlas: this.atlasMissing(),
      failed: this.late(),
    });
  }

  private restore(): void {
    const value = this.storage.read('session', STORAGE_KEYS.playlist);
    if (!isRecord(value)) {
      return;
    }
    const { size, name, made, saved, failed } = value;
    this.list.set(storedStops(value['stops']));
    this.state.set(this.list().length > 0 ? 'ready' : 'idle');
    this.known = this.list().map(stop => stop.song);
    const moods = { feel: levelsOf(value['feel']), goal: levelsOf(value['goal']) };
    // A playlist kept before its moods were kept with it takes the moods picked.
    this.moods.set(
      [moods.feel, moods.goal].every(hasMood) ? moods : { feel: this.journey.feel(), goal: this.journey.goal() },
    );
    this.madeWithListening.set(value['listening'] === true);
    this.atlasMissing.set(value['withoutAtlas'] === true);
    this.late.set(storedSources(failed));
    this.size.set(typeof size === 'number' ? clampSize(size) : PLAYLIST_SIZE.standard);
    this.typedName.set(typeof name === 'string' ? name : undefined);
    this.made.set(typeof made === 'number' ? new Date(made) : new Date());
    if (
      isRecord(saved) &&
      typeof saved['name'] === 'string' &&
      typeof saved['url'] === 'string' &&
      typeof saved['count'] === 'number'
    ) {
      this.savedPlaylist.set({ name: saved['name'], url: saved['url'], count: saved['count'] });
    }
  }
}
