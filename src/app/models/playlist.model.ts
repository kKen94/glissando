import type { AtlasSong } from './atlas-song.model';
import type { Familiarity } from './familiarity.type';
import type { PathStop } from './path.model';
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
  /** Whether no song near enough to its stop was left, and this is the nearest one. */
  readonly approximate: boolean;
}

/** The change a person can undo: the song changed, its place, and whether it was liked. */
export interface Change {
  /** Its place, where the undo puts it back; undefined when a new plan had already left it out of the list. */
  readonly index: number | undefined;
  readonly stop: PathStop;
  /** Whether it was liked before the 👎: the undo gives the like back. */
  readonly liked: boolean;
}
