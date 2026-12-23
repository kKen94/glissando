import type { AtlasSong } from './atlas-song.model';
import type { Familiarity } from './familiarity.type';
import type { SpotifyTrack } from './spotify-api.model';

/** A song of the playlist as the list shows it. */
export interface PlannedSong {
  readonly song: AtlasSong;
  readonly key: string;
  /** The face the list shows next to it, by its place in MOODS: its own strongest, or the one the person gave it. */
  readonly face: number;
  /** Whether the person gave it that face. */
  readonly corrected: boolean;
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
