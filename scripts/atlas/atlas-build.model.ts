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
 * An answer of Wikidata's query service: one row for each artist, with its MusicBrainz id and its sitelinks, or one
 * for each genre of an artist, with the genre's English name.
 */
export interface WikidataAnswer {
  readonly results?: {
    readonly bindings?: readonly {
      readonly mbid?: { readonly value?: string };
      readonly n?: { readonly value?: string };
      readonly label?: { readonly value?: string };
    }[];
  };
}

/** A famous artist the atlas starts from, with the families and genres of its tags. */
export interface SeedArtist {
  readonly mbid: string;
  readonly name: string;
  readonly italian: boolean;
  readonly families: readonly FamilyId[];
  readonly styles: readonly string[];
}

/** A popularity window of a radio, as percentiles. */
export interface PopularityWindow {
  readonly from: number;
  readonly to: number;
}

/** What LRCLIB had for a song: its words, saved in a file of the cache; no words; or nothing found. */
export type LyricsState = 'text' | 'instrumental' | 'missing';

/** What a reader of the words said of one song: the ten levels as digits, how sure, and the language. */
export interface Rating {
  /** Ten digits from 0 to 6, the levels in halves (5 is 2.5), in the order of MOODS. */
  readonly v: string;
  /** 0, 1 or 2. */
  readonly c: number;
  /** The language of the words: it, en, es, fr, de, or another two-letter code. */
  readonly l: string;
  /** Whether a reader found suicide or self-harm at the centre of the words: such a song stays out of the atlas. */
  readonly harm?: boolean;
}

/** One recording of a MusicBrainz search, with the date of its first release: YYYY, YYYY-MM or YYYY-MM-DD. */
export interface MusicBrainzRecording {
  readonly id?: string;
  readonly 'first-release-date'?: string;
}

/** A MusicBrainz search of recordings. */
export interface MusicBrainzRecordingSearch {
  readonly recordings?: readonly MusicBrainzRecording[];
}

/** One of an artist's most listened recordings, from ListenBrainz's popularity: the fields the atlas reads. */
export interface TopRecordingRow {
  readonly recording_mbid?: string;
  readonly total_listen_count?: number;
}

/** Everything the merge reads from the cache. */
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
