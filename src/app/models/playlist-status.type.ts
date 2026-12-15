/**
 * Where the playlist stands: none yet; looking for songs; ready; or failed, when no song could be found, as when the
 * atlas does not download.
 */
export type PlaylistStatus = 'idle' | 'gathering' | 'ready' | 'failed';
