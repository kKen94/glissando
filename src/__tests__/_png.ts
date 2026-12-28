import { readFileSync } from 'node:fs';

/**
 * What a phone cares about in the picture of an icon, from the start of its PNG.
 *
 * @param path The file.
 * @returns Its size as a page says it, such as `192x192`, and whether it is opaque: a phone paints clear corners black.
 */
export const iconOf = (path: string): { size: string; isOpaque: boolean } => {
  const picture = readFileSync(path);
  const withoutAlpha = 2;
  return {
    size: `${picture.readUInt32BE(16)}x${picture.readUInt32BE(20)}`,
    isOpaque: picture.readUInt8(25) === withoutAlpha,
  };
};
