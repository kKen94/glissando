import { basename } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { readSource, requireFiles } from './_helpers';

/** The folder of every type, interface, enum and class of the app that is not an Angular building block. */
const MODELS = 'src/app/models/';

/** The decorators of the Angular building blocks: these classes live with their role, not in models. */
const ANGULAR_DECORATORS = new Set(['Component', 'Directive', 'Injectable', 'NgModule', 'Pipe']);

/** The files of an Angular building block: they hold their imports and their class, nothing else. */
const CLASS_FILES = /\.(component|directive|pipe|service)\.ts$/;

/** The files that may hold functions: the helpers, and the guards of the routes. */
const FUNCTION_FILES = /\.(helper|guard)\.ts$/;

/** The files of the guards of the routes: they hold their imports and their one function, nothing else. */
const GUARD_FILES = /\.guard\.ts$/;

/**
 * Parses a file of the app, so a declaration written in a comment or in a string is not one.
 *
 * @param file The file, relative to the repository root.
 * @returns Its syntax tree.
 */
const parse = (file: string): ts.SourceFile =>
  ts.createSourceFile(file, readSource(file), ts.ScriptTarget.Latest, true);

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
  visit(parse(file));
  return names;
};

/**
 * What a statement at the top of a file declares, to name it in a failure.
 *
 * @param statement The statement.
 * @param source The file.
 * @returns The names it declares, or its kind when it has no name.
 */
const nameOf = (statement: ts.Statement, source: ts.SourceFile): string => {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.map(declaration => declaration.name.getText(source)).join(', ');
  }
  if (
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isEnumDeclaration(statement)
  ) {
    return statement.name?.getText(source) ?? ts.SyntaxKind[statement.kind];
  }
  return ts.SyntaxKind[statement.kind];
};

/**
 * Whether an expression is a function, through parentheses, `as` and `satisfies`.
 *
 * @param node The value of a variable.
 * @returns True for an arrow function or a function expression.
 */
const isFunction = (node: ts.Expression | undefined): boolean => {
  let inner = node;
  while (
    inner !== undefined &&
    (ts.isParenthesizedExpression(inner) || ts.isAsExpression(inner) || ts.isSatisfiesExpression(inner))
  ) {
    inner = inner.expression;
  }
  return inner !== undefined && (ts.isArrowFunction(inner) || ts.isFunctionExpression(inner));
};

/**
 * Whether a statement at the top of a file declares one function and nothing else: a function declaration, or a
 * variable statement whose only variable holds a function.
 *
 * @param statement The statement.
 * @returns True for `function guard(…) { … }` and for `const needsStartGuard: CanActivateFn = () => …`.
 */
const declaresOneFunction = (statement: ts.Statement): boolean =>
  ts.isFunctionDeclaration(statement) ||
  (ts.isVariableStatement(statement) &&
    statement.declarationList.declarations.length === 1 &&
    isFunction(statement.declarationList.declarations[0]?.initializer));

/**
 * The functions declared at the top of a file: function declarations, and variables that hold a function.
 *
 * @param file The file, relative to the repository root.
 * @returns Their names.
 */
const functionsOf = (file: string): string[] => {
  const source = parse(file);
  return source.statements.flatMap(statement => {
    if (ts.isFunctionDeclaration(statement)) {
      return [statement.name?.text ?? 'an unnamed function'];
    }
    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations
        .filter(declaration => isFunction(declaration.initializer))
        .map(declaration => declaration.name.getText(source));
    }
    return [];
  });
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

  it('Then a component or a service file holds only its imports and its class', () => {
    const classFiles = files.filter(file => CLASS_FILES.test(basename(file)));
    const crowded = classFiles.flatMap(file => {
      const source = parse(file);
      const statements = source.statements.filter(statement => !ts.isImportDeclaration(statement));
      const others = statements
        .filter(statement => !ts.isClassDeclaration(statement))
        .map(statement => `${file}: ${nameOf(statement, source)}`);
      const classes = statements.length - others.length;
      return classes === 1 ? others : [...others, `${file}: ${classes} classes`];
    });

    expect(
      classFiles.length,
      'The rule must see the components and the services, or it checks nothing',
    ).toBeGreaterThan(0);
    expect(
      crowded,
      'Move functions into src/app/helpers, values into src/app/constants and types into src/app/models',
    ).toEqual([]);
  });

  it('Then a guard file holds only its imports and its function', () => {
    const guardFiles = files.filter(file => GUARD_FILES.test(basename(file)));
    const crowded = guardFiles.flatMap(file => {
      const source = parse(file);
      const statements = source.statements.filter(statement => !ts.isImportDeclaration(statement));
      const others = statements
        .filter(statement => !declaresOneFunction(statement))
        .map(statement => `${file}: ${nameOf(statement, source)}`);
      const functions = statements.length - others.length;
      return functions === 1 ? others : [...others, `${file}: ${functions} functions`];
    });

    expect(guardFiles.length, 'The rule must see the guards, or it checks nothing').toBeGreaterThan(0);
    expect(crowded, 'Move functions into src/app/helpers and values into src/app/constants').toEqual([]);
  });

  it('Then a function lives in a helper, or in the guard of a route', () => {
    const inHelpers = files.filter(file => FUNCTION_FILES.test(basename(file))).flatMap(functionsOf);
    const misplaced = files
      .filter(file => !FUNCTION_FILES.test(basename(file)))
      .flatMap(file => functionsOf(file).map(name => `${file}: ${name}`));

    expect(inHelpers.length, 'The rule must see the functions of the helpers, or it checks nothing').toBeGreaterThan(0);
    expect(misplaced, 'Move these into a file of src/app/helpers, and import them from @helpers').toEqual([]);
  });
});
