import { MINUTES_PER_HOUR } from '@constants';
import type { Duration } from '@models';

/**
 * How long a playlist lasts, in words.
 *
 * @param minutes Its minutes.
 * @returns The key of "about 20 min", "about 1 h" or "about 1 h 20 min", with its values.
 */
export const durationOf = (minutes: number): Duration => {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  if (hours === 0) {
    return { key: 'playlist.duration.minutes', params: { minutes: rest } };
  }
  if (rest === 0) {
    return { key: 'playlist.duration.hours', params: { hours } };
  }
  return { key: 'playlist.duration.hoursMinutes', params: { hours, minutes: rest } };
};
