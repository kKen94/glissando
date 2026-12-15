/** A song found on Spotify: what to add to a playlist, where it opens, and its cover. */
export interface SpotifyTrack {
  readonly uri: string;
  readonly url: string;
  /** The smallest album cover that is still sharp at the size the list shows it. */
  readonly cover: string | undefined;
}

/** A playlist saved in the person's account. */
export interface SavedPlaylist {
  readonly name: string;
  readonly url: string;
  readonly count: number;
}

/** What Spotify's search answers, as far as the page reads it. */
export interface SearchResponse {
  readonly tracks?: { readonly items?: readonly TrackItem[] };
}

/** An artist among a person's most played. */
export interface TopArtist {
  readonly name: string;
  /**
   * Spotify's genres for the artist. Its documentation no longer lists the field (checked on 2026-12-14): a missing
   * field and an empty list both mean that Spotify gave none.
   */
  readonly genres: readonly string[];
}

/** A song of a person's listening: among the ones they play most, or among the ones they like. */
export interface ListenedTrack {
  readonly title: string;
  readonly artists: readonly string[];
}

/** A song in Spotify's answers about a person's listening, as far as the page reads it. */
export interface ListenedTrackItem {
  readonly name?: unknown;
  readonly artists?: readonly { readonly name?: unknown }[];
}

/** What Spotify answers for a person's most played artists, as far as the page reads it. */
export interface TopArtistsResponse {
  readonly items?: readonly { readonly name?: unknown; readonly genres?: unknown }[];
}

/** What Spotify answers for a person's most played songs, as far as the page reads it. */
export interface TopTracksResponse {
  readonly items?: readonly ListenedTrackItem[];
}

/**
 * What Spotify answers for a page of a person's Liked Songs, as far as the page reads it: how many they have in all,
 * and the songs of the page. An item may come without its song, when Spotify no longer has it.
 */
export interface SavedTracksResponse {
  readonly total?: unknown;
  readonly items?: readonly { readonly track?: ListenedTrackItem | null }[];
}

/** A song of Spotify's search answer, as far as the page reads it. */
export interface TrackItem {
  readonly uri: string;
  readonly external_urls?: { readonly spotify?: string };
  readonly artists?: readonly { readonly name: string }[];
  readonly album?: { readonly images?: readonly { readonly url: string; readonly width?: number | null }[] };
}
