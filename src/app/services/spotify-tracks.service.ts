import { Injectable, effect, inject, signal } from '@angular/core';

import { MISSING_SWAPS, SEARCH_CONCURRENCY } from '@constants';
import { songKey } from '@helpers';
import { type AtlasSong, SpotifyError, type SpotifyTrack } from '@models';

import { SpotifyApiService } from './spotify-api.service';
import { SpotifyAuthService } from './spotify-auth.service';

/**
 * What Spotify has of the songs of a playlist: the cover and the link of each, kept while the person is connected.
 */
@Injectable({ providedIn: 'root' })
export class SpotifyTracksService {
  private readonly api = inject(SpotifyApiService);
  private readonly auth = inject(SpotifyAuthService);
  private readonly found = signal<ReadonlyMap<string, SpotifyTrack | null>>(new Map());
  /** The look-up in progress: the next one waits for it, so a save never misses a song still being looked up. */
  private searching: Promise<unknown> = Promise.resolve(undefined);

  /** What Spotify has of each song looked up, by its key: null for a song it does not have. */
  readonly tracks = this.found.asReadonly();

  constructor() {
    // What came from Spotify goes with the connection.
    effect(() => {
      if (!this.auth.connected()) {
        this.found.set(new Map());
      }
    });
  }

  /**
   * The songs Spotify said it does not have.
   *
   * @returns Their keys.
   */
  missing(): string[] {
    return [...this.found()].flatMap(([key, track]) => (track === null ? [key] : []));
  }

  /**
   * Looks songs up on Spotify, a few at a time, after any look-up in progress. A song Spotify does not have may leave its
   * place to another, which is looked up in turn: at most {@link MISSING_SWAPS} do.
   *
   * @param songs The songs, asked when the look-up starts: those looked up before are not asked again.
   * @param insteadOf What takes the place of a song Spotify does not have, by its key: the new song, or none.
   * @returns What stopped the look-up, such as a {@link SpotifyError}; undefined when Spotify answered for every song.
   */
  lookUp(
    songs: () => readonly AtlasSong[],
    insteadOf: (key: string) => Promise<readonly AtlasSong[]>,
  ): Promise<unknown> {
    const run = this.searching.then(() => this.search(songs(), insteadOf));
    this.searching = run;
    return run;
  }

  /** Never rejects: what stops the searches is returned, so the chain of look-ups goes on. */
  private async search(
    songs: readonly AtlasSong[],
    insteadOf: (key: string) => Promise<readonly AtlasSong[]>,
  ): Promise<unknown> {
    if (!this.auth.connected()) {
      return new SpotifyError('notConnected');
    }
    const connection = this.auth.connection();
    const queue = songs.filter(song => !this.found().has(songKey(song)));
    let failure: unknown;
    let swaps = MISSING_SWAPS;
    const worker = async (): Promise<void> => {
      for (let song = queue.shift(); song && failure === undefined; song = queue.shift()) {
        try {
          const track = await this.api.findTrack(song.title, song.artist, song.isrc);
          // An answer that arrives after the person disconnected is dropped, and stops the searches left.
          if (this.auth.connection() !== connection) {
            throw new SpotifyError('notConnected');
          }
          const key = songKey(song);
          this.found.update(tracks => new Map(tracks).set(key, track));
          if (track === null && swaps > 0) {
            swaps -= 1;
            queue.push(...(await insteadOf(key)));
          }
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
}
