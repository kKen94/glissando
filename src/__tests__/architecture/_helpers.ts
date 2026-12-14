import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

/** The repository root, found from this file so a run from any folder reads the same files. */
const ROOT = resolve(import.meta.dirname, '../../..');

/**
 * Every file under a folder, at any depth, as paths relative to the repository root.
 *
 * Fails when the folder is missing or empty: a rule that reads nothing would pass without checking anything.
 *
 * @param folder The folder to read, relative to the repository root.
 * @returns The files, sorted.
 */
export const requireFiles = (folder: string): string[] => {
  const start = join(ROOT, folder);
  if (!existsSync(start)) {
    throw new Error(`The folder ${folder} does not exist: the rule would check nothing.`);
  }
  const walk = (path: string): string[] =>
    statSync(path).isDirectory() ? readdirSync(path).flatMap(entry => walk(join(path, entry))) : [path];
  const files = walk(start).map(path => relative(ROOT, path));
  if (files.length === 0) {
    throw new Error(`The folder ${folder} is empty: the rule would check nothing.`);
  }
  return files.sort();
};

/**
 * Reads a file of the repository.
 *
 * @param path The file, relative to the repository root.
 * @returns Its text.
 */
export const readSource = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

/**
 * Removes the comments from TypeScript source, so a rule never matches an import or a key written in a comment.
 *
 * @param source TypeScript source.
 * @returns The source without block and line comments; strings are kept.
 */
export const stripComments = (source: string): string => source.replace(/\/\*[\s\S]*?\*\/|(?<![:'"`\\])\/\/.*$/gm, '');

/**
 * The module specifiers a TypeScript file imports or re-exports, static or dynamic.
 *
 * @param source TypeScript source.
 * @returns The specifiers, in the order they appear.
 */
export const importsOf = (source: string): string[] =>
  [...stripComments(source).matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)].map(
    match => match[1] ?? '',
  );

/**
 * Where a relative import points, relative to the repository root.
 *
 * @param file The importing file, relative to the repository root.
 * @param specifier The relative specifier, such as `../services`.
 * @returns The target path, relative to the repository root.
 */
export const resolveRelative = (file: string, specifier: string): string =>
  relative(ROOT, resolve(join(ROOT, dirname(file)), specifier));
