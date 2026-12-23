/** The songs of one of the last playlists, which the next ones take less often. */
export interface RecentList {
  /** When the playlist was made, in milliseconds: it tells one playlist from another. */
  readonly made: number;
  /** The keys of its songs, see `songKey`. */
  readonly songs: readonly string[];
  /** Whether it was chosen knowing the person's listening on Spotify. */
  readonly listening: boolean;
}
