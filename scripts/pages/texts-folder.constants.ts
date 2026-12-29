import { join } from 'node:path';

/** The texts of the page, one file for each language. */
export const TEXTS_FOLDER = join(import.meta.dirname, '..', '..', 'public', 'i18n');
