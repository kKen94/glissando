import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { readSource, requireFiles } from './_helpers';

/** The folder of every type, interface, enum and class of the app that is not an Angular building block. */
const MODELS = 'src/app/models/';

/** The decorators of the Angular building blocks: these classes live with their role, not in models. */
const ANGULAR_DECORATORS = new Set(['Component', 'Directive', 'Injectable', 'NgModule', 'Pipe']);

/**
 * Whether a class is an Angular building block, by its decorator.
 *
 * @param node The class.
 * @returns True for a component, a directive, a pipe, a service or a module.
 */
const isAngularClass = (node: ts.ClassDeclaration): boolean =>
  (ts.getDecorators(node) ?? []).some(
    decorator =>
      ts.isCallExpression(decorator.expression) &&
      ts.isIdentifier(decorator.expression.expression) &&
      ANGULAR_DECORATORS.has(decorator.expression.expression.text),
  );

/**
 * The types, interfaces, enums and classes a file declares, at any depth, except the Angular building blocks.
 *
 * The file is parsed, so a declaration written in a comment or in a string is not one.
 *
 * @param file The file, relative to the repository root.
 * @returns Their names.
 */
const declarationsOf = (file: string): string[] => {
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isEnumDeclaration(node)) {
      names.push(node.name.text);
    } else if (ts.isClassDeclaration(node) && !isAngularClass(node)) {
      names.push(node.name?.text ?? 'an unnamed class');
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readSource(file), ts.ScriptTarget.Latest, true));
  return names;
};

describe('Given the TypeScript files of the app', () => {
  const files = requireFiles('src/app').filter(file => file.endsWith('.ts'));

  it('Then every type, interface, enum and class lives in models, except the Angular building blocks', () => {
    const inModels = files.filter(file => file.startsWith(MODELS)).flatMap(declarationsOf);
    const misplaced = files
      .filter(file => !file.startsWith(MODELS))
      .flatMap(file => declarationsOf(file).map(name => `${file}: ${name}`));

    expect(inModels.length, 'The rule must see the declarations of models, or it checks nothing').toBeGreaterThan(0);
    expect(misplaced, 'Move these into a file of src/app/models, and import them from @models').toEqual([]);
  });
});
