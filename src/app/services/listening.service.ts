import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, from, timeout } from 'rxjs';

import { LISTENING_BUDGET_MS, LISTENING_SCOPES, TOP_RANGES } from '@constants';
import { listeningOf } from '@helpers';
import type { ListeningRead, ListeningState, ListeningTaste } from '@models';

import { AtlasService } from './atlas.service';
import { SpotifyApiService } from './spotify-api.service';
import { SpotifyAuthService } from './spotify-auth.service';

/**
 * The artists and songs a person plays most on Spotify and the songs they like, read once per connection, and what the
 * page understands from them: the genres to pick for them and the songs to prefer. Nothing of it is stored or sent anywhere: it lives in
 * memory while the page is open (ADR 0006).
 */
@Injectable({ providedIn: 'root' })
export class ListeningService {
  private readonly auth = inject(SpotifyAuthService);
  private readonly api = inject(SpotifyApiService);
  private readonly atlas = inject(AtlasService);
  private readonly read = signal<ListeningRead | undefined>(undefined);
  private reading: Promise<void> = Promise.resolve();

  /** Where the reading stands, for the account connected now. */
  readonly state = computed<ListeningState>(() => {
    if (!this.auth.connected()) {
      return 'off';
    }
    if (!LISTENING_SCOPES.every(scope => this.auth.granted(scope))) {
      return 'needsPermission';
    }
    const read = this.read();
    return read?.connection === this.auth.connection() ? read.status : 'idle';
  });

  /** What the page understood, once the reading for the account connected now has ended well. */
  readonly taste = computed<ListeningTaste | undefined>(() => {
    const read = this.read();
    return this.state() === 'ready' && read?.status === 'ready' ? read.taste : undefined;
  });

  /**
   * Reads the person's listening, if it was not read for this connection yet. The screens that use it all ask, and
   * share one reading.
   *
   * @returns When the reading in progress ends, well or not; at once when there is nothing to read.
   */
  ensure(): Promise<void> {
    if (this.state() === 'idle') {
      this.reading = this.load(this.auth.connection());
    }
    return this.reading;
  }

  /**
   * Reads the listening again after it failed.
   *
   * @returns When the new reading ends.
   */
  retry(): Promise<void> {
    if (this.state() === 'failed') {
      this.read.set(undefined);
    }
    return this.ensure();
  }

  /** Forgets what was read, as when the person disconnects Spotify. */
  clear(): void {
    this.read.set(undefined);
  }

  private async load(connection: number): Promise<void> {
    this.read.set({ connection, status: 'loading' });
    // The calls still running when the reading ends, as after its time or a call that failed, end with it: a new try
    // does not run beside them.
    const stop = new AbortController();
    try {
      const reading = Promise.all([
        Promise.all(TOP_RANGES.map(range => this.api.topArtists(range, stop.signal))),
        Promise.all(TOP_RANGES.map(range => this.api.topTracks(range, stop.signal))),
        this.api.likedTracks(stop.signal),
      ]);
      // The playlist will want the map of the artists: it comes while the person waits here.
      this.atlas.map().catch(() => undefined);
      // The atlas tells the families of the artists Spotify gives no genres for; without it, Spotify's genres suffice.
      const [[artists, tracks, liked]] = await Promise.all([
        firstValueFrom(from(reading).pipe(timeout(LISTENING_BUDGET_MS))),
        this.atlas.ready().catch(() => undefined),
      ]);
      const taste = listeningOf({ artists, tracks, liked }, artist => this.atlas.familiesOf(artist));
      this.settle(connection, { connection, status: 'ready', taste });
    } catch {
      // Any failure fails the whole reading: half of a person's listening would pick their genres wrong.
      this.settle(connection, { connection, status: 'failed' });
    } finally {
      stop.abort();
    }
  }

  /** Keeps the end of a reading, unless the reading was forgotten or another connection started one since. */
  private settle(connection: number, read: ListeningRead): void {
    if (this.read()?.connection === connection) {
      this.read.set(read);
    }
  }
}
