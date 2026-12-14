import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';

import { readSource, requireFiles, stripComments } from './_helpers';

/** What a file of the app may be: its suffix says its role, so a rule can trust a name. */
const ROLES = [
  /\.component\.(ts|html|scss)$/,
  /\.service\.ts$/,
  /\.constants\.ts$/,
  /\.helper\.ts$/,
  /\.guard\.ts$/,
  /\.(model|enum|type)\.ts$/,
  /^app\.config\.ts$/,
  /\.routes\.ts$/,
  /^index\.ts$/,
];

describe('Given the names of the app files', () => {
  const files = requireFiles('src/app');

  it('Then every file name ends with its role', () => {
    const unknown = files.filter(file => !ROLES.some(role => role.test(basename(file))));

    expect(unknown, 'Rename these files so their suffix says their role, or add the role to ROLES').toEqual([]);
  });

  it('Then a barrel only re-exports, with no code of its own', () => {
    const barrels = files.filter(file => basename(file) === 'index.ts');
    const withCode = barrels.filter(file =>
      stripComments(readSource(file))
        .split('\n')
        .map(line => line.trim())
        .some(line => line !== '' && !/^export (type )?(\*|\{[^}]*\}) from '[^']+';$/.test(line)),
    );

    expect(barrels.length).toBeGreaterThan(0);
    expect(withCode, 'Move the code out of these barrels, into a file with a role').toEqual([]);
  });
});
