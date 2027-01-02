import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { PREVIEW_FILE } from './preview-file.constants';
import { SITE_URL } from './site-url.constants';

/**
 * The address of the picture shown with a link to the page. The apps that show it keep it by its address, and would go
 * on with the old one: so the address ends with a mark of the picture, and a new picture has another address.
 *
 * @returns The address, such as `https://…/preview.jpg?v=99731e92`.
 */
export const previewAddress = (): string => {
  const mark = createHash('sha256').update(readFileSync(PREVIEW_FILE)).digest('hex').slice(0, 8);
  return `${SITE_URL}/${basename(PREVIEW_FILE)}?v=${mark}`;
};
