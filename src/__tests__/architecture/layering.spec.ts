import { describe, expect, it } from 'vitest';

import { importsOf, readSource, requireFiles, resolveRelative } from './_helpers';

/** The layers of the app, each in its folder with a barrel and a path alias, and what each may import. */
const LAYERS = {
  models: { folder: 'src/app/models', alias: '@models', mayImport: [] },
  constants: { folder: 'src/app/constants', alias: '@constants', mayImport: ['@models'] },
  helpers: { folder: 'src/app/helpers', alias: '@helpers', mayImport: ['@models', '@constants'] },
  services: { folder: 'src/app/services', alias: '@services', mayImport: ['@models', '@constants', '@helpers'] },
  guards: { folder: 'src/app/guards', alias: '@guards', mayImport: ['@models', '@constants', '@helpers', '@services'] },
  views: {
    folder: 'src/app/components/views',
    alias: '@views',
    mayImport: ['@models', '@constants', '@helpers', '@services', '@guards'],
  },
} as const;

const ALIASES: string[] = Object.values(LAYERS).map(layer => layer.alias);

describe('Given the layers of the app', () => {
  for (const [name, layer] of Object.entries(LAYERS)) {
    describe(`When a file of ${name} imports from the app`, () => {
      const files = requireFiles(layer.folder).filter(file => file.endsWith('.ts'));
      const allowed: string[] = [...layer.mayImport];

      it(`Then it imports only ${allowed.join(', ') || 'nothing of the app'}, through the aliases`, () => {
        const wrong = files.flatMap(file =>
          importsOf(readSource(file))
            .filter(specifier => ALIASES.includes(specifier) && !allowed.includes(specifier))
            .map(specifier => `${file} imports ${specifier}`),
        );

        expect(wrong, `A ${name} file may import only: ${allowed.join(', ') || 'nothing of the app'}`).toEqual([]);
      });

      it('Then a relative import stays inside its layer: the other layers are reached by alias', () => {
        const escaping = files.flatMap(file =>
          importsOf(readSource(file))
            .filter(specifier => specifier.startsWith('.'))
            .filter(specifier => !resolveRelative(file, specifier).startsWith(`${layer.folder}/`))
            .map(specifier => `${file} imports ${specifier}`),
        );

        expect(escaping, 'Import the other layer through its alias').toEqual([]);
      });
    });
  }
});
