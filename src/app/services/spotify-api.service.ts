import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout, timer } from 'rxjs';

import { ADD_BATCH, RETRY_LIMIT, SEARCH_RESULTS, SPOTIFY_API_URL, SPOTIFY_TIMEOUT_MS } from '@constants';
import { coverOf, isRecord, sameArtist } from '@helpers';
import { type SavedPlaylist, type SearchResponse, SpotifyError, type SpotifyTrack, type TrackItem } from '@models';

import { SpotifyAuthService } from './spotify-auth.service';

/**
 * The calls to Spotify's Web API the page makes: search a song, and save a playlist. Every call carries the
 * person's token, refreshed once if Spotify refuses it, and waits when Spotify asks to slow down.
 */
@Injectable({ providedIn: 'root' })
export class SpotifyApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(SpotifyAuthService);

  /**
   * Finds a song of the atlas in Spotify's catalog.
   *
   * @param title The song's title.
   * @param artist The song's artist.
   * @returns The song, or null when Spotify has no song by that artist with that title.
   */
  async findTrack(title: string, artist: string): Promise<SpotifyTrack | null> {
    const quoted = (text: string): string => `"${text.replace(/"/g, '')}"`;
    const exact = await this.search(`track:${quoted(title)} artist:${quoted(artist)}`);
    const items = exact.length > 0 ? exact : await this.search(`${title} ${artist}`);
    const match = items.find(item => item.artists?.some(found => sameArtist(artist, found.name)));
    return match ? { uri: match.uri, url: match.external_urls?.spotify ?? '', cover: coverOf(match) } : null;
  }

  /**
   * Saves a private playlist in the person's account.
   *
   * @param name Its name.
   * @param description Its description on Spotify.
   * @param uris The songs, in order.
   * @returns The saved playlist.
   */
  async savePlaylist(name: string, description: string, uris: readonly string[]): Promise<SavedPlaylist> {
    const playlist = await this.call<{ id: string; external_urls?: { spotify?: string } }>(
      'POST',
      `${SPOTIFY_API_URL}/me/playlists`,
      { body: { name, description, public: false } },
    );
    for (let start = 0; start < uris.length; start += ADD_BATCH) {
      await this.call('POST', `${SPOTIFY_API_URL}/playlists/${encodeURIComponent(playlist.id)}/items`, {
        body: { uris: uris.slice(start, start + ADD_BATCH) },
      });
    }
    return { name, url: playlist.external_urls?.spotify ?? '', count: uris.length };
  }

  private async search(query: string): Promise<readonly TrackItem[]> {
    const response = await this.call<SearchResponse>('GET', `${SPOTIFY_API_URL}/search`, {
      params: { q: query, type: 'track', limit: String(SEARCH_RESULTS) },
    });
    return response.tracks?.items ?? [];
  }

  private async call<T>(
    method: 'GET' | 'POST',
    url: string,
    options: { readonly body?: unknown; readonly params?: Readonly<Record<string, string>> },
  ): Promise<T> {
    let force = false;
    let refreshed = false;
    let waits = 0;
    for (;;) {
      const token = await this.auth.accessToken(force);
      force = false;
      try {
        return await firstValueFrom(
          this.http
            .request<T>(method, url, { ...options, headers: { Authorization: `Bearer ${token}` } })
            .pipe(timeout(SPOTIFY_TIMEOUT_MS)),
        );
      } catch (error) {
        if (error instanceof HttpErrorResponse && error.status === 401 && !refreshed) {
          // The token may have been revoked before its expiry: refresh it once and try again.
          refreshed = true;
          force = true;
          continue;
        }
        const wait = this.retryAfter(error, waits);
        if (wait === undefined) {
          throw this.failureOf(error);
        }
        waits += 1;
        await firstValueFrom(timer(wait));
      }
    }
  }

  /** How long to wait before trying again after a 429, or undefined when the page should not try again. */
  private retryAfter(error: unknown, waits: number): number | undefined {
    if (!(error instanceof HttpErrorResponse) || error.status !== 429 || waits >= RETRY_LIMIT.attempts) {
      return undefined;
    }
    if (this.quotaExceeded(error)) {
      return undefined;
    }
    const seconds = Number(error.headers.get('Retry-After') ?? '1');
    const wait = (Number.isFinite(seconds) ? seconds : 1) * 1000;
    return wait <= RETRY_LIMIT.waitMs ? wait : undefined;
  }

  private quotaExceeded(error: HttpErrorResponse): boolean {
    const body: unknown = error.error;
    const inner: unknown = isRecord(body) ? body['error'] : undefined;
    return [body, inner].some(part => isRecord(part) && part['reason'] === 'QUOTA_EXCEEDED');
  }

  /** The failure of a request: only the request itself fails here, since a missing token throws before it. */
  private failureOf(error: unknown): SpotifyError {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return new SpotifyError('notConnected');
      }
      if (error.status === 403) {
        return new SpotifyError('notAllowed');
      }
      if (error.status === 429) {
        return new SpotifyError('quota');
      }
    }
    return new SpotifyError('unavailable');
  }
}
