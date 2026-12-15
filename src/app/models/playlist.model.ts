import type { AtlasSong } from './atlas-song.model';
import type { Familiarity } from './familiarity.type';
import type { SpotifyTrack } from './spotify-api.model';

/** A song of the playlist as the list shows it. */
export interface PlannedSong {
  readonly song: AtlasSong;
  readonly key: string;
  /** Its own strongest face, as the list shows it next to the song. */
  readonly face: string;
  readonly liked: boolean;
  /** The song on Spotify: undefined until it is looked up, null when Spotify does not have it. */
  readonly track: SpotifyTrack | null | undefined;
  /** Where it opens: the song on Spotify, or a search for it until it is found. */
  readonly link: string;
  /** How it meets the person's listening on Spotify; undefined when it does not, or the page has not read it. */
  readonly familiar: Familiarity | undefined;
}

/** The change a person can undo: which stop, and the song it had. */
export interface Change {
  readonly index: number;
  readonly song: AtlasSong;
}
