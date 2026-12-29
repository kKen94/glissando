/**
 * Where the page keeps what it remembers. Local storage lasts across visits; session storage lasts until the tab
 * closes, which is enough to come back from Spotify's sign-in page without losing the playlist.
 */
export const STORAGE_KEYS = {
  /** The person's Client ID, and whether it came from someone else's link: local. */
  key: 'glissando.spotify.key',
  /** The access and refresh tokens, with the expiry and the person's name: local. */
  session: 'glissando.spotify.session',
  /** The PKCE verifier, the state and the screen to come back to, during the sign-in: session. */
  signIn: 'glissando.spotify.signIn',
  /** The language the person picked: local. */
  language: 'glissando.language',
  /** The language of the page the person came in by, such as `/it`: session. */
  visitLanguage: 'glissando.visitLanguage',
  /** How the person uses the page, and their tastes: local. */
  taste: 'glissando.taste',
  /** The moods of this playlist: session. */
  moods: 'glissando.moods',
  /** The playlist being made: session. */
  playlist: 'glissando.playlist',
  /** The songs liked and changed, which the next playlists prefer or avoid, and the faces corrected: local. */
  feedback: 'glissando.feedback',
  /** The songs of the last playlists, which the next ones take less often: local. */
  recent: 'glissando.recent',
} as const;
