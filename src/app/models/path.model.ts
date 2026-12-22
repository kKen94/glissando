import type { AtlasSong } from './atlas-song.model';
import type { Decade } from './decade.type';
import type { GenreChoice } from './genre.model';
import type { Lyrics } from './lyrics.type';
import type { MoodLevels } from './mood-levels.type';

/**
 * What a person prefers. The languages rule songs out; the genres too, unless too few songs are left; the rest only
 * makes a song a little cheaper, never more than its mood.
 */
export interface PathPreferences {
  /** The genres picked: whole families, or some genres of a family. */
  readonly genres: GenreChoice;
  readonly decades: ReadonlySet<Decade>;
  readonly lyrics: ReadonlySet<Lyrics>;
  readonly artists: readonly string[];
  /** Songs liked before, by key: another version of a liked song is liked too. */
  readonly liked: ReadonlySet<string>;
  /** Songs changed before, by key: these stay out, and so do their other versions. */
  readonly avoided: ReadonlySet<string>;
  /** The songs the person plays or saved on Spotify, as title and artist pairs. */
  readonly listenedSongs: ReadonlySet<string>;
  /** The comparable names of the artists the person plays on Spotify. */
  readonly listenedArtists: ReadonlySet<string>;
  /** The comparable names of the artists near the typed ones, and near the listened ones. */
  readonly nearTyped: ReadonlySet<string>;
  readonly nearListened: ReadonlySet<string>;
  /** The keys of the songs of the last playlists, the most recent first: another version of one counts as it. */
  readonly recent: readonly (readonly string[])[];
}

/** A playlist to plan: from one mood to the other, in so many songs. */
export interface PathRequest {
  readonly feel: MoodLevels;
  readonly goal: MoodLevels;
  readonly size: number;
  readonly preferences: PathPreferences;
  /** The seed of the little chance in the choice: the same seed gives the same list. */
  readonly seed: number;
}

/** One song of a planned path, with what it took to place it. */
export interface PathStop {
  readonly song: AtlasSong;
  /** Its mood was farther from its stop than the gate allows: no nearer song was left. */
  readonly approximate: boolean;
  /**
   * The stop it takes, from 0: a stop no song could fill is left out of the list, so from there on a song's stop is
   * past its place.
   */
  readonly stop: number;
}

/** One candidate of one stop: the song, its place in the pool, and its own cost there. */
export interface StopCandidate {
  readonly index: number;
  readonly cost: number;
  readonly approximate: boolean;
}

/** What the planner knows of each song of the pool, computed once per plan. */
export interface PoolSong {
  readonly song: AtlasSong;
  readonly key: string;
  /** The comparable name of the whole credit, such as `zuccherofeatpavarotti`. */
  readonly artist: string;
  /**
   * The names the song goes by, which another version of it shares: its code, and its comparable title with its
   * artist's MusicBrainz id and with its artist's name.
   */
  readonly identities: readonly string[];
  /** The levels after the faces of a family lend each other weight. */
  readonly smooth: readonly number[];
  readonly taste: number;
  readonly known: boolean;
  /** How many lists ago it was in a playlist: 0 for the last one; undefined when it was not. */
  readonly age: number | undefined;
}

/** A partial playlist of the beam search: the songs in order, and what they cost. */
export interface BeamState {
  readonly picks: readonly number[];
  /** The stop of each song: a stop no song could fill is left out of the list. */
  readonly stops: readonly number[];
  readonly approximate: readonly boolean[];
  readonly cost: number;
}

/** A stop of the path: its smoothed levels and its energy, and how both change from the stop before. */
export interface PathTarget {
  /** The levels of the stop, possibly between two whole levels. */
  readonly levels: readonly number[];
  readonly smooth: readonly number[];
  readonly energy: number;
  readonly step: { readonly energy: number; readonly mood: number } | undefined;
  /** Whether the stop is calm or joyful without sadness: no song whose words are clearly down or sad takes it. */
  readonly sadFree: boolean;
}
