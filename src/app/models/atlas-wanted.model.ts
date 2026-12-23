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
  /** How much the person plays each artist on Spotify, by comparable name: the pieces near them come more often. */
  readonly played: ReadonlyMap<string, number>;
  /** Draws the pieces when there are more than a playlist needs: another playlist gets others. */
  readonly seed: number;
}

/** What a playlist got of the atlas. */
export interface AtlasLoaded {
  readonly songs: readonly AtlasSong[];
  /** Whether every piece came, or some did not: then the playlist is made from fewer songs, and says so. */
  readonly came: 'some' | 'all';
  /**
   * How close each artist is to those the person plays or typed, by MusicBrainz id: from 1, the closest, to 0. Empty when
   * the page knows none of theirs.
   */
  readonly close: ReadonlyMap<string, number>;
}
