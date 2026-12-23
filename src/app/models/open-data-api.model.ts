/**
 * The answers of the open services, as far as the page and the atlas script read them. Every field may be missing:
 * the code checks each one before it trusts it.
 */

/** One recording of a ListenBrainz radio by genre: its MusicBrainz id and how popular it is, as a percentile. */
export interface RadioRow {
  readonly recording_mbid?: string;
  readonly percent?: number;
}

/** One recording of a ListenBrainz radio by artist, under the id of the artist it is by. */
export interface ArtistRadioRow {
  readonly recording_mbid?: string;
  readonly similar_artist_mbid?: string;
  readonly similar_artist_name?: string;
  readonly total_listen_count?: number;
}

/** The details ListenBrainz gives of one recording, with `inc=artist release`. */
export interface RecordingMetadata {
  readonly artist?: {
    readonly name?: string;
    readonly artists?: readonly {
      readonly artist_mbid?: string;
      readonly name?: string;
      readonly area?: string | null;
    }[];
  };
  readonly recording?: {
    readonly name?: string;
    readonly length?: number | null;
    readonly isrcs?: readonly string[] | null;
  };
  readonly release?: { readonly year?: number | null };
}

/** One artist that people listen to together with another, from ListenBrainz Labs. */
export interface SimilarArtistRow {
  readonly artist_mbid?: string;
  readonly name?: string;
  readonly score?: number;
  readonly reference_mbid?: string;
}

/**
 * One artist of a MusicBrainz search, with how well it matches the text, from 0 to 100, and the other names it goes
 * by, when it has any.
 */
interface MusicBrainzArtist {
  readonly id?: string;
  readonly name?: string;
  readonly score?: number;
  readonly aliases?: readonly { readonly name?: string }[];
}

/** A MusicBrainz search of artists. */
export interface MusicBrainzArtistSearch {
  readonly artists?: readonly MusicBrainzArtist[];
}

/** One row of ReccoBeats' audio features. */
export interface FeaturesRow {
  readonly id?: string;
  readonly isrc?: string | null;
  readonly valence?: number;
  readonly energy?: number;
  readonly danceability?: number;
  readonly acousticness?: number;
  readonly instrumentalness?: number;
  readonly speechiness?: number;
  readonly mode?: number;
}

/** One track of a ReccoBeats search. */
export interface ReccoTrack {
  readonly id?: string;
  readonly trackTitle?: string;
  readonly artists?: readonly { readonly id?: string; readonly name?: string }[];
  readonly durationMs?: number;
  readonly isrc?: string | null;
}

/** A page of ReccoBeats: the rows it found. */
export interface ReccoPage<T> {
  readonly content?: readonly T[];
  readonly totalPages?: number;
}

/** What LRCLIB has for a song. */
export interface LyricsRecord {
  readonly instrumental?: boolean;
  readonly plainLyrics?: string | null;
  readonly artistName?: string;
  readonly trackName?: string;
  readonly duration?: number;
}
