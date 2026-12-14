import type { Decade } from './decade.type';
import type { FamilyId } from './genre.model';
import type { Lyrics } from './lyrics.type';
import type { MoodLevels } from './mood-levels.type';

/** What a person prefers: each one makes a song closer, none of them rules a song out. */
export interface PathPreferences {
  readonly families: ReadonlySet<FamilyId>;
  readonly decades: ReadonlySet<Decade>;
  readonly lyrics: ReadonlySet<Lyrics>;
  readonly artists: readonly string[];
  /** Songs liked before, by key. */
  readonly liked: ReadonlySet<string>;
  /** Songs changed before, by key: these stay out. */
  readonly avoided: ReadonlySet<string>;
  /** The songs of the atlas the person plays most on Spotify, by key. */
  readonly listenedSongs: ReadonlySet<string>;
  /** The comparable names of the artists the person plays most on Spotify. */
  readonly listenedArtists: ReadonlySet<string>;
}

/** A playlist to plan: from one mood to the other, in so many songs. */
export interface PathRequest {
  readonly feel: MoodLevels;
  readonly goal: MoodLevels;
  readonly size: number;
  readonly preferences: PathPreferences;
}
