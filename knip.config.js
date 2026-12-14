/**
 * Knip: files, exports and dependencies that nothing uses. It finds the entry points of each tool (Angular, Vitest,
 * Playwright and its web server, ESLint, commitlint, lint-staged, husky) in their configs.
 *
 * @type {import('knip').KnipConfig}
 */
export default {
  // secretlint loads its preset by the name in .secretlintrc.json, a file Knip does not read.
  ignoreDependencies: ['@secretlint/secretlint-rule-preset-recommend'],
};
