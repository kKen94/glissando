/**
 * How much each preference brings a song closer: its distance is multiplied by these. A song the person plays most on
 * Spotify comes closest, and since its artist is one they play too, both weights apply. A song by the artist of the
 * song before moves away instead, so one artist does not fill the list. The floor keeps preferences working when a song
 * sits exactly on the path. First values, to be tuned on real playlists.
 */
export const PATH_WEIGHTS = {
  family: 0.75,
  decade: 0.85,
  lyrics: 0.85,
  artist: 0.7,
  liked: 0.85,
  listenedSong: 0.6,
  listenedArtist: 0.8,
  sameArtistInARow: 1.3,
  floor: 0.5,
} as const;

/** A typed artist matches from three characters on, so a single letter does not match everyone. */
export const MIN_ARTIST_TEXT = 3;
