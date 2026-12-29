# 0003. A static site on GitHub Pages, with no server of ours

- **Status:** accepted, 2026-12-14; its address is now the one of ADR 0009
- **Constraints:** free for whoever uses it and for whoever runs it; nothing about a person kept anywhere but their own
  browser and their Spotify

## Context

Glissando reads songs and creates playlists on the Spotify account of whoever uses it. A server of ours would cost
money, would need looking after, and would see data that does not need to pass through it.

## Options

1. **A static site on GitHub Pages.** Free for a public repository, published by the CI, with HTTPS. The page talks to
   Spotify directly, with the sign-in done in the browser.
2. **A static site on another free host**, such as Cloudflare Pages. Equivalent, but one more account and one more place
   to look after.
3. **A server of ours.** It could keep keys and data, but it costs, and it sees what the page does not need to share.

## Decision

Option 1: free, next to the code, published by the same CI that checks it.

## Consequences

- The page is served under `/glissando/`: the production build sets `<base href="/glissando/">`, and files are fetched
  with relative paths (`./i18n/…`).
- No secret can live in the page: what the page needs from Spotify is obtained in the browser of whoever uses it.
- The end-to-end tests serve the build the way Pages does (`scripts/serve-dist.ts`), and the `@smoke` tests run on the
  published page after every deploy.
- Pages answers an unknown address with its own 404 page: a screen reached by address must also be reachable from the
  first screen.
