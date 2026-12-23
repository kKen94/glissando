import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, fromEvent, takeUntil, timeout, timer } from 'rxjs';

import {
  ADD_BATCH,
  LIKED_READ,
  RETRY_LIMIT,
  SEARCH_RESULTS,
  SPOTIFY_API_URL,
  SPOTIFY_TIMEOUT_MS,
  TOP_LIMIT,
} from '@constants';
import { coverOf, isList, isRecord, mapLimited, plainText, sameArtist, stringsOf } from '@helpers';
import {
  type ListenedTrack,
  type ListenedTrackItem,
  type SavedPlaylist,
  type SavedTracksResponse,
  type SearchResponse,
  SpotifyError,
  type SpotifyTrack,
  type TopArtist,
  type TopArtistsResponse,
  type TopRange,
  type TopTracksResponse,
  type TrackItem,
} from '@models';

import { SpotifyAuthService } from './spotify-auth.service';

/**
 * The calls to Spotify's Web API the page makes: search a song, read the artists and songs a person plays most and the
 * songs they like, and save a playlist. Every call carries the person's token, refreshed once if Spotify refuses it, and waits when Spotify
 * asks to slow down. The readings of the listening take a signal that ends them: the request running is cancelled, and
 * no other is sent.
 */
@Injectable({ providedIn: 'root' })
export class SpotifyApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(SpotifyAuthService);

  /**
   * Finds a song of the playlist in Spotify's catalog: by its international code first, which names one recording;
   * then by title and artist.
   *
   * @param title The song's title.
   * @param artist The song's artist.
   * @param isrc The song's international code; '' when unknown.
   * @returns The song, or null when Spotify has no song by that artist with that title.
   */
  async findTrack(title: string, artist: string, isrc = ''): Promise<SpotifyTrack | null> {
    const quoted = (text: string): string => `"${plainText(text).replace(/"/g, '')}"`;
    const byCode = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(isrc) ? await this.search(`isrc:${isrc}`) : [];
    const exact = byCode.length > 0 ? byCode : await this.search(`track:${quoted(title)} artist:${quoted(artist)}`);
    const items = exact.length > 0 ? exact : await this.search(plainText(`${title} ${artist}`));
    const match = byCode[0] ?? items.find(item => item.artists?.some(found => sameArtist(artist, found.name)));
    return match ? { uri: match.uri, url: match.external_urls?.spotify ?? '', cover: coverOf(match) } : null;
  }

  /**
   * The artists a person plays most over a period, best first: the first {@link TOP_LIMIT}.
   *
   * @param range The period.
   * @param stop Ends the reading.
   * @returns The artists; one without a name is left out.
   * @throws {SpotifyError} When Spotify refuses or does not answer, or answers without a list; `unavailable` once ended.
   */
  async topArtists(range: TopRange, stop?: AbortSignal): Promise<readonly TopArtist[]> {
    const response = await this.call<TopArtistsResponse>('GET', `${SPOTIFY_API_URL}/me/top/artists`, {
      params: { time_range: range, limit: String(TOP_LIMIT) },
      stop,
    });
    return this.itemsOf(response.items).flatMap(item =>
      typeof item.name === 'string' && item.name !== '' ? [{ name: item.name, genres: stringsOf(item.genres) }] : [],
    );
  }

  /**
   * The songs a person plays most over a period, best first: the first {@link TOP_LIMIT}.
   *
   * @param range The period.
   * @param stop Ends the reading.
   * @returns The songs, each with its artists; one without a title is left out.
   * @throws {SpotifyError} When Spotify refuses or does not answer, or answers without a list; `unavailable` once ended.
   */
  async topTracks(range: TopRange, stop?: AbortSignal): Promise<readonly ListenedTrack[]> {
    const response = await this.call<TopTracksResponse>('GET', `${SPOTIFY_API_URL}/me/top/tracks`, {
      params: { time_range: range, limit: String(TOP_LIMIT) },
      stop,
    });
    return this.itemsOf(response.items).flatMap(item => this.listened(item));
  }

  /**
   * The songs a person likes, their Liked Songs, as Spotify lists them: the first page says how many there are, and
   * the pages after it are read a few at a time, up to {@link LIKED_READ}'s limit.
   *
   * @param stop Ends the reading: the pages not asked yet are not asked.
   * @returns The songs, each with its artists; one without a title, or an item without its song, is left out.
   * @throws {SpotifyError} When Spotify refuses or does not answer, or answers a page without a list; `unavailable`
   *   once ended.
   */
  async likedTracks(stop?: AbortSignal): Promise<readonly ListenedTrack[]> {
    const first = await this.likedPage(0, stop);
    const total = Math.min(first.total, LIKED_READ.max);
    const offsets: number[] = [];
    for (let offset = LIKED_READ.page; offset < total; offset += LIKED_READ.page) {
      offsets.push(offset);
    }
    const pages = await mapLimited(offsets, LIKED_READ.concurrency, offset => this.likedPage(offset, stop));
    return [first, ...pages].flatMap(page => page.tracks);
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

  /** One page of the Liked Songs, with how many there are in all: none when Spotify does not say. */
  private async likedPage(
    offset: number,
    stop: AbortSignal | undefined,
  ): Promise<{ total: number; tracks: readonly ListenedTrack[] }> {
    const response = await this.call<SavedTracksResponse>('GET', `${SPOTIFY_API_URL}/me/tracks`, {
      params: { limit: String(LIKED_READ.page), offset: String(offset) },
      stop,
    });
    const tracks = this.itemsOf(response.items).flatMap(item => (item.track ? this.listened(item.track) : []));
    const total = typeof response.total === 'number' && Number.isFinite(response.total) ? response.total : 0;
    return { total, tracks };
  }

  /** A song of an answer about the person's listening, with its artists; none when it has no title. */
  private listened(item: ListenedTrackItem): ListenedTrack[] {
    return typeof item.name === 'string' && item.name !== ''
      ? [{ title: item.name, artists: stringsOf((item.artists ?? []).map(artist => artist.name)) }]
      : [];
  }

  /** The list of an answer: an answer without one is a broken answer, never an empty list. */
  private itemsOf<T>(items: readonly T[] | undefined): readonly T[] {
    if (!isList(items)) {
      throw new SpotifyError('unavailable');
    }
    return items;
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
    {
      stop = new AbortController().signal,
      ...options
    }: {
      readonly body?: unknown;
      readonly params?: Readonly<Record<string, string>>;
      readonly stop?: AbortSignal | undefined;
    },
  ): Promise<T> {
    let force = false;
    let refreshed = false;
    let waits = 0;
    for (;;) {
      // A reading that ended sends nothing more, also after a wait.
      if (stop.aborted) {
        throw new SpotifyError('unavailable');
      }
      const token = await this.auth.accessToken(force);
      force = false;
      try {
        // An end cancels the request running: it completes with no answer, which fails as Spotify not answering.
        return await firstValueFrom(
          this.http
            .request<T>(method, url, { ...options, headers: { Authorization: `Bearer ${token}` } })
            .pipe(timeout(SPOTIFY_TIMEOUT_MS), takeUntil(fromEvent(stop, 'abort'))),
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
