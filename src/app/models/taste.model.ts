import type { Decade } from './decade.type';
import type { FamilyId, GenreChoice } from './genre.model';
import type { Lyrics } from './lyrics.type';
import type { Mode } from './mode.type';

/** What the page remembers of a person across visits. */
export interface Taste {
  readonly mode: Mode | undefined;
  readonly genres: GenreChoice;
  /**
   * Whether the genres were ever set, by the person or with the families of their listening. Only before that does the
   * listening pick them: once set, even emptied, they are the person's. Disconnecting Spotify unsets them when no genre
   * picked by hand is left.
   */
  readonly genresSet: boolean;
  /**
   * The families of the genres that the person's listening on Spotify picked, each taken whole as it picked them. They
   * start no radio of the open services, and they are deleted when the person disconnects Spotify, as Spotify asks of
   * what an app learns from its data. The listening never picks single genres: a family the person drops, cuts to some
   * of its genres or picks again is theirs from then on, and the families around it keep where they came from.
   */
  readonly familiesFromListening: readonly FamilyId[];
  readonly artists: readonly string[];
  readonly decades: readonly Decade[];
  readonly lyrics: readonly Lyrics[];
  /** Whether they have made a playlist before: the next visit starts from the moods. */
  readonly returning: boolean;
}
