import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, retry, timeout } from 'rxjs';

import { ATLAS_FOLDER, ATLAS_TIMEOUT_MS } from '@constants';
import { closenessOf, comparableName, isFamilyId, piecesFor, placesOfNames, songsOfPiece, toldArtists } from '@helpers';
import type {
  AtlasFileGenres,
  AtlasIndexFile,
  AtlasLoaded,
  AtlasMapFile,
  AtlasPieceFile,
  AtlasSong,
  AtlasWanted,
  FamilyId,
} from '@models';

/**
 * The atlas: the songs a playlist starts from, built offline from open data, with what listeners feel with each
 * (`scripts/atlas`). Its index is downloaded when a screen first needs it, and its songs in pieces, those a playlist may
 * need: each file once a visit.
 */
@Injectable({ providedIn: 'root' })
export class AtlasService {
  private readonly http = inject(HttpClient);
  private readonly index = signal<AtlasIndexFile | undefined>(undefined);
  private readonly names = computed<ReadonlyMap<string, readonly number[]>>(() => {
    const index = this.index();
    return index === undefined ? new Map() : placesOfNames(index);
  });
  private indexing: Promise<AtlasIndexFile> | undefined;
  private mapping: Promise<AtlasMapFile> | undefined;
  /** The songs of the pieces asked, by the place of the piece in the index. */
  private readonly pieces = new Map<number, Promise<readonly AtlasSong[]>>();
  /** The MusicBrainz ids of the artists in the pieces that came, by the place of the artist in the index. */
  private readonly artists = new Map<number, string>();

  /**
   * Downloads the index, once: the screens that need it all ask, and share one download. A failed download is
   * forgotten, so the next ask tries again.
   *
   * @returns The index, once it is loaded.
   * @throws {Error} When it does not download, even after a second try.
   */
  ready(): Promise<AtlasIndexFile> {
    this.indexing ??= this.get<AtlasIndexFile>('index').then(
      index => {
        this.index.set(index);
        return index;
      },
      (error: unknown) => {
        this.indexing = undefined;
        throw error;
      },
    );
    return this.indexing;
  }

  /**
   * Downloads the map of the artists, once, as {@link ready} does with the index.
   *
   * @returns The map, once it is loaded.
   * @throws {Error} When it does not download, even after a second try.
   */
  map(): Promise<AtlasMapFile> {
    this.mapping ??= this.get<AtlasMapFile>('map').catch((error: unknown) => {
      this.mapping = undefined;
      throw error;
    });
    return this.mapping;
  }

  /**
   * Downloads the songs a playlist may need. A piece that does not download is left out, and asked again next time.
   *
   * @param wanted What the playlist wants.
   * @returns The songs, whether every piece came, and how close their artists are to the person's.
   * @throws {Error} When nothing downloads.
   */
  async load(wanted: AtlasWanted): Promise<AtlasLoaded> {
    const index = await this.ready();
    const closeness = await this.closeness(index, wanted);
    const pieces = await Promise.allSettled(
      piecesFor(index, this.names(), wanted, closeness).map(place => this.piece(index, place)),
    );
    const songs = pieces.flatMap(piece => (piece.status === 'fulfilled' ? piece.value : []));
    if (songs.length === 0) {
      throw new Error('No piece of the atlas came.');
    }
    return {
      songs,
      came: pieces.every(piece => piece.status === 'fulfilled') ? 'all' : 'some',
      close: new Map(
        closeness.length === 0 ? [] : [...this.artists].map(([place, id]) => [id, closeness[place] as number]),
      ),
    };
  }

  /**
   * The MusicBrainz id of an artist of the atlas: of the most listened one, when some have the same name.
   *
   * @param name The name as the person typed it.
   * @returns The id, or undefined when the atlas does not have the artist.
   * @throws {Error} When the index, or the piece with the artist, does not download.
   */
  async artistIdOf(name: string): Promise<string | undefined> {
    const index = await this.ready();
    const place = this.names().get(comparableName(name))?.[0];
    if (place === undefined) {
      return undefined;
    }
    await this.piece(index, index.artists.p[place] as number);
    return this.artists.get(place);
  }

  /**
   * The families of an artist of the atlas.
   *
   * @param name The name of the artist.
   * @returns The families of every artist with this name; none for one the atlas does not have, or before it is loaded.
   */
  familiesOf(name: string): readonly FamilyId[] {
    const index = this.index();
    const places = this.names().get(comparableName(name)) ?? [];
    return index === undefined
      ? []
      : places
          .flatMap(place => (index.genres[index.artists.g[place] as number] as AtlasFileGenres).f)
          .filter(isFamilyId);
  }

  /**
   * How close every artist is to those the person plays or typed, by its place in the index. Empty when they said none of
   * the atlas, or when the map does not download: then the playlist goes by the rest.
   */
  private async closeness(index: AtlasIndexFile, wanted: AtlasWanted): Promise<readonly number[]> {
    const told = toldArtists(wanted.played, wanted.artists.map(comparableName), name => this.names().get(name) ?? []);
    if (told.size === 0) {
      return [];
    }
    return this.map().then(
      map => closenessOf(index, map, told),
      () => [],
    );
  }

  /** The songs of a piece, downloaded once: a failure is forgotten, so the next ask tries again. */
  private piece(index: AtlasIndexFile, place: number): Promise<readonly AtlasSong[]> {
    const known = this.pieces.get(place);
    if (known !== undefined) {
      return known;
    }
    const songs = this.get<AtlasPieceFile>(String(place)).then(piece => {
      piece.artists.a.forEach((artist, own) => this.artists.set(artist, piece.artists.id[own] as string));
      return songsOfPiece(index, piece);
    });
    this.pieces.set(place, songs);
    songs.catch(() => this.pieces.delete(place));
    return songs;
  }

  /** A file of the atlas, asked twice at most. */
  private get<T>(name: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${ATLAS_FOLDER}/${name}.json`).pipe(timeout(ATLAS_TIMEOUT_MS), retry(1)));
  }
}
