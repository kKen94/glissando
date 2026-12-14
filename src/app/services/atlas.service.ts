import { Injectable } from '@angular/core';

import { ATLAS_ROWS } from '@constants';
import { songKey, toSong } from '@helpers';
import type { AtlasSong } from '@models';

/** The songs a playlist is made from, read from the atlas once, until the real atlas replaces it. */
@Injectable({ providedIn: 'root' })
export class AtlasService {
  /** Every song of the atlas, in the order of its rows. */
  readonly songs: readonly AtlasSong[] = ATLAS_ROWS.map(toSong);

  private readonly byKey = new Map(this.songs.map(song => [songKey(song), song]));

  /**
   * The song a key names, such as a song of a playlist read back from storage.
   *
   * @param key The key of a song, as {@link songKey} writes it.
   * @returns The song, or undefined when the atlas has none with that key.
   */
  songOf(key: string): AtlasSong | undefined {
    return this.byKey.get(key);
  }
}
