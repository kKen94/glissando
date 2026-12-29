import { join } from 'node:path';

/** The site as the build writes it, and as GitHub Pages gives it. */
export const BROWSER_FOLDER = join(import.meta.dirname, '..', '..', 'dist', 'glissando', 'browser');
