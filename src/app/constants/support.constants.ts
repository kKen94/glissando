import type { Language } from '@models';

/** The public issues of the repository: where a person asks about their data. */
export const ISSUES_URL = 'https://github.com/kKen94/glissando/issues';

/** Where a person tells of a wrong face, a problem or an idea: GitHub asks which, and shows the form for it. */
export const REPORT_URL = `${ISSUES_URL}/new/choose`;

/**
 * Find A Helpline in each language: the lines where somebody listens, country by country, checked with who runs them.
 * One address and no phone number: a number written here would grow old, and the language does not tell the country.
 */
export const HELPLINES_URLS: Readonly<Record<Language, string>> = {
  en: 'https://findahelpline.com',
  it: 'https://findahelpline.com/it-IT',
  de: 'https://findahelpline.com/de-DE',
  es: 'https://findahelpline.com/es-ES',
  fr: 'https://findahelpline.com/fr-FR',
};
