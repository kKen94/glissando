/**
 * The bare path of an address of the app: without its query, its fragment and the slashes around it.
 *
 * @param url An address from the page's root, such as `/genres?x=1`.
 * @returns The path, such as `genres`; empty for the root.
 */
export const addressPath = (url: string): string => url.replace(/[?#].*$/s, '').replace(/^\/+|\/+$/g, '');
