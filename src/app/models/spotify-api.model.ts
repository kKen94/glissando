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

/** A song of Spotify's search answer, as far as the page reads it. */
export interface TrackItem {
  readonly uri: string;
  readonly external_urls?: { readonly spotify?: string };
  readonly artists?: readonly { readonly name: string }[];
  readonly album?: { readonly images?: readonly { readonly url: string; readonly width?: number | null }[] };
}
