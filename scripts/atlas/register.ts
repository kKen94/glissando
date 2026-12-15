/**
 * Lets Node run the atlas scripts with the app's own code: it resolves the path aliases of tsconfig.json, such as
 * `@constants`, and the imports written without an extension, such as `./moods.constants`, to the TypeScript files.
 * Node strips the types itself.
 *
 * Usage: `node --import ./scripts/atlas/register.ts scripts/atlas/build.ts`.
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = join(import.meta.dirname, '..', '..', 'src', 'app');

const ALIASES: Readonly<Record<string, string>> = {
  '@constants': join(APP, 'constants', 'index.ts'),
  '@helpers': join(APP, 'helpers', 'index.ts'),
  '@models': join(APP, 'models', 'index.ts'),
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    const alias = ALIASES[specifier];
    if (alias !== undefined) {
      return { url: pathToFileURL(alias).href, shortCircuit: true };
    }
    const relative = specifier.startsWith('./') || specifier.startsWith('../');
    if (relative && context.parentURL?.startsWith('file:') === true && !/\.(?:[cm]?[jt]s|json)$/.test(specifier)) {
      const base = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
      const found = [`${base}.ts`, join(base, 'index.ts')].find(path => existsSync(path));
      if (found !== undefined) {
        return { url: pathToFileURL(found).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});
