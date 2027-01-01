import { DEFAULT_LANGUAGE, LANGUAGES } from '@constants';
import type { Language } from '@models';

import { escapeHtml } from './escape-html';
import { pageAddress } from './page-address';
import { PREVIEW_SIZE } from './preview-size.constants';
import { SITE_URL } from './site-url.constants';
import { structuredData } from './structured-data';
import { textOf } from './text-of';
import type { Texts } from './texts.model';
import { WORDS_CLASS } from './words-class.constants';
import { WORDS_STYLE } from './words-style.constants';

/**
 * What the page of a language says of itself, to search engines and to the apps that show a preview of a link: they
 * read it without running the app. The page of each language lists those of all the others, itself included, and the
 * root is also the one for every other language (`x-default`).
 *
 * @param language The language.
 * @param texts Its texts.
 * @returns The lines of the head, from the title on.
 */
export const headOf = (language: Language, texts: Texts): string => {
  const say = (key: string): string => escapeHtml(textOf(texts, key));
  const address = pageAddress(language);
  return [
    `<title>${say('page.title')}</title>`,
    `<meta name="description" content="${say('page.description')}">`,
    '<meta name="robots" content="max-image-preview:large">',
    `<link rel="canonical" href="${address}">`,
    ...LANGUAGES.map(other => `<link rel="alternate" hreflang="${other}" href="${pageAddress(other)}">`),
    `<link rel="alternate" hreflang="x-default" href="${pageAddress(DEFAULT_LANGUAGE)}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:url" content="${address}">`,
    '<meta property="og:site_name" content="Glissando">',
    `<meta property="og:title" content="${say('page.previewTitle')}">`,
    `<meta property="og:description" content="${say('page.previewText')}">`,
    `<meta property="og:image" content="${SITE_URL}/preview.jpg">`,
    `<meta property="og:image:width" content="${PREVIEW_SIZE.width}">`,
    `<meta property="og:image:height" content="${PREVIEW_SIZE.height}">`,
    `<meta property="og:image:alt" content="${say('welcome.heroAlt')}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<script type="application/ld+json">${structuredData(language, texts)}</script>`,
    `<style>${WORDS_STYLE}</style>`,
    // Read only where nothing runs the page.
    `<noscript><style>.${WORDS_CLASS}{display:block}</style></noscript>`,
  ].join('\n    ');
};
