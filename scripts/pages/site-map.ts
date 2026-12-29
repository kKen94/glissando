import { LANGUAGES } from '@constants';

import { pageAddress } from './page-address';

/**
 * The list of the pages for search engines: one for each language. The other screens are steps of the app, and which
 * page is the translation of which is in the pages already.
 *
 * @returns The text of `sitemap.xml`.
 */
export const siteMap = (): string =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...LANGUAGES.map(language => `<url><loc>${pageAddress(language)}</loc></url>`),
    '</urlset>\n',
  ].join('\n');
