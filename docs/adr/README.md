# Architecture decisions (ADR)

An ADR (Architecture Decision Record) is one page per decision: the context, the options, the choice and the
consequences. It avoids reopening, or silently undoing, a choice whose reason has been lost.

- **The number never changes.** A decision that changes is not rewritten: a new one is written, and the old one becomes
  "superseded by NNNN".
- **Statuses:** _proposed_ (waiting for a yes), _accepted_, _superseded by NNNN_, _rejected_.
- **The code cites the decision where it matters,** for example `// ADR 0003: no server of ours`.

| No.                                      | Decision                                                  | Status               |
| ---------------------------------------- | --------------------------------------------------------- | -------------------- |
| [0001](0001-development-method.md)       | The development method: checks from the first commit      | accepted, 2026-12-14 |
| [0002](0002-angular-without-zone.md)     | The interface: Angular 22 without zone.js                 | accepted, 2026-12-14 |
| [0003](0003-static-site-on-pages.md)     | A static site on GitHub Pages, with no server of ours     | accepted, 2026-12-14 |
| [0004](0004-base-versions.md)            | The base versions: Node 26, TypeScript 6.0, Angular 22    | accepted, 2026-12-14 |
| [0005](0005-spotify-from-the-browser.md) | Spotify from the browser, with each person's own key      | accepted, 2026-12-23 |
| [0006](0006-taste-from-listening.md)     | The taste from what a person plays most, in the browser   | accepted, 2026-12-23 |
| [0007](0007-songs-from-open-data.md)     | The songs: an atlas of open data, and new ones found live | accepted, 2026-12-23 |
| [0008](0008-installed-app.md)            | An installed app that opens from a copy on the device     | accepted, 2026-12-28 |
| [0009](0009-page-per-language.md)        | An address of its own, with a page for each language      | accepted, 2026-12-29 |
| [0010](0010-browsers-from-2022.md)       | Every browser from spring 2022 on, tested on the old ones | accepted, 2027-01-01 |
| [0011](0011-faces-of-our-own.md)         | The faces are our own drawings, not emoji                 | accepted, 2027-01-01 |

## Template for a new ADR

Copy it into the file `NNNN-short-title.md`, with the next number, and add a row to the table.

```markdown
# NNNN. Short title, as a sentence

- **Status:** proposed, YYYY-MM-DD
- **Constraints:** the ones the decision touches

## Context

The problem and the constraints that matter, with numbers where there are any.

## Options

1. **The simplest one that meets the constraints.** Pros and cons.
2. **Another one.** Pros and cons.

## Decision

Which option, and why in one line.

## Consequences

- What becomes easier and what becomes harder.
- What is checked, and with which test or rule.
```
