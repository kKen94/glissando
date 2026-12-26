# Contributing to Glissando

Found a song with the wrong face, or something that does not work?
[Open an issue](https://github.com/kKen94/glissando/issues): the title and the artist are enough for a song. Issues are
public, so leave personal data out.

The rest of this page is for those who work on the code.

## Development

Requirements: Node.js 26 (the exact version is in `.nvmrc`) and npm.

```sh
npm ci              # install the exact versions of package-lock.json
npm start           # development server at http://localhost:4200
npm run verify      # every check the CI runs, in the same order
```

| Command                  | What it does                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `npm run typecheck`      | TypeScript on the app (without Node's types) and on every other file                     |
| `npm run lint`           | ESLint (angular-eslint, rxjs-x) and Stylelint; `npm run lint:fix` corrects, then formats |
| `npm run format:check`   | Prettier; `npm run format` rewrites the files and sorts the texts                        |
| `npm run secrets`        | secretlint: no keys or tokens in the files                                               |
| `npm run check:circular` | madge: no circular imports                                                               |
| `npm run knip`           | Knip: no unused files, exports or dependencies                                           |
| `npm run audit:deps`     | npm audit on the packages that ship                                                      |
| `npm test`               | Vitest, with the coverage thresholds; `npm run test:watch` while working                 |
| `npm run build`          | the production build in `dist/glissando/browser`, for `/glissando/`                      |
| `npm run e2e`            | Playwright on the production build, served as GitHub Pages serves it (run `build` first) |
| `npm run smoke`          | only the `@smoke` tests; with `BASE_URL=https://…` they run against that address instead |

The first `npm run e2e` on a machine needs the browsers: `npx playwright install` (about 300 MB).

## How it is built

- **Angular 22**, without zone.js: standalone components with `OnPush`, signals and `inject()`.
- **One folder per role** in `src/app`, each with a barrel and a path alias: `@models` (every type, interface and class
  that is not a component or a service), `@constants` (values only), `@helpers` (every function), `@services`, `@guards`
  (one per route rule), `@views` (`components/views`, one screen each). A component or a service file holds its imports
  and its class, nothing else, and a guard file its imports and its function. A layer imports only the layers before it;
  the architecture specs in `src/__tests__/architecture` check it, with the file names, the declarations and the
  translation keys.
- **Five languages:** `public/i18n/{it,en,de,es,fr}.json`, flat keys such as `welcome.text`. Every file has the same
  keys, in alphabetical order (`npm run format` puts a new one in its place); a new text goes into all five in the same
  change. The page starts in the language picked before, else the browser's, else English.
- **Tests:** unit and architecture tests in `src/__tests__` (Vitest, mirroring `src/app`); end-to-end tests in `e2e`
  (Playwright), which import `test` from `e2e/fixtures.ts`: a request for another site that no fake answers fails the
  test, so no test reaches the internet. Elements are found by their `data-automation` attribute.
- **Each screen has its address,** such as `/glissando/playlist`. GitHub Pages answers an address with no file of its
  own with `404.html`, which the build copies from `index.html`: a reload or a shared address opens the page, with the
  status 404.
- **Spotify** is reached from the browser, with each person's own key: see
  [ADR 0005](docs/adr/0005-spotify-from-the-browser.md). With Spotify connected, the page reads the artists and songs
  the person plays most, in the browser and in memory only, to pick the genres and favour known songs: see
  [ADR 0006](docs/adr/0006-taste-from-listening.md).
- **The songs** come from an atlas of open data, built by `scripts/atlas` into `public/atlas`, and from new songs found
  live near the artists and genres the person picks: see [ADR 0007](docs/adr/0007-songs-from-open-data.md).
- **Decisions** are in [docs/adr](docs/adr/README.md), one page each.

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), such as
`feat(welcome): Add the language picker`. Before each commit the hooks format the staged files with Prettier, then check
them and the message; the CI runs `npm run verify` and the end-to-end tests on every push and pull request.

## Deploy and rollback

Every push to `main` that passes the checks and the end-to-end tests is published to GitHub Pages by the CI, and the
`@smoke` tests then run against the published page. To roll back, revert the commit (`git revert <sha>`) and push: the
CI publishes the previous version.

## The pictures of the README

They are in `docs/images`. The drawings take the shapes and the colours of the welcome screen; the demo is a recording
of the page, with a list made from the atlas alone. When a screen it shows changes, record it again in both themes, with
a still picture for those who prefer less motion.
