import type { Decade } from './decade.type';
import type { GenreChoice } from './genre.model';
import type { Lyrics } from './lyrics.type';
import type { Mode } from './mode.type';

/** What the page remembers of a person across visits. */
export interface Taste {
  readonly mode: Mode | undefined;
  readonly genres: GenreChoice;
  readonly artists: readonly string[];
  readonly decades: readonly Decade[];
  readonly lyrics: readonly Lyrics[];
  /** Whether they have made a playlist before: the next visit starts from the moods. */
  readonly returning: boolean;
}
