/** The types of the script that builds the atlas: what each phase saves in the cache, for the next phase to read. */
import type { AtlasIndexFile, AtlasPieceFile, FamilyId, OpenRecording, SoundFeatures } from '@models';

/** A recording that may enter the atlas: of an artist people listen to, or of the atlas before, with its genres. */
export interface Candidate {
  readonly mbid: string;
  /** How many times ListenBrainz counted it; 0 when unknown. */
  readonly listens: number;
  /** How many people it counted them from; 0 when unknown. */
  readonly listeners: number;
  /** Whether it is one of the songs with an article on Wikipedia. */
  readonly famous: boolean;
  readonly families: readonly FamilyId[];
  readonly styles: readonly string[];
  /** Whether its artist is Italian. */
  readonly italian: boolean;
}

/** A candidate chosen for the atlas, with its details from ListenBrainz. */
export interface Chosen extends OpenRecording {
  /**
   * The year of the release ListenBrainz names, often a reissue: the merge takes the earlier of it and the first release
   * MusicBrainz knows of the recording. Null when unknown.
   */
  readonly year: number | null;
  readonly listens: number;
  readonly listeners: number;
  readonly famous: boolean;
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
  /** How many times ListenBrainz counted its songs; 0 when unknown. */
  readonly listens: number;
  /** Whether one of its exact genres has few artists: it gives more songs, and people listen to them less. */
  readonly rare: boolean;
}

/** What LRCLIB had for a song: its words, saved in a file of the cache; no words; or nothing found. */
export type LyricsState = 'text' | 'instrumental' | 'missing';

/** Someone with a public account on ListenBrainz, without their name. */
export interface Listener {
  /** What is left of the name: enough to never ask twice, and nothing to read. */
  readonly u: string;
  /** The MusicBrainz ids of the artists of the atlas they play, the most played first. */
  readonly a: readonly string[];
}

/** What the cache keeps of the listeners: the artists whose listeners were asked, by id, and the people found. */
export interface ListenersFound {
  readonly asked: readonly string[];
  readonly people: readonly Listener[];
}

/**
 * Some artists that go together, as the places of the atlas and how much it says of each: those one person plays, those
 * played with an artist, or those of a genre.
 */
export type MapRow = readonly (readonly [artist: number, weight: number])[];

/** The songs or the artists for the readers, one line of text each, and the id behind each line's key. */
export interface LinesToRead {
  readonly keys: Readonly<Record<string, string>>;
  readonly lines: readonly string[];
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

/** What a reader said of one artist: the genres in which people who pick them are glad to hear it, the best first. */
export interface ArtistReading {
  readonly families: readonly FamilyId[];
  readonly styles: readonly string[];
  /** 0 not at all, 1 the kind of music it makes, 2 its music. */
  readonly c: number;
  /** Whether it stays out: its music is made for a scene of hate, or is mostly speech. */
  readonly out?: boolean;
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

/** What MusicBrainz's search of artists answers: the fields the atlas reads. */
export interface MusicBrainzArtistSearch {
  /** How many artists match, of which the answer holds a page. */
  readonly count?: number;
  readonly artists?: readonly {
    readonly id: string;
    readonly name: string;
    /** The name it is sorted by, in Latin letters, with the surname first. */
    readonly 'sort-name'?: string;
    readonly area?: { readonly name?: string };
    readonly tags?: readonly { readonly name: string; readonly count: number }[];
  }[];
}

/** For some exact genres, the artists people tagged with each on MusicBrainz, by their ids. */
export type TaggedArtists = Readonly<Record<string, Readonly<Record<string, KnownArtist>>>>;

/** One of an artist's most listened recordings, from ListenBrainz's popularity: the fields the atlas reads. */
export interface TopRecordingRow {
  readonly recording_mbid?: string;
  readonly recording_name?: string;
  readonly artist_mbids?: readonly string[];
  /** In milliseconds. */
  readonly length?: number | null;
  readonly total_listen_count?: number;
  readonly total_user_count?: number;
}

/** How many times ListenBrainz counted the songs of an artist. */
export interface ArtistListensRow {
  readonly artist_mbid?: string;
  readonly total_listen_count?: number | null;
}

/** The most listened artists of ListenBrainz in a period. */
export interface SitewideArtists {
  readonly payload?: { readonly artists?: readonly { readonly artist_mbid?: string | null }[] };
}

/** A song of an artist to take: its recording, how many times ListenBrainz counted it, and from how many people. */
export interface PickedSong {
  readonly mbid: string;
  readonly listens: number;
  readonly listeners: number;
}

/** The songs of the atlas the page uses now, by the id the script gives each: what its phases know of them. */
export interface KeptSongs {
  /** Their artists, by MusicBrainz id. */
  readonly artists: Readonly<Record<string, SeedArtist>>;
  readonly candidates: readonly Candidate[];
  readonly metadata: Readonly<Record<string, OpenRecording>>;
  readonly sound: Readonly<Record<string, SoundFeatures>>;
  readonly lyrics: Readonly<Record<string, LyricsState>>;
  /** What a reader said of each; no levels for a song nobody read. */
  readonly ratings: Readonly<Record<string, Rating>>;
}

/** What the script knows of the artists, by their MusicBrainz ids, to choose them and give them their genres. */
export interface ArtistSources {
  /** The Italian artists of Wikidata. */
  readonly italian: ReadonlySet<string>;
  /** Those of them who write their songs, by their occupation there. */
  readonly songwriters: ReadonlySet<string>;
  /** Those of any country who make music mostly for TV series, by their works there. */
  readonly composers: ReadonlySet<string>;
  /** What ListenBrainz says of each, and of their neighbours. */
  readonly known: Readonly<Record<string, KnownArtist | null>>;
  /** How many times ListenBrainz counted the songs of each. */
  readonly listens: Readonly<Record<string, number>>;
  /** The artists people listen to with each, the closest first. */
  readonly neighbours: Readonly<Record<string, readonly string[]>>;
}

/** Everything the merge reads from the cache and from the atlas the page uses now. */
export interface MergeInput {
  readonly chosen: readonly Chosen[];
  /** The artists the script knows, by MusicBrainz id: their name, genres and listens. */
  readonly artists: Readonly<Record<string, SeedArtist>>;
  /** The language of the songs whose words tell it, by id. */
  readonly languages: Readonly<Record<string, string>>;
  readonly sound: Readonly<Record<string, SoundFeatures>>;
  readonly lyrics: Readonly<Record<string, LyricsState>>;
  readonly ratings: Readonly<Record<string, Rating>>;
  /** For each artist, the artists people listen to with it, the closest first, whether in the atlas or not. */
  readonly neighbours: Readonly<Record<string, readonly string[]>>;
  /** For each recording, the year of its first release MusicBrainz knows; null when it knows none. */
  readonly years: Readonly<Record<string, number | null>>;
}

/** A song ready for the atlas. */
export interface AtlasRow {
  readonly title: string;
  /** The artists as credited, such as "Max Pezzali & Nek". */
  readonly credit: string;
  /** Its year; null when unknown. */
  readonly year: number | null;
  /** The language it is sung in, `none` for no words, or '' when unknown. */
  readonly language: string;
  readonly sound: SoundFeatures;
  /** What a reader said listeners feel: ten digits, or '' when nobody did. */
  readonly levels: string;
  /** How well that reader knew it, from 0 to 2. */
  readonly known: number;
  /** Its international code; '' when unknown. */
  readonly isrc: string;
  /** How many people ListenBrainz heard it from; 0 when unknown. */
  readonly listeners: number;
  /** Whether it has an article on Wikipedia. */
  readonly famous: boolean;
}

/** An artist ready for the atlas, with all its songs. */
export interface AtlasArtist {
  /** Its MusicBrainz id. */
  readonly id: string;
  readonly name: string;
  readonly families: readonly string[];
  readonly styles: readonly string[];
  /** How many times ListenBrainz counted its songs; 0 when unknown. */
  readonly listens: number;
  /** The artists people listen to with it, by their ids, the closest first, whether in the atlas or not. */
  readonly near: readonly string[];
  /** Its songs, the most listened first. */
  readonly songs: readonly AtlasRow[];
}

/** Some artists that go into one or more pieces of the atlas: most of their songs in one language, and alike genres. */
export interface ArtistGroup {
  readonly language: string;
  readonly artists: readonly AtlasArtist[];
  /** How many songs they have. */
  readonly songs: number;
  /** How many of those are of each family. */
  readonly families: ReadonlyMap<string, number>;
}

/** The files of the atlas: the index, with its version still empty, and the pieces. */
export interface AtlasFiles {
  readonly index: AtlasIndexFile;
  readonly pieces: readonly AtlasPieceFile[];
}
