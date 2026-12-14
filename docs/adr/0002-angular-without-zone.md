# 0002. The interface: Angular 22 without zone.js

- **Status:** accepted, 2026-12-14
- **Constraints:** a light page that opens fast on a phone; a single maintainer who already works with Angular

## Context

Glissando is a few screens in sequence, with state that moves from one to the next (the moods, the genres, the preview).
The interface must be light and quick on a phone, and easy to maintain for years.

## Options

1. **TypeScript without a framework.** The lightest, but every screen, every state change and every translation is wired
   by hand.
2. **Svelte.** Very light, with animations built in; a stack new to the maintainer, so its rules and checks would start
   from scratch.
3. **Angular 22 without zone.js.** Heavier at the start, but the maintainer's stack, with its rules and checks already
   proven: signals, standalone components, lazy screens.

## Decision

Option 3: what the maintainer knows well, held light by budgets.

## Consequences

- No zone.js: change detection follows signals and events, and every component is `OnPush` (an ESLint rule).
- Each screen is a lazy route, loaded the first time it opens.
- The production budgets stop the build when the first download grows past 400 kB, or a component's styles past 8 kB.
- Translations use ngx-translate, with one JSON file per language loaded over HTTP.
