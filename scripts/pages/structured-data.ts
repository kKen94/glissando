import { DEFAULT_LANGUAGE, LANGUAGES } from '@constants';
import type { Language } from '@models';

import { pageAddress } from './page-address';
import { SITE_DATA } from './site-data.constants';
import { SITE_URL } from './site-url.constants';
import { textOf } from './text-of';
import type { Texts } from './texts.model';

/**
 * What a page tells search engines about the app, and the home page about the site too: they read the site's name only
 * there. The app has no stars: they would need real votes.
 *
 * @param language The language of the page.
 * @param texts Its texts.
 * @returns The data, as JSON-LD that is safe inside a `script` element.
 */
export const structuredData = (language: Language, texts: Texts): string => {
  const app = {
    '@type': 'WebApplication',
    name: SITE_DATA.name,
    url: pageAddress(language),
    description: textOf(texts, 'page.description'),
    image: `${SITE_URL}/preview.jpg`,
    inLanguage: LANGUAGES,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Any',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
  };
  const graph = language === DEFAULT_LANGUAGE ? [SITE_DATA, app] : [app];
  // Inside a script, `</script>` would close it even in a string: JSON writes the same text without the bracket.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
};
