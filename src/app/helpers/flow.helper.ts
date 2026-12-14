import { SCREENS } from '@constants';
import type { Screen } from '@models';

/**
 * The screen an address shows.
 *
 * @param url An address of the app, such as `/genres?x=1`.
 * @returns The screen, or undefined for an address that is not one.
 */
export const screenOf = (url: string): Screen | undefined => {
  const path = url.replace(/[?#].*$/s, '').replace(/^\/+|\/+$/g, '');
  return Object.values(SCREENS).find(screen => screen === path);
};

/**
 * Narrows a stored value to a screen.
 *
 * @param value A stored value, such as the screen to go back to after signing in.
 * @returns Whether it is one of {@link SCREENS}.
 */
export const isScreen = (value: unknown): value is Screen => Object.values(SCREENS).some(screen => screen === value);
