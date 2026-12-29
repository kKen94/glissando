/**
 * What a `meta` line says, read as the app that makes a preview does: from the page as it arrives, not running it.
 *
 * @param html The page.
 * @param property The line, such as `og:title`.
 * @returns Its content; empty when there is no such line.
 */
export const contentOf = (html: string, property: string): string =>
  new RegExp(`<meta property="${property}" content="([^"]+)"`).exec(html)?.[1] ?? '';

/**
 * Where a page says its own address is, for search engines.
 *
 * @param html The page.
 * @returns The address; empty when the page says none.
 */
export const canonicalOf = (html: string): string => /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? '';
