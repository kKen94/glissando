import { languagePath } from '@helpers';
import type { Language } from '@models';

import { SITE_URL } from './site-url.constants';

/**
 * The address of the page of a language on the published site.
 *
 * @param language The language.
 * @returns The address, such as `https://…/it`.
 */
export const pageAddress = (language: Language): string => `${SITE_URL}/${languagePath(language)}`;
