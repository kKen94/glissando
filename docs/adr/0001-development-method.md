# 0001. The development method: checks from the first commit

- **Status:** accepted, 2026-12-14
- **Constraints:** a single maintainer, an open-source project meant to last, zero cost

## Context

The quality bar must hold for years with one maintainer, and the code is public from the first commit. The question is
when the checks come in: before the features, or after them.

## Options

1. **Framework defaults, checks later.** The fastest start, but the checks would arrive when the code has already grown
   without them, and every rule added late costs a cleanup.
2. **The checks before the features.** The skeleton takes longer, then every feature is checked from its first line.

## Decision

Option 2. The checks, all run by `npm run verify` on a machine and by the CI on every push and pull request:

- TypeScript in strict mode, with Angular's strict templates;
- ESLint with angular-eslint and rxjs-x, Stylelint, Prettier for every file type, Markdown included;
- secretlint, madge for circular imports, Knip for unused files, exports and dependencies, npm audit;
- Vitest with coverage thresholds, and architecture specs for the layers, the file names and the translation keys;
- the Angular build with size budgets;
- Playwright on the production build, then the `@smoke` tests on the published page after every deploy.

Conventional commits, checked by a commit hook with the staged files.

## Consequences

- Every check is seen failing once, by breaking a rule on purpose, before its green is trusted.
- The coverage thresholds are a ratchet: they start at the measure of the first commit and only go up.
- A size limit holds for every file and function: 400 and 75 lines, without blanks and comments.
