/**
 * The atlas as the page downloads it: the songs, built offline from open data by `scripts/atlas`, with the numbers of
 * their sound and of their words. Short keys keep the file small; `AtlasSong` is the song the page works with.
 */
export interface AtlasFile {
  readonly version: string;
  /** The day it was built, as YYYY-MM-DD. */
  readonly built: string;
  /** The sources to credit. */
  readonly credits: string;
  readonly artists: readonly AtlasFileArtist[];
  readonly songs: readonly AtlasFileSong[];
}

/** An artist of the atlas: its name, its MusicBrainz id and the artists of the atlas that sound like it, by place. */
export interface AtlasFileArtist {
  readonly n: string;
  readonly id: string;
  readonly near: readonly number[];
}

/** A song of the atlas. Example: `{t: 'Gli anni', a: 12, y: 1995, l: 'it', f: ['pop'], …}`. */
export interface AtlasFileSong {
  /** Title. */
  readonly t: string;
  /** Artist, by its place in `artists`. */
  readonly a: number;
  /** Year; null when unknown. */
  readonly y: number | null;
  /** Language of the lyrics: a language of `Lyrics`, `none` for no words, '' for another or unknown language. */
  readonly l: string;
  /** Families of genres. */
  readonly f: readonly string[];
  /** Genres, as the last part of their translation key, such as `classicRock`. */
  readonly s: readonly string[];
  /** Sound: valence, energy, danceability, acousticness, instrumentalness, speechiness and mode, in hundredths. */
  readonly snd: readonly number[];
  /**
   * What the words say: ten digits from 0 to 6, the levels in halves (5 is 2.5), in the order of MOODS; '' when nobody
   * read them.
   */
  readonly m: string;
  /** How sure the reading of the words is: 0, 1 or 2. */
  readonly c: number;
  /** Its international code; '' when unknown. */
  readonly i: string;
}
