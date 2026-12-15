import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, retry, timeout } from 'rxjs';

import { ATLAS_TIMEOUT_MS, ATLAS_URL } from '@constants';
import { atlasSongs, comparableName } from '@helpers';
import type { AtlasFile, AtlasFileArtist, AtlasSong } from '@models';

import { LanguageService } from './language.service';

/**
 * The atlas: the songs a playlist starts from, built offline from open data with the mood of their sound and of their
 * words (`scripts/atlas`). It is a file of the page, downloaded once a visit, when a screen first needs it.
 */
@Injectable({ providedIn: 'root' })
export class AtlasService {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly file = signal<AtlasFile | undefined>(undefined);
  private loading: Promise<void> | undefined;

  /** The songs, with the mood a person reading the page in its language can trust; none until the atlas is loaded. */
  readonly songs = computed<readonly AtlasSong[]>(() => {
    const file = this.file();
    return file === undefined ? [] : atlasSongs(file, this.language.current());
  });

  private readonly artists = computed(
    () => new Map((this.file()?.artists ?? []).map(artist => [comparableName(artist.n), artist] as const)),
  );

  /**
   * Downloads the atlas, once: the screens that need it all ask, and share one download. A failed download is
   * forgotten, so the next ask tries again.
   *
   * @returns When the atlas is loaded.
   * @throws {Error} When it does not download, even after a second try.
   */
  ready(): Promise<void> {
    this.loading ??= firstValueFrom(this.http.get<AtlasFile>(ATLAS_URL).pipe(timeout(ATLAS_TIMEOUT_MS), retry(1))).then(
      file => this.file.set(file),
      (error: unknown) => {
        this.loading = undefined;
        throw error;
      },
    );
    return this.loading;
  }

  /**
   * The MusicBrainz id of an artist of the atlas.
   *
   * @param name The name as the person typed it.
   * @returns The id, or undefined when the atlas does not have the artist, or is not loaded.
   */
  artistIdOf(name: string): string | undefined {
    return this.artists().get(comparableName(name))?.id;
  }

  /**
   * The artists of the atlas that people listen to together with these.
   *
   * @param names Comparable names of artists.
   * @returns Their neighbours, as comparable names; none for an artist the atlas does not have.
   */
  nearOf(names: Iterable<string>): Set<string> {
    const all = this.file()?.artists ?? [];
    const near = new Set<string>();
    for (const name of names) {
      for (const index of this.artists().get(name)?.near ?? []) {
        const other: AtlasFileArtist | undefined = all[index];
        if (other !== undefined) {
          near.add(comparableName(other.n));
        }
      }
    }
    return near;
  }
}
