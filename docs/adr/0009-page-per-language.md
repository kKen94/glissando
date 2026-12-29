# 0009. An address of its own, with a page for each language

- **Status:** accepted, 2026-12-29
- **Constraints:** GitHub Pages as it is, and no server of ours (ADR 0003); five languages; the first download stays
  small; the installed app opens from its copy (ADR 0008)

## Context

A search engine had almost nothing to find the page by. What arrived was empty until the app ran: 0 words, and a title
that said only “Glissando”. It had one address for five languages, and showed each person that of their browser: a
search engine asks for none, so it knew the English page alone. And under `kken94.github.io/glissando/` Google shows the
name and the icon of the whole `kken94.github.io`, as it keeps
[one name](https://developers.google.com/search/docs/appearance/site-names) and one icon for each host.

An address changes well only before people use it: the keys they give Spotify name it, and what a browser keeps for one
address does not follow to another.

## Options

1. **The page as it is, with a better title.** Nothing to build, but still one language, no text and no name.
2. **Every screen rendered during the build** by Angular's own tools. The usual way, but only the first screen has
   something to say to who does not run the app, and the page already takes 0.9 seconds to show on a phone, so there is
   no speed to gain. It would add two packages and hydration to look after.
3. **A page for each language, written by a script of ours** from the texts the app already has.

And for the address, `glissando.nicolataddei.dev` or the one it had.

## Decision

Option 3, at `glissando.nicolataddei.dev`.

- **One address for each language:** `/it`, `/de`, `/es` and `/fr` always speak theirs. The root is the English page for
  search engines, and speaks to each person in the language they picked, or that of their browser. Each page names all
  the others. Nobody is sent from one to another by their browser's language, as Google
  [advises](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites).
- **`scripts/pages` writes them** after `ng build`, each with its title, its description, its preview for a chat and the
  words of the first screen, plus `sitemap.xml` and `robots.txt`. The texts are those of `public/i18n`. The build stops
  if a text is missing, or if the built page no longer has the places to fill.
- **The words are the same the app shows,** so the first screen now says how it works and answers what people ask first.
  Who runs the page never sees the written ones: a style hides them, and the app takes their place.
- **The language of the address lasts for the visit,** in the browser's `sessionStorage`: a reload of another screen and
  the way back from Spotify have no language in their address. One picked by hand wins from then on, and the address
  follows it.
- **No stars in the data for search engines.** Google wants real votes to show them, and there are none. Its tools say
  that they are missing: it is expected.

## Consequences

- The part of ADR 0003 about `/glissando/` no longer holds: the page is served at the root of its address. GitHub sends
  the old address to the new one.
- **The return address of a Spotify key is `https://glissando.nicolataddei.dev/`,** with the slash at the end. A key
  made for the old address needs it added on Spotify's dashboard.
- Pages answers `/it` with `it.html`, and `/it/` with the page of unknown addresses: links have no slash at the end.
- **The list of the files of the installed app is made twice,** as the script changes `index.html` after Angular has
  marked it: without the second time, an installed app would refuse the new page. By then Angular's workers are in the
  folder too, and `ngsw-config.json` leaves them out.
- The first download grows by 0.5 kB, for the language of the address: the build warns from 306 kB, not 305.
- **What is checked:** `site-files.spec.ts` reads every page as a search engine does, in each language.
  `e2e/languages.spec.ts` compares the words of each page with those of the app, and after each deploy the address each
  page says with the one it is at.
