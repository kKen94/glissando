# 0008. Installed as an app, the page opens from a copy on the device

- **Status:** accepted, 2026-12-28
- **Constraints:** no server of ours, and GitHub Pages as it is (ADR 0003); what is read from Spotify stays in the
  page's memory (ADR 0006); the atlas and its weight (ADR 0007)

## Context

Since iOS 26 an iPhone opens any site added to its Home Screen as an app, full screen and with its own icon. But the
page still came from the network every time: on a train with no signal nothing opened, although a list without Spotify
needs nothing but the atlas. The whole atlas is 3.5 MB, and a playlist takes about 350 kB of it. GitHub Pages asks a
site to stay within 100 GB a month
([its limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)).

## Options

1. **A name and an icon, nothing else.** No code to maintain, but without a network there is no app.
2. **A copy on the device of everyone who opens the page.** It would open without a network for all, but a person who
   comes once would download ten times the songs they use.
3. **A copy only where the page is installed as an app.** Who installs it comes back, and downloads the songs once.

## Decision

Option 3.

- **What makes it an app** is `public/manifest.webmanifest`: its name, its icons and the full screen.
- **What it keeps** is in `ngsw-config.json`: the page, its texts in the five languages and the whole atlas. They are 86
  files, 3.7 MB to download and 10 MB on the device, twice as much while a new release comes down: 100 GB are about
  27,000 installations. Nothing of other sites is kept, Spotify first of all.
- **Who gets it:** `InstalledAppService` starts the service worker where the page runs as an app. An icon added to an
  iPhone before there was a manifest says so only through `navigator.standalone`, and not through `display-mode`
  (measured on iOS 27.3), so both count.
- **It always opens from the copy,** as fast on a weak network as on a good one. Meanwhile it looks for a new release,
  downloads the files that changed, and uses it from the next opening, once it is there whole.
- **Angular's service worker does the work,** as the build already knows the files of each release. Before it starts,
  `public/service-worker.js` corrects two things it takes badly:
  - A 404 in place of the list of the files tells it to remove the app from the device, whoever answers it. Here it
    counts as no answer at all.
  - After a release that came down in part, it leaves to the network all that an app opened since then asks for: a blank
    screen, on the weak line that has just failed. Here it comes from the last release that is whole on the device.

## Consequences

- Without a network the app opens and makes lists from the whole atlas. Spotify needs the network, and so do the new
  songs found live: the page says who did not answer.
- **An installed app shows a release from the opening after the one that downloads it,** so a correction takes two
  openings to be seen.
- **There is a way out.** If a release breaks the installed apps and no other can reach them, one word in
  `public/service-worker.js` takes the copy off every device, and [CONTRIBUTING.md](../../CONTRIBUTING.md) says how. The
  address of that file never changes, as every installed app asks for it.
- **On an iPhone the app and Safari do not share their data,** so a key saved in Safari has to be pasted in the app: the
  field takes the whole link of “Share your key”. Deleting the app deletes its data.
- **A new atlas changes `ngsw-config.json` too.** The script that builds it writes the new name there, and a test checks
  it: with the atlas before still there, an installation would weigh twice as much.
- **What is checked:** `service-worker.spec.ts` runs this worker and Angular's own against networks that are away, never
  answer or answer with something else, and against releases that come down in part. `e2e/installed-app.spec.ts` opens
  the page as an app, takes the network away and makes a playlist, on the build and then on the published page.
- **Accepted risk:** when the very first copy stops halfway, and another release comes out before the next opening, the
  app can open blank until the new one is whole.
