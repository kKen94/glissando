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
  /** The artists the person plays on Spotify, by comparable name, with how much. */
  readonly listenedArtists: ReadonlyMap<string, number>;
  /** The comparable names of the artists the open services found near the typed ones. */
  readonly nearTyped: ReadonlySet<string>;
  /** How close each artist is to those the person plays or typed, by MusicBrainz id: see `AtlasLoaded`. */
  readonly close: ReadonlyMap<string, number>;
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
  /** It has little of the faces of its stop: no nearer song was left. */
  readonly approximate: boolean;
  /**
   * The stop it takes, from 0: a stop no song could fill is left out of the list, so from there on a song's stop is
   * past its place.
   */
  readonly stop: number;
}

/** One candidate of one stop: the song, its place in the pool, its own cost there, and the face it shows. */
export interface StopCandidate {
  readonly index: number;
  readonly cost: number;
  readonly approximate: boolean;
  /** The place in MOODS of the face the song shows at the stop. */
  readonly face: number;
}

/** A song of a list, while it is planned: its place in the pool, or -1 for one not there, and what it is at its stop. */
export interface StopPick extends Omit<StopCandidate, 'cost'> {
  readonly stop: number;
}

/** The songs of a list so far, as far as the faces of its ends go: the stop of each, and the face it shows there. */
export interface ShownFaces {
  readonly stops: readonly number[];
  readonly faces: readonly number[];
}

/** The faces picked for one end of a list, when there are several: the stops of the end, and the level of each face. */
export interface SharedFaces {
  readonly stops: number;
  readonly levels: MoodLevels;
}

/** What the planner knows of each song of the pool, computed once per plan. */
export interface PoolSong {
  readonly song: AtlasSong;
  readonly key: string;
  /** The comparable name of the whole credit, such as `zuccherofeatpavarotti`. */
  readonly artist: string;
  /** The comparable title, which a cover of the song shares. */
  readonly title: string;
  /**
   * The names the song goes by, which another version of it shares: its code, and its comparable title with its
   * artist's MusicBrainz id and with its artist's name.
   */
  readonly identities: readonly string[];
  /** The levels after the faces of a family lend each other weight, for the moves from a song to the next. */
  readonly smooth: readonly number[];
  readonly taste: number;
  /** How far from itself its mood may be, as nobody is sure of it: see PATH.doubt. */
  readonly doubt: number;
  readonly known: boolean;
  /** Whether it is by an artist the person plays and did not type: see PATH.playedShare. */
  readonly played: boolean;
  /** Whether it was found live, not by an artist the person typed, next to an atlas: see PATH.foundShare. */
  readonly found: boolean;
  /** How many lists ago it was in a playlist: 0 for the last one; undefined when it was not. */
  readonly age: number | undefined;
}

/** A partial playlist of the beam search: the songs in order, and what they cost. */
export interface BeamState extends ShownFaces {
  readonly picks: readonly number[];
  /** The stop of each song: a stop no song could fill is left out of the list. */
  readonly stops: readonly number[];
  readonly approximate: readonly boolean[];
  readonly cost: number;
}

/** A stop of the path: its levels and its energy, and how both change from the stop before. */
export interface PathTarget {
  /** The levels of the stop, possibly between two whole levels. */
  readonly levels: readonly number[];
  readonly energy: number;
  readonly step: { readonly energy: number; readonly mood: number } | undefined;
  /** Whether the stop is calm or joyful without sadness: no song listeners feel as down or sad takes it. */
  readonly sadFree: boolean;
}
