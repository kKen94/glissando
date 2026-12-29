import { SITE_URL } from './site-url.constants';

/** The name of the site, which a search engine shows above its results, in the words of schema.org. */
export const SITE_DATA = { '@type': 'WebSite', name: 'Glissando', url: `${SITE_URL}/` } as const;
