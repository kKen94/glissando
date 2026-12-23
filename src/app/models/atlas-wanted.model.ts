import type { AtlasSong } from './atlas-song.model';
import type { Decade } from './decade.type';
import type { GenreChoice } from './genre.model';
import type { Lyrics } from './lyrics.type';

/** What a playlist wants of the atlas, to download the pieces it may need and no other. */
export interface AtlasWanted {
  /** The genres picked; none for every genre. */
  readonly genres: GenreChoice;
  /** The decades picked; none for every year. */
  readonly decades: readonly Decade[];
  /** The languages picked; none for every language. */
  readonly lyrics: readonly Lyrics[];
  /** The artists typed. */
  readonly artists: readonly string[];
  /** The artists the person plays on Spotify, as comparable names: the pieces with many of them come more often. */
  readonly played: ReadonlySet<string>;
  /** Draws the pieces when there are more than a playlist needs: another playlist gets others. */
  readonly seed: number;
}

/** What a playlist got of the atlas. */
export interface AtlasLoaded {
  readonly songs: readonly AtlasSong[];
  /** Whether every piece came, or some did not: then the playlist is made from fewer songs, and says so. */
  readonly came: 'some' | 'all';
}
