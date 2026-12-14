# 0004. The base versions: Node 26, TypeScript 6.0, Angular 22

- **Status:** accepted, 2026-12-14
- **Constraints:** versions supported for the life of the project's first years

## Context

The versions of the runtime, the language and the framework decide which features the code may use, and for how long
they get fixes.

## Options

1. **The current versions:** Node 26 (long-term support from October 2026), TypeScript 6.0, Angular 22.
2. **The previous long-term versions:** Node 24, TypeScript 5.x, Angular 21. Older, with a shorter life ahead.

## Decision

Option 1: the newest versions with long-term support, so the first upgrade is as far away as possible.

## Consequences

- `.nvmrc` holds the exact Node version, `engines` and `engine-strict` stop an install on another major version, and the
  CI reads `.nvmrc`.
- Angular 22 accepts only TypeScript 6.0, so `typescript` is pinned to `~6.0`.
- Updates are made by hand, one package at a time, each checked by `npm run verify`; a major version of Angular goes
  through `ng update`. The weekly run of the CI audits the dependencies for new advisories.
