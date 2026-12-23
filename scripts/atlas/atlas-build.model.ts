/** The types of the script that builds the atlas: what each phase saves in the cache, for the next phase to read. */
import type { FamilyId, OpenRecording, SoundFeatures } from '@models';

/** One radio of ListenBrainz the candidates come from: a family, maybe one of its genres, and its tags. */
export interface Radio {
  readonly family: FamilyId;
  /** The genre, as the last part of its translation key, such as `classicRock`; null for an Italian radio. */
  readonly style: string | null;
  readonly tags: readonly string[];
  readonly count: number;
}

/** A recording some radio proposed, with every family and genre that proposed it. */
export interface Candidate {
  readonly mbid: string;
  readonly popularity: number;
  readonly families: readonly FamilyId[];
  readonly styles: readonly string[];
  /** Whether an Italian radio proposed it. */
  readonly italianRadio: boolean;
}

/** A candidate chosen for the atlas, with its details from ListenBrainz. */
export interface Chosen extends OpenRecording {
  /**
   * The year of the release ListenBrainz names, often a reissue: the merge takes the earlier of it and the first release
   * MusicBrainz knows of the recording. Null when unknown.
   */
  readonly year: number | null;
  readonly popularity: number;
  readonly families: readonly FamilyId[];
  readonly styles: readonly string[];
  readonly italian: boolean;
}

/** One tag people gave an artist on MusicBrainz, and how many gave it. */
export interface ArtistTag {
  readonly tag: string;
  readonly count: number;
}

/** What ListenBrainz says of an artist, with `inc=tag`: its name, its country and the tags people gave it. */
export interface ArtistMetadata {
  readonly artist_mbid?: string;
  readonly name?: string;
  readonly area?: string | null;
  readonly tag?: { readonly artist?: readonly { readonly tag?: string; readonly count?: number }[] };
}

/** What the cache keeps of an artist ListenBrainz knows. */
export interface KnownArtist {
  readonly name: string;
  readonly area: string | null;
  readonly tags: readonly ArtistTag[];
}

/**
 * An answer of Wikidata's query service: one row for each artist, with its MusicBrainz id and its sitelinks; or one
 * for each genre of an artist, with the genre's English name; or one for each song of an artist, with its item, its
 * titles in some languages, separated by tabs, its sitelinks and the year it first came out.
 */
export interface WikidataAnswer {
  readonly results?: {
    readonly bindings?: readonly {
      readonly mbid?: { readonly value?: string };
      readonly n?: { readonly value?: string };
      readonly label?: { readonly value?: string };
      readonly song?: { readonly value?: string };
      readonly titles?: { readonly value?: string };
      readonly year?: { readonly value?: string };
    }[];
  };
}

/** A song of a famous artist that has an article on some Wikipedia. */
export interface KnownSong {
  /** Its item of Wikidata, such as Q187745. */
  readonly id: string;
  /** Its titles, one for each way some language writes it. */
  readonly titles: readonly string[];
  /** On how many Wikipedias it has an article. */
  readonly articles: number;
  /** The year it first came out; null when Wikidata does not say. */
  readonly year: number | null;
}

/** What MusicBrainz knows of a song of an artist: its recording on the most releases, with the codes of them all. */
export interface SongRecording {
  readonly mbid: string;
  readonly title: string;
  /** The artists as MusicBrainz credits them, such as "Max Pezzali & Nek". */
  readonly artist: string;
  /** The MusicBrainz id of the first artist credited. */
  readonly artistMbid: string;
  readonly lengthMs: number | null;
  /** On how many official releases the song is, in any of its plain recordings. */
  readonly releases: number;
  readonly isrcs: readonly string[];
  /** The year of the first release of any of them; null when unknown. */
  readonly year: number | null;
}

/** The recording of a known song, with the earlier of the years the two sources give. */
export interface KnownRecording extends SongRecording {
  /** The titles of the song. */
  readonly titles: readonly string[];
}

/** A famous artist the atlas starts from, with the families and genres of its tags. */
export interface SeedArtist {
  readonly mbid: string;
  readonly name: string;
  readonly italian: boolean;
  readonly families: readonly FamilyId[];
  readonly styles: readonly string[];
}

/** What LRCLIB had for a song: its words, saved in a file of the cache; no words; or nothing found. */
export type LyricsState = 'text' | 'instrumental' | 'missing';

/** A song for the readers: what they need to estimate what listeners feel with it. */
export interface SongToRead {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly year: number | null;
  /** Its genres, or its families when it has none. */
  readonly genres: readonly string[];
  /** As the atlas keeps it: valence, energy, danceability, acousticness, instrumentalness, speechiness and mode. */
  readonly sound: readonly number[];
  /** Whether its words were found. */
  readonly words: boolean;
}

/**
 * What a reader said of one song: how strongly thirty listeners who understand its language would feel each face, how
 * well the reader knew it, and the language it is sung in.
 */
export interface Rating {
  /** Ten digits from 0 to 9, three to a level, in the order of MOODS. */
  readonly v: string;
  /** 0 not at all, 1 its artist or its style, 2 the recording. */
  readonly c: number;
  /** it, en, es, fr, de, or another two-letter code; `none` for a song nobody sings. */
  readonly l: string;
  /** Whether suicide or self-harm is at the centre of the song: such a song stays out of the atlas. */
  readonly harm?: boolean;
}

/** One recording of a MusicBrainz search, with the date of its first release: YYYY, YYYY-MM or YYYY-MM-DD. */
export interface MusicBrainzRecording {
  readonly id?: string;
  readonly title?: string;
  /** What tells it from the others with its title, such as "live, 1986-07-12: Wembley Stadium". */
  readonly disambiguation?: string;
  /** In milliseconds. */
  readonly length?: number | null;
  readonly 'artist-credit'?: readonly {
    readonly name?: string;
    /** What stands between this artist and the next, such as " & ". */
    readonly joinphrase?: string;
    readonly artist?: { readonly id?: string };
  }[];
  readonly 'first-release-date'?: string;
  readonly isrcs?: readonly string[];
  readonly releases?: readonly unknown[];
}

/** A MusicBrainz search of recordings. */
export interface MusicBrainzRecordingSearch {
  /** How many recordings match, of which the answer holds the first. */
  readonly count?: number;
  readonly recordings?: readonly MusicBrainzRecording[];
}

/** One of an artist's most listened recordings, from ListenBrainz's popularity: the fields the atlas reads. */
export interface TopRecordingRow {
  readonly recording_mbid?: string;
  readonly total_listen_count?: number;
}

/** The songs of the atlas the page uses now, by the id the script gives each: what its phases know of them. */
export interface KeptSongs {
  readonly candidates: readonly Candidate[];
  readonly metadata: Readonly<Record<string, OpenRecording>>;
  readonly sound: Readonly<Record<string, SoundFeatures>>;
  readonly lyrics: Readonly<Record<string, LyricsState>>;
  /** What a reader said of each; no levels for a song nobody read. */
  readonly ratings: Readonly<Record<string, Rating>>;
}

/** Everything the merge reads from the cache and from the atlas the page uses now. */
export interface MergeInput {
  readonly chosen: readonly Chosen[];
  readonly sound: Readonly<Record<string, SoundFeatures>>;
  readonly lyrics: Readonly<Record<string, LyricsState>>;
  readonly ratings: Readonly<Record<string, Rating>>;
  /** For each artist, the artists people listen to with it, the closest first, whether in the atlas or not. */
  readonly neighbours: Readonly<Record<string, readonly string[]>>;
  /** For each recording, the year of its first release MusicBrainz knows; null when it knows none. */
  readonly years: Readonly<Record<string, number | null>>;
}
