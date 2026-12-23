/**
 * The atlas as the page downloads it, built offline from open data by `scripts/atlas`: an index of every artist, and the
 * songs in pieces, of which a playlist downloads those it may need. It is written by columns, with short keys, to keep
 * the files small; `AtlasSong` is the song the page works with.
 */
export interface AtlasIndexFile {
  readonly version: string;
  /** The day it was built, as YYYY-MM-DD. */
  readonly built: string;
  /** The sources to credit. */
  readonly credits: string;
  /** The sets of genres the artists have, each once. */
  readonly genres: readonly AtlasFileGenres[];
  readonly artists: AtlasFileArtists;
  /** The pieces: the place of each names its file, such as `0.json`. */
  readonly pieces: readonly AtlasFilePiece[];
}

/** Some families of genres, and some genres, as the last part of their translation key, such as `classicRock`. */
export interface AtlasFileGenres {
  readonly f: readonly string[];
  readonly s: readonly string[];
}

/** Every artist of the atlas, the most listened first, by columns. */
export interface AtlasFileArtists {
  /** Names. */
  readonly n: readonly string[];
  /** Genres, by their place in `genres`. */
  readonly g: readonly number[];
  /** The piece with the songs of each, by its place in `pieces`. */
  readonly p: readonly number[];
}

/** What a piece of the atlas holds. */
export interface AtlasFilePiece {
  /** How many songs. */
  readonly n: number;
  /** How many of its songs are by artists of each family. */
  readonly f: Readonly<Record<string, number>>;
  /** How many of its songs are by artists of each genre, by the last part of its translation key. */
  readonly s: Readonly<Record<string, number>>;
  /** How many of its songs came out in each decade a person can pick. */
  readonly d: Readonly<Record<string, number>>;
  /** How many of its songs are in each language of `Lyrics`; those in other languages are left out. */
  readonly l: Readonly<Record<string, number>>;
  /** Whether it has the best known artists among those with its genres. */
  readonly best: boolean;
}

/**
 * The map of the artists: who is listened to by the same people is near on it. The page downloads it only to choose for
 * the artists a person plays or typed.
 */
export interface AtlasMapFile {
  /** How many numbers place an artist. */
  readonly d: number;
  /** The numbers of every artist, in the order of the index: one letter each, see `MAP_LETTERS`. */
  readonly v: string;
}

/** A piece of the atlas: some artists with all their songs, by columns. */
export interface AtlasPieceFile {
  readonly artists: {
    /** Their places in the index. */
    readonly a: readonly number[];
    /** Their MusicBrainz ids. */
    readonly id: readonly string[];
    /**
     * For each, the artists people listen to with it, by their places in the index, the closest first. The page goes by the
     * map instead: the next build can leave them out.
     */
    readonly near: readonly (readonly number[])[];
  };
  readonly songs: AtlasFileSongs;
}

/** The songs of a piece, by columns: the values of a song have the same place in each. */
export interface AtlasFileSongs {
  /** Titles. */
  readonly t: readonly string[];
  /** The artist of each, by its place among those of the piece. */
  readonly a: readonly number[];
  /** The artists as credited, such as "Max Pezzali & Nek"; '' for the name of the artist alone. */
  readonly w: readonly string[];
  /** Years; 0 when unknown. */
  readonly y: readonly number[];
  /** Languages, one letter each: see `LANGUAGE_LETTERS`. */
  readonly l: string;
  /**
   * Sounds, seven letters each: valence, energy, danceability, acousticness, instrumentalness and speechiness, from 0 to
   * 63 by their place in `SOUND_LETTERS`, then the mode, 0 or 1.
   */
  readonly snd: string;
  /**
   * How strongly listeners feel each face, as a reader estimated: ten digits each, from 0 to 9, three to a level, in the
   * order of MOODS; ten dashes when nobody did.
   */
  readonly m: string;
  /** How well that reader knew them, one digit each: 0 not at all, 1 the artist or the style, 2 the recording. */
  readonly c: string;
  /**
   * How many people listen to them, one digit each: the tenth each is in among the songs in its language, from 0, the
   * least known, to 9.
   */
  readonly h: string;
  /** International codes; '' when unknown. */
  readonly i: readonly string[];
}
