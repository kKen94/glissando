/** Why a request to Spotify failed, as the screens tell it apart. */
export type SpotifyFailure = 'notConnected' | 'notAllowed' | 'quota' | 'unavailable';

/** A request to Spotify that failed: the reason says what the person can do. */
export class SpotifyError extends Error {
  constructor(readonly reason: SpotifyFailure) {
    super(`Spotify: ${reason}`);
  }
}
