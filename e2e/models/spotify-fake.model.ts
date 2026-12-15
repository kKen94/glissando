/** What the fake Spotify was asked, so a test can prove each part of it was used. */
export interface SpotifyFake {
  /** The songs each saved playlist received. */
  readonly saved: string[][];
  /**
   * How many times each part answered: the sign-in, the token, the person's name, their most played artists and songs,
   * their liked songs, the searches, the new playlists.
   */
  readonly hits: Record<
    'authorize' | 'token' | 'me' | 'topArtists' | 'topTracks' | 'liked' | 'search' | 'create',
    number
  >;
  /** The calls it does not know, which it answers with 501. */
  readonly unexpected: string[];
}
