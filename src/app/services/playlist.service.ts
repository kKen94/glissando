import { Injectable, computed, inject, signal } from '@angular/core';

import {
  ATLAS,
  type AtlasSong,
  type FamilyId,
  MINUTES_PER_SONG,
  PLAYLIST_SIZE,
  SEARCH_CONCURRENCY,
  SPOTIFY_OPEN_URL,
  STORAGE_KEYS,
  isFamilyId,
  songKey,
  strongestFaces,
} from '@constants';

import { FeedbackService } from './feedback.service';
import { JourneyService } from './journey.service';
import { LanguageService } from './language.service';
import { type PathRequest, PathService } from './path.service';
import { type SavedPlaylist, SpotifyApiService, type SpotifyTrack } from './spotify-api.service';
import { SpotifyAuthService, SpotifyError } from './spotify-auth.service';
import { StorageService, isRecord, stringsOf } from './storage.service';

/** A song of the playlist as the list shows it. */
export interface PlannedSong {
  readonly song: AtlasSong;
  readonly key: string;
  /** The face of its stop on the way. */
  readonly face: string;
  readonly liked: boolean;
  /** The song on Spotify: undefined until it is looked up, null when Spotify does not have it. */
  readonly track: SpotifyTrack | null | undefined;
  /** Where it opens: the song on Spotify, or a search for it until it is found. */
  readonly link: string;
}

/** The change a person can undo: which stop, and the song it had. */
interface Change {
  readonly index: number;
  readonly song: AtlasSong;
}

const songsByKey = new Map(ATLAS.map(song => [songKey(song), song]));

const clampSize = (size: number): number => Math.min(PLAYLIST_SIZE.max, Math.max(PLAYLIST_SIZE.min, Math.round(size)));

/**
 * The playlist being made: its songs, name and size, the 👍 and 👎 on its songs, and saving it in Spotify. It lasts
 * until the tab closes, so it survives the trip to Spotify's sign-in page.
 */
@Injectable({ providedIn: 'root' })
export class PlaylistService {
  private readonly journey = inject(JourneyService);
  private readonly feedback = inject(FeedbackService);
  private readonly path = inject(PathService);
  private readonly api = inject(SpotifyApiService);
  private readonly auth = inject(SpotifyAuthService);
  private readonly language = inject(LanguageService);
  private readonly storage = inject(StorageService);
  private readonly list = signal<readonly AtlasSong[]>([]);
  private readonly tracks = signal<ReadonlyMap<string, SpotifyTrack | null>>(new Map());
  private readonly typedName = signal<string | undefined>(undefined);
  /** The look-up in progress: the next one waits for it, so a save never misses a song still being looked up. */
  private searching: Promise<unknown> = Promise.resolve(undefined);
  private readonly made = signal(new Date());
  private readonly savedPlaylist = signal<SavedPlaylist | undefined>(undefined);
  private lastChange: Change | undefined;

  /** How many songs the person asked for. */
  readonly size = signal<number>(PLAYLIST_SIZE.standard);

  /** The playlist saved in Spotify, once it is. */
  readonly saved = this.savedPlaylist.asReadonly();

  /** The songs, in order. */
  readonly songs = computed<readonly PlannedSong[]>(() => {
    const request = this.request();
    const liked = this.feedback.liked();
    const tracks = this.tracks();
    return this.list().map((song, index) => {
      const key = songKey(song);
      const track = tracks.get(key);
      return {
        song,
        key,
        face: this.path.face(request, index),
        liked: liked.has(key),
        track,
        link: track?.url ?? `${SPOTIFY_OPEN_URL}/search/${encodeURIComponent(`${song.title} ${song.artist}`)}`,
      };
    });
  });

  /** The name as the person typed it, or the faces of the two moods and the day, such as "😢 → 😌 · 9 Dec". */
  readonly name = computed(() => this.typedName() ?? this.defaultName());

  /** How long the playlist lasts, in minutes, before its songs are known. */
  readonly minutes = computed(() => this.list().length * MINUTES_PER_SONG);

  constructor() {
    this.restore();
  }

  /** Plans the playlist from the moods and the tastes. */
  build(): void {
    this.list.set(this.path.plan(this.request()));
    this.made.set(new Date());
    this.savedPlaylist.set(undefined);
    this.lastChange = undefined;
    this.persist();
  }

  /** Forgets the playlist, to make another one. */
  reset(): void {
    this.list.set([]);
    this.typedName.set(undefined);
    this.size.set(PLAYLIST_SIZE.standard);
    this.savedPlaylist.set(undefined);
    this.lastChange = undefined;
    this.persist();
  }

  /**
   * Changes how many songs the playlist has, and plans it again.
   *
   * @param size The number of songs, kept between the smallest and the largest size.
   */
  resize(size: number): void {
    this.size.set(clampSize(size));
    this.build();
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
    const song = this.list()[index];
    return song ? this.feedback.toggleLike(songKey(song)) : false;
  }

  /**
   * Changes a song for the nearest one left, and remembers to leave it out of the next playlists.
   *
   * @param index The song's place.
   * @returns Whether another song took its place.
   */
  change(index: number): boolean {
    const list = this.list();
    const song = list[index];
    if (!song) {
      return false;
    }
    this.feedback.change(songKey(song));
    const next = this.path.replacement(this.request(), list, index);
    if (!next) {
      this.feedback.unchange(songKey(song));
      return false;
    }
    this.list.set(list.map((other, place) => (place === index ? next : other)));
    this.lastChange = { index, song };
    this.persist();
    return true;
  }

  /** Takes the last change back. */
  undo(): void {
    const change = this.lastChange;
    if (!change) {
      return;
    }
    this.lastChange = undefined;
    this.feedback.unchange(songKey(change.song));
    this.list.update(list => list.map((other, place) => (place === change.index ? change.song : other)));
    this.persist();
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
   * @throws {SpotifyError} When Spotify refuses or does not answer, or has none of the songs.
   */
  async save(): Promise<SavedPlaylist> {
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
    const description = `${strongestFaces(this.journey.feel())} → ${strongestFaces(this.journey.goal())} · Glissando`;
    const saved = await this.api.savePlaylist(this.finalName(), description, uris);
    this.savedPlaylist.set(saved);
    this.persist();
    return saved;
  }

  /** The playlist as text, to paste anywhere: the name, then each song with its link. */
  asText(): string {
    const lines = this.songs().map(
      (planned, index) => `${index + 1}. ${planned.song.title} — ${planned.song.artist}\n${planned.link}`,
    );
    return `${this.finalName()}\n\n${lines.join('\n')}`;
  }

  /** The name a saved or copied playlist gets: the one typed, or the default one when it was left empty. */
  /** Never rejects: what stops the searches is returned, so the chain of look-ups goes on. */
  private async searchMissing(): Promise<unknown> {
    if (!this.auth.connected()) {
      return new SpotifyError('notConnected');
    }
    const queue = this.list().filter(song => !this.tracks().has(songKey(song)));
    let failure: unknown;
    const worker = async (): Promise<void> => {
      for (let song = queue.shift(); song && failure === undefined; song = queue.shift()) {
        try {
          const track = await this.api.findTrack(song.title, song.artist);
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

  private finalName(): string {
    return this.name().trim() || this.defaultName();
  }

  private request(): PathRequest {
    const families = Object.keys(this.journey.genres()).filter(isFamilyId);
    return {
      feel: this.journey.feel(),
      goal: this.journey.goal(),
      size: this.size(),
      preferences: {
        families: new Set<FamilyId>(families),
        decades: new Set(this.journey.decades()),
        lyrics: new Set(this.journey.lyrics()),
        artists: this.journey.artists(),
        liked: this.feedback.liked(),
        avoided: this.feedback.changed(),
      },
    };
  }

  private defaultName(): string {
    const language = this.language.current();
    // British English writes the day before the month, as the other four languages do.
    const day = new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
      day: 'numeric',
      month: 'short',
    }).format(this.made());
    return `${strongestFaces(this.journey.feel())} → ${strongestFaces(this.journey.goal())} · ${day}`;
  }

  private persist(): void {
    this.storage.write('session', STORAGE_KEYS.playlist, {
      songs: this.list().map(songKey),
      size: this.size(),
      name: this.typedName() ?? null,
      made: this.made().getTime(),
      saved: this.savedPlaylist(),
    });
  }

  private restore(): void {
    const value = this.storage.read('session', STORAGE_KEYS.playlist);
    if (!isRecord(value)) {
      return;
    }
    const { size, name, made, saved } = value;
    this.list.set(stringsOf(value['songs']).flatMap(key => songsByKey.get(key) ?? []));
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
