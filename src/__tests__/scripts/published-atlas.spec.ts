import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from '@angular/service-worker/config';
import { describe, expect, it } from 'vitest';

import { ATLAS_FOLDER } from '@constants';
import type { AtlasIndexFile, AtlasMapFile } from '@models';

import { PUBLIC_DIR, WORKER_CONFIG_FILE } from '../_paths';

/** A file of the atlas the page uses now, from the repository. */
const read = <T>(name: string): T =>
  JSON.parse(readFileSync(join(PUBLIC_DIR, ATLAS_FOLDER, `${name}.json`), 'utf8')) as T;

describe('Given the atlas in the repository', () => {
  it('Then it has the map of its own artists: without it, no playlist would know who is close to the ones a person plays', () => {
    const map = read<AtlasMapFile>('map');

    expect(map.v).toHaveLength(map.d * read<AtlasIndexFile>('index').artists.n.length);
  });

  it('Then the installed app keeps it, and not the one before, which stays on the site for a while', () => {
    const { assetGroups } = JSON.parse(readFileSync(WORKER_CONFIG_FILE, 'utf8')) as Config;
    const files = assetGroups?.flatMap(group => group.resources.files ?? []);

    expect(files?.filter(file => file.includes('atlas'))).toEqual([`/${ATLAS_FOLDER}/*.json`]);
  });
});
