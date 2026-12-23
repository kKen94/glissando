import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ATLAS_FOLDER } from '@constants';
import type { AtlasIndexFile, AtlasMapFile } from '@models';

/** A file of the atlas the page uses now, from the repository. */
const read = <T>(name: string): T =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../../../public', ATLAS_FOLDER, `${name}.json`), 'utf8')) as T;

describe('Given the atlas in the repository', () => {
  it('Then it has the map of its own artists: without it, no playlist would know who is close to the ones a person plays', () => {
    const map = read<AtlasMapFile>('map');

    expect(map.v).toHaveLength(map.d * read<AtlasIndexFile>('index').artists.n.length);
  });
});
