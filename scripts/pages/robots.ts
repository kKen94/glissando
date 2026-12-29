import { SITE_URL } from './site-url.constants';

/**
 * What a search engine may read, all of it, and where the list of the pages is.
 *
 * @returns The text of `robots.txt`.
 */
export const robots = (): string => `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
