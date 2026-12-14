/**
 * Where the reading of a person's listening on Spotify stands: no account connected; an account connected before the
 * page asked to read it; not read yet; being read; read; or failed. Read can still mean that none of it is known to
 * the page.
 */
export type ListeningState = 'off' | 'needsPermission' | 'idle' | 'loading' | 'ready' | 'failed';
