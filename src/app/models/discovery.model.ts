import type { AtlasSong } from './atlas-song.model';
import type { FamilyId } from './genre.model';

/** An open service the page asks while the playlist is made. */
export type OpenSource = 'ListenBrainz' | 'MusicBrainz' | 'ReccoBeats';

/** One radio of a genre: its tags, and the family and genre its songs belong to. */
export interface GenreRadio {
  readonly tags: readonly string[];
  readonly family: FamilyId;
  /** The genre, as the last part of its key; null for a family picked whole. */
  readonly style: string | null;
}

/**
 * Where to look for new songs: what the person typed and picked, never anything read from Spotify. The genres are left
 * out when the person's listening picked them.
 */
export interface DiscoverySeeds {
  readonly artists: readonly string[];
  readonly radios: readonly GenreRadio[];
}

/** What the page found: the songs, the comparable names of the artists near the typed ones, and who did not answer. */
export interface Discovery {
  readonly songs: readonly AtlasSong[];
  readonly near: readonly string[];
  readonly failed: readonly OpenSource[];
}

/** What a typed artist or a radio brought. */
export interface DiscoveryPart {
  readonly songs: readonly AtlasSong[];
  readonly near: readonly string[];
  /**
   * Whether the next playlists of the visit take it as it is: not for an artist looked for while the atlas had failed
   * to load, as the atlas may know the artist next time.
   */
  readonly lasting: boolean;
}
