import { DECADES, LYRICS } from '@constants';
import type { Decade, Lyrics } from '@models';

/**
 * Narrows any value to a decade.
 *
 * @param value A stored value.
 * @returns Whether it is one of {@link DECADES}.
 */
export const isDecade = (value: unknown): value is Decade => DECADES.some(decade => decade.id === value);

/**
 * Narrows any value to a language of the lyrics.
 *
 * @param value A stored value.
 * @returns Whether it is one of {@link LYRICS}.
 */
export const isLyrics = (value: unknown): value is Lyrics => LYRICS.some(lyrics => lyrics.id === value);
