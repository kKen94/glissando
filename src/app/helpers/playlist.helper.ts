import { PLAYLIST_SIZE } from '@constants';

/**
 * A playlist size within {@link PLAYLIST_SIZE}, rounded.
 *
 * @param size Any number of songs.
 * @returns The nearest size the page allows.
 */
export const clampSize = (size: number): number =>
  Math.min(PLAYLIST_SIZE.max, Math.max(PLAYLIST_SIZE.min, Math.round(size)));
