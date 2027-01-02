import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import eslint from '@eslint/js';
import vitest from '@vitest/eslint-plugin';
import angular from 'angular-eslint';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { importX } from 'eslint-plugin-import-x';
import rxjsX from 'eslint-plugin-rxjs-x';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** A double cast through `unknown` silences the type checker instead of fixing the type. */
const NO_DOUBLE_CAST = {
  selector: "TSAsExpression[expression.type='TSAsExpression'][expression.typeAnnotation.type='TSUnknownKeyword']",
  message: 'No `as unknown as`: fix the type, or narrow it with a check.',
};

/** The app reaches the network only through Angular's HttpClient: its testing backend sees every request. */
const NO_RAW_NETWORK = [
  { selector: "CallExpression[callee.name='fetch']", message: 'Use HttpClient, not fetch().' },
  { selector: "NewExpression[callee.name='XMLHttpRequest']", message: 'Use HttpClient, not XMLHttpRequest.' },
];

export default defineConfig(
  { ignores: ['dist/', 'coverage/', '.angular/', 'out-tsc/', 'playwright-report/', 'test-results/'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  {
    files: ['**/*.{js,mjs,ts,mts}'],
    extends: [eslint.configs.recommended, comments.recommended],
    rules: {
      // Every eslint-disable comment says why, after `--`.
      '@eslint-community/eslint-comments/require-description': 'error',
      'no-console': 'error',
    },
  },
  {
    // The browser runs it as it is, outside the page: a plain script, with what a service worker has.
    files: ['public/service-worker.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { caches: 'readonly', importScripts: 'readonly', self: 'readonly', URL: 'readonly' },
    },
  },
  {
    // Plain JavaScript for an old Node. Some of its functions run inside the page, with what a page has.
    files: ['e2e/old-browsers/*.mjs'],
    languageOptions: {
      globals: {
        CSS: 'readonly',
        document: 'readonly',
        fetch: 'readonly',
        getComputedStyle: 'readonly',
        matchMedia: 'readonly',
        window: 'readonly',
      },
    },
  },
  {
    files: ['**/*.{ts,mts}'],
    extends: [tseslint.configs.recommendedTypeChecked, tseslint.configs.stylistic],
    plugins: { 'import-x': importX },
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    settings: {
      // The resolver reads the path aliases from tsconfig.json, like every other tool.
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: `${import.meta.dirname}/tsconfig.json` })],
    },
    rules: {
      '@typescript-eslint/array-type': ['error', { default: 'array' }],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
      '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: true }],
      '@typescript-eslint/explicit-member-accessibility': ['error', { accessibility: 'no-public' }],
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'import-x/no-extraneous-dependencies': 'error',
      // Node, then packages, then path aliases, then relative paths.
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      'sort-imports': [
        'error',
        {
          ignoreCase: false,
          ignoreDeclarationSort: true,
          ignoreMemberSort: false,
          memberSyntaxSortOrder: ['none', 'all', 'multiple', 'single'],
          allowSeparatedGroups: false,
        },
      ],
      'no-restricted-syntax': ['error', NO_DOUBLE_CAST],
      // Size limits: at most 400 lines per file and 75 per function.
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 75, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['src/app/**/*.ts'],
    extends: [angular.configs.tsRecommended, rxjsX.configs.recommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        [
          { type: 'element', prefix: 'gls', style: 'kebab-case' },
          // On an SVG element the page already has: inside a drawing a browser shows no element of another kind.
          { type: 'attribute', prefix: 'gls', style: 'kebab-case' },
        ],
      ],
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'gls', style: 'camelCase' }],
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      'no-restricted-syntax': ['error', NO_DOUBLE_CAST, ...NO_RAW_NETWORK],
    },
  },
  {
    files: ['src/app/**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'error',
      '@angular-eslint/template/prefer-self-closing-tags': 'error',
    },
  },
  {
    files: ['src/__tests__/**/*.ts', 'src/test-setup.ts'],
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      // A committed `.only` runs one test and passes; a skipped test hides what it checked.
      'vitest/no-focused-tests': 'error',
      'vitest/no-disabled-tests': 'error',
      // An async test says how many assertions it makes, so an assertion that never runs fails the test.
      'vitest/prefer-expect-assertions': ['error', { onlyFunctionsWithAsyncKeyword: true }],
      // `expect(value, message)` is Vitest's: the message says which case failed.
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
      // A spec is a long list of cases: the size limits are for the code under test.
      'max-lines': 'off',
      'max-lines-per-function': 'off',
    },
  },
  {
    files: ['e2e/**/*.ts'],
    rules: {
      // Playwright's fixtures are destructured from an object the runner builds.
      'no-empty-pattern': 'off',
      'max-lines-per-function': 'off',
    },
  },
  {
    files: ['e2e/**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              importNames: ['test', 'expect'],
              message: "Import test and expect from './fixtures': its test keeps every test off the internet.",
            },
          ],
        },
      ],
    },
  },
  prettier,
);
