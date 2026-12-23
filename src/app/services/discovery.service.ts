import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import {
  DISCOVERY,
  LISTENBRAINZ_API_URL,
  METADATA_BATCH,
  MUSICBRAINZ_API_URL,
  OPEN_TIMEOUT_MS,
  RECCOBEATS_API_URL,
  SOUND_BATCH,
} from '@constants';
import {
  chunked,
  comparableName,
  isAlternate,
  isSongLength,
  isSpecialTitle,
  liveSong,
  namesSuicide,
  recordingOf,
  soundOf,
} from '@helpers';
import {
  type ArtistRadioRow,
  type AtlasSong,
  type Discovery,
  type DiscoveryPart,
  type DiscoverySeeds,
  type DiscoveryStage,
  type DiscoveryTask,
  type FeaturesRow,
  type GenreRadio,
  type MusicBrainzArtistSearch,
  type OpenRecording,
  type OpenSource,
  OpenSourceError,
  type RadioRow,
  type ReccoPage,
  type RecordingMetadata,
} from '@models';

import { AtlasService } from './atlas.service';

/**
 * Looks for new songs while a playlist is made, in the open services: the radio of each typed artist, with the artists
 * people listen to together with it, and the radio of each genre picked. ListenBrainz gives the songs and their
 * details, ReccoBeats their sound; MusicBrainz finds a typed artist the atlas does not have. Only what the person
 * typed or picked is sent, never anything read from Spotify. What each artist and radio brought is kept for the visit,
 * but for an artist looked for while the atlas had failed to load.
 */
@Injectable({ providedIn: 'root' })
export class DiscoveryService {
  private readonly http = inject(HttpClient);
  private readonly atlas = inject(AtlasService);
  private readonly parts = new Map<string, DiscoveryTask>();
  /** The services that refused: not asked again until the page is loaded again. */
  private readonly refused = new Set<OpenSource>();
  private readonly busy = new Map<OpenSource, number>();
  private readonly queue = new Map<OpenSource, (() => void)[]>();

  /**
   * New songs for the typed artists and the radios, in at most {@link DISCOVERY.budgetMs}: what arrived by then, and
   * the services that failed or were still being waited for.
   *
   * @param seeds The typed artists and the radios of the genres picked.
   * @returns The songs found, the artists near the typed ones, and the services that did not answer.
   */
  async discover(seeds: DiscoverySeeds): Promise<Discovery> {
    const songs: AtlasSong[] = [];
    const near: string[] = [];
    const failed = new Set<OpenSource>();
    // One task per artist and per radio: two genres with the same tags share one radio, the first one picked.
    const tasks = new Map<string, DiscoveryTask>();
    seeds.artists.forEach(name => {
      const key = `artist:${comparableName(name)}`;
      tasks.set(
        key,
        this.part(key, stage => this.ofArtist(name, stage)),
      );
    });
    const radios = new Map<string, GenreRadio>();
    seeds.radios.forEach(radio => {
      const key = `radio:${radio.tags.join('+')}`;
      if (!radios.has(key)) {
        radios.set(key, radio);
      }
    });
    [...radios].slice(0, DISCOVERY.radios).forEach(([key, radio]) => {
      tasks.set(
        key,
        this.part(key, stage => this.ofRadio(radio, stage)),
      );
    });
    const waiting = new Set(tasks.values());
    const work = [...waiting].map(task =>
      task.found.then(
        found => {
          songs.push(...found.songs);
          near.push(...found.near);
          waiting.delete(task);
        },
        (error: unknown) => {
          failed.add(error instanceof OpenSourceError ? error.source : 'ListenBrainz');
          waiting.delete(task);
        },
      ),
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.all(work),
      new Promise<void>(resolve => (timer = setTimeout(resolve, DISCOVERY.budgetMs))),
    ]);
    clearTimeout(timer);
    waiting.forEach(task => failed.add(task.stage.source));
    return { songs: [...songs], near: [...new Set(near)], failed: [...failed] };
  }

  /**
   * What one artist or radio brings, asked once a visit. A failure is forgotten, so the next playlist asks again, and
   * so is a part that is not {@link DiscoveryPart.lasting}.
   */
  private part(key: string, find: (stage: DiscoveryStage) => Promise<DiscoveryPart>): DiscoveryTask {
    const known = this.parts.get(key);
    if (known !== undefined) {
      return known;
    }
    const stage: DiscoveryStage = { source: 'ListenBrainz' };
    const task = { stage, found: find(stage) };
    this.parts.set(key, task);
    task.found.then(
      found => {
        if (!found.lasting) {
          this.parts.delete(key);
        }
      },
      () => this.parts.delete(key),
    );
    return task;
  }

  private async ofArtist(name: string, stage: DiscoveryStage): Promise<DiscoveryPart> {
    this.stopIfRefused('ListenBrainz', 'ReccoBeats');
    stage.source = 'MusicBrainz';
    // The atlas may still be on its way: the id it has is surer than a search by name. The wait is part of finding the
    // artist, so a playlist out of time meanwhile names MusicBrainz. An artist looked for without the atlas, when it
    // failed, is looked for again next time, when the atlas may have it.
    const { known, lasting } = await this.atlas.artistIdOf(name).then(
      id => ({ known: id, lasting: true }),
      () => ({ known: undefined, lasting: false }),
    );
    const mbid = known ?? (await this.findArtist(name));
    if (mbid === undefined) {
      return { songs: [], near: [], lasting };
    }
    stage.source = 'ListenBrainz';
    const radio = await this.get<Readonly<Record<string, readonly ArtistRadioRow[]>>>(
      'ListenBrainz',
      `${LISTENBRAINZ_API_URL}/lb-radio/artist/${mbid}?mode=easy&max_similar_artists=${DISCOVERY.similarArtists}` +
        `&max_recordings_per_artist=${DISCOVERY.perArtist}&pop_begin=0&pop_end=100`,
    );
    const rows = Object.values(radio ?? {}).flat();
    const near = rows.flatMap(row =>
      row.similar_artist_name === undefined ? [] : [comparableName(row.similar_artist_name)],
    );
    const mbids = rows.flatMap(row => (row.recording_mbid === undefined ? [] : [row.recording_mbid]));
    return { songs: await this.songsOf(mbids, null, stage), near, lasting };
  }

  private async ofRadio(radio: GenreRadio, stage: DiscoveryStage): Promise<DiscoveryPart> {
    this.stopIfRefused('ListenBrainz', 'ReccoBeats');
    const tags = radio.tags.map(tag => `tag=${encodeURIComponent(tag)}`).join('&');
    const rows = await this.get<unknown>(
      'ListenBrainz',
      `${LISTENBRAINZ_API_URL}/lb-radio/tags?${tags}&operator=AND&pop_begin=0&pop_end=100&count=${DISCOVERY.perRadio}`,
    );
    const mbids = (Array.isArray(rows) ? (rows as readonly RadioRow[]) : []).flatMap(row =>
      row.recording_mbid === undefined ? [] : [row.recording_mbid],
    );
    return { songs: await this.songsOf(mbids, radio, stage), near: [], lasting: true };
  }

  /**
   * The id of a typed artist on MusicBrainz, when one artist alone bears the name, as its own or as another of its
   * names, and matches it well. MusicBrainz may rank a better known artist of another name first, such as Kate Bush
   * for "Bush"; and when namesakes match alike, nothing tells which one the person means: then none, as no radio is
   * better than another artist's.
   */
  private async findArtist(name: string): Promise<string | undefined> {
    const query = encodeURIComponent(`artist:"${name.replace(/"/g, '')}"`);
    const found = await this.get<MusicBrainzArtistSearch>(
      'MusicBrainz',
      `${MUSICBRAINZ_API_URL}/artist?query=${query}&fmt=json&limit=3`,
    );
    const wanted = comparableName(name);
    const [only, ...others] = (found?.artists ?? []).filter(
      artist =>
        (artist.score ?? 0) >= DISCOVERY.minScore &&
        [artist.name, ...(artist.aliases ?? []).map(alias => alias.name)].some(
          known => known !== undefined && comparableName(known) === wanted,
        ),
    );
    return others.length === 0 ? only?.id : undefined;
  }

  /** The songs of these recordings that have a code and a sound: their details from ListenBrainz, their sound from ReccoBeats. */
  private async songsOf(
    mbids: readonly string[],
    radio: GenreRadio | null,
    stage: DiscoveryStage,
  ): Promise<AtlasSong[]> {
    stage.source = 'ListenBrainz';
    const answers = await Promise.all(
      chunked([...new Set(mbids)], METADATA_BATCH).map(batch =>
        this.get<Readonly<Record<string, RecordingMetadata>>>(
          'ListenBrainz',
          `${LISTENBRAINZ_API_URL}/metadata/recording/?recording_mbids=${batch.join(',')}&inc=artist%20release`,
        ),
      ),
    );
    const recordings = answers
      .flatMap(answer => Object.entries(answer ?? {}).map(([mbid, metadata]) => recordingOf(mbid, metadata)))
      .filter(
        (recording): recording is OpenRecording =>
          recording !== null &&
          recording.isrcs.length > 0 &&
          !isAlternate(recording.title) &&
          !isSpecialTitle(recording.title) &&
          !namesSuicide(recording.title) &&
          isSongLength(recording.lengthMs),
      );
    stage.source = 'ReccoBeats';
    const pages = await Promise.all(
      chunked([...new Set(recordings.flatMap(recording => recording.isrcs.slice(0, 2)))], SOUND_BATCH).map(batch =>
        this.get<ReccoPage<FeaturesRow>>('ReccoBeats', `${RECCOBEATS_API_URL}/audio-features?ids=${batch.join(',')}`),
      ),
    );
    const rows = pages.flatMap(page => page?.content ?? []);
    return recordings.flatMap(recording => {
      const sound = soundOf(rows.filter(row => recording.isrcs.includes(row.isrc ?? '')));
      return sound === null
        ? []
        : [
            liveSong(
              recording,
              sound,
              radio === null ? [] : [radio.family],
              radio === null || radio.style === null ? [] : [radio.style],
            ),
          ];
    });
  }

  /**
   * A GET to an open service, at most {@link DISCOVERY.perHost} at a time, within its timeout; to MusicBrainz one at a
   * time, and {@link DISCOVERY.musicBrainzGapMs} after its last answer at the soonest. A refusal of access stops the
   * page asking that service, and so does a MusicBrainz that is busy: the requests still waiting their turn are not
   * sent either.
   *
   * @returns The answer, or null for a 404.
   * @throws {OpenSourceError} On any other failure, or when the service refused before.
   */
  private async get<T>(source: OpenSource, url: string): Promise<T | null> {
    this.stopIfRefused(source);
    await this.turn(source);
    let sent = false;
    try {
      // The service may have refused while this request waited for its turn.
      this.stopIfRefused(source);
      sent = true;
      return await firstValueFrom(this.http.get<T>(url).pipe(timeout(OPEN_TIMEOUT_MS[source])));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        return null;
      }
      if (
        error instanceof HttpErrorResponse &&
        ([401, 403].includes(error.status) || (source === 'MusicBrainz' && error.status === 503))
      ) {
        this.refused.add(source);
      }
      throw new OpenSourceError(source);
    } finally {
      this.release(source, sent);
    }
  }

  /**
   * Fails at once when one of these services refused: a part that needs it would only be thrown away at its step,
   * after asking the others in vain.
   *
   * @throws {OpenSourceError} Naming the first of them that refused.
   */
  private stopIfRefused(...sources: readonly OpenSource[]): void {
    const refused = sources.find(source => this.refused.has(source));
    if (refused !== undefined) {
      throw new OpenSourceError(refused);
    }
  }

  private turn(source: OpenSource): Promise<void> {
    const busy = this.busy.get(source) ?? 0;
    if (busy < (source === 'MusicBrainz' ? 1 : DISCOVERY.perHost)) {
      this.busy.set(source, busy + 1);
      return Promise.resolve();
    }
    return new Promise(resolve => this.queue.set(source, [...(this.queue.get(source) ?? []), resolve]));
  }

  /** Ends a turn: MusicBrainz's ends a while after the answer of a request sent, so the next one waits. */
  private release(source: OpenSource, sent: boolean): void {
    if (sent && source === 'MusicBrainz') {
      setTimeout(() => this.handOver(source), DISCOVERY.musicBrainzGapMs);
    } else {
      this.handOver(source);
    }
  }

  private handOver(source: OpenSource): void {
    const next = this.queue.get(source)?.shift();
    if (next === undefined) {
      // A turn is handed over only after it was taken, which counted the source as busy.
      this.busy.set(source, (this.busy.get(source) as number) - 1);
    } else {
      next();
    }
  }
}
