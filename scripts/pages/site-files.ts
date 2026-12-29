import { DEFAULT_LANGUAGE, LANGUAGES, SCREENS } from '@constants';
import { languagePath } from '@helpers';
import type { Language } from '@models';

import { languagePage } from './language-page';
import { robots } from './robots';
import { siteMap } from './site-map';
import type { Texts } from './texts.model';

/**
 * The files of the site that are made from the built page:
 *
 * - **a page for each language,** `index.html` for the default one and `it.html` and the like for the others: search
 *   engines and the previews of a link read them without running the app;
 * - **a page for each other screen,** such as `feel.html`, and `404.html`: copies of `index.html`, as `<base href>`
 *   keeps every file they load where it is. GitHub Pages answers `/feel` with `feel.html`; without it, the answer would
 *   have the status 404, and a link to that screen would show no preview where it is sent. Any other address gets
 *   `404.html`: being the page itself, it opens the app, which goes back to the start;
 * - **the list of the pages** and what a search engine may read.
 *
 * @param built The `index.html` that the build writes from `src/index.html`.
 * @param textsOf The texts of a language.
 * @returns The text of each file, by its name.
 */
export const siteFiles = (built: string, textsOf: (language: Language) => Texts): Readonly<Record<string, string>> => {
  const pageOf = (language: Language): string => languagePage(built, language, textsOf(language));
  const start = pageOf(DEFAULT_LANGUAGE);
  const screens = Object.values(SCREENS).filter(screen => screen !== SCREENS.welcome);
  return {
    ...Object.fromEntries(['index', ...screens, '404'].map(name => [`${name}.html`, start])),
    ...Object.fromEntries(
      LANGUAGES.filter(language => language !== DEFAULT_LANGUAGE).map(language => [
        `${languagePath(language)}.html`,
        pageOf(language),
      ]),
    ),
    'sitemap.xml': siteMap(),
    'robots.txt': robots(),
  };
};
