import { COVER_MIN_WIDTH, SHARED_KEY_PARAMETER } from '@constants';
import type { TrackItem } from '@models';

import { comparableName } from './atlas.helper';

/**
 * The key in what a person pastes in the field of the Client ID: the one a Glissando link carries, such as the link the
 * settings give to share, or the text as it is.
 */
export const keyIn = (text: string): string =>
  new URLSearchParams(text.split('#')[1]).get(SHARED_KEY_PARAMETER) ?? text;

/** Whether an artist of the atlas and one of Spotify's are the same, written alike or one inside the other. */
export const sameArtist = (wanted: string, found: string): boolean => {
  const a = comparableName(wanted);
  const b = comparableName(found);
  return a.length > 0 && b.length > 0 && (a.includes(b) || b.includes(a));
};

/**
 * The cover of a song found on Spotify: the smallest image that stays sharp at the size it is shown.
 *
 * @param track A song of a search.
 * @returns The image's address, or undefined when the album has none.
 */
export const coverOf = (track: TrackItem): string | undefined => {
  const images = [...(track.album?.images ?? [])].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (images.find(image => (image.width ?? 0) >= COVER_MIN_WIDTH) ?? images.at(-1))?.url;
};
