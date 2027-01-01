<p align="center">
  <a href="https://glissando.nicolataddei.dev/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.svg" />
      <img src="docs/images/hero-light.svg" alt="Glissando: a line that rises on a music staff, from a face that feels down to a happy one" width="100%" />
    </picture>
  </a>
</p>

<h3 align="center">A playlist that glides from how you feel to how you want to feel, one song at a time.</h3>

<p align="center">
  <a href="https://glissando.nicolataddei.dev/"><img src="docs/images/try-it.svg" alt="Try it in your browser" width="250" /></a>
</p>

<p align="center">Free and open source · no account needed · English, Italian, German, Spanish and French</p>

<p align="center">
  <a href="https://glissando.nicolataddei.dev/">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/demo-still-dark.png" />
      <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/demo-still-light.png" />
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/demo-dark.gif" />
      <img src="docs/images/demo-light.gif" alt="The page at work: a sad face, then a calm and a happy one, become a playlist of seven songs that starts sad and ends joyful" width="100%" />
    </picture>
  </a>
</p>

## How it works

1. **Say how you feel.** There are ten faces, each from a little to very much, and you can mix them: 🌧️ down, 💧
   sadness, 🌅 nostalgia, 💗 tenderness, 🪷 peace, 🪐 elsewhere, ⭐ wonder, ☀️ joy, 🔥 power, 💥 tension.
2. **Say how you want to feel** when the playlist ends.
3. **Get the playlist:** from 6 to 50 songs that start where you are and take you where you want to be.

## What makes it different

- **A path, not a pile.** Every song has its place: the first ones match how you feel, the last ones how you want to
  feel, and those in between change the mood a little at a time.
- **What people feel, not only the sound.** A cheerful tune can be a sad song, and a song about a killer can make you
  dance. An AI model has estimated how strongly listeners feel each of the ten moods with every song of its list, and
  one most people find sad never lands where you asked for calm or joy.
- **Your music, not the usual songs.** You pick the genres, the decades and up to three artists you love, and it looks
  for those the same people play. With Spotify connected, it starts from what you listen to, and at most one song in
  five is among those you play most or saved.
- **New every time.** It picks from 120,000 songs of 9,600 artists, famous and less so. Ask for the same trip again and
  you get other songs: it remembers the last ten playlists.
- **It learns.** 👎 swaps a song at once and keeps it out of the next playlists; 👍 makes a song more likely to come
  back. A face looks wrong to you? Tap it and pick yours: from then on, that song goes where you feel it belongs.

## With or without Spotify

|                         | Without Spotify                                    | With Spotify                                                       |
| ----------------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| **What you need**       | Nothing, not even an account                       | A free key of your own: two minutes, once, and the page guides you |
| **What you get**        | The list, with a link to find each song on Spotify | A private playlist in your Spotify, ready to play                  |
| **What it starts from** | The genres and the artists you pick                | Also the artists and songs you play most, and your Liked Songs     |

Spotify gives a key only to Premium accounts. If yours is not, someone who has Premium can add you to the five users of
their key and send you their Glissando link.

## On your phone, as an app

Add the page to your Home Screen: on an iPhone with Safari's Share button, on Android from Chrome's menu, under “Install
and create shortcut”. It opens full screen and at once, and makes its lists even without a network: only Spotify and the
newest songs need one. It takes about 10 MB.

On an iPhone, the app does not see what you did in Safari. To bring your key along, copy your link in the settings,
under “Share your key”, and paste it in the app.

## Your data stays with you

Glissando has no server, no cookies and no analytics. Your choices and the songs of your last playlists are kept only in
your browser. What it reads from Spotify stays in the browser's memory while the page is open, and goes nowhere else.
The page downloads only the parts of its list of songs that suit you: GitHub, which hosts it, sees which parts, never
what you listen to. The installed app downloads the whole list. To find new songs, the page asks open music services
(ListenBrainz, MusicBrainz and ReccoBeats) with only the artists you type, the exact genres you pick and the codes of
the songs found there.

## What it does not do well yet

- **Some faces are wrong.** The moods are an AI model's estimate, not a vote, and it went by the artist and the style
  for the songs it did not know well: more than half of its list, but about one in five of those a playlist takes.
  Checked against the votes of 867 listeners on 513 songs, from a
  [study of the University of Innsbruck](https://link.springer.com/article/10.3758/s13428-024-02336-0), the first face
  is one they felt strongly 76 times in 100, and the opposite of what they felt 4 times:
  [how it is measured](docs/adr/0007-songs-from-open-data.md). If you find a wrong one,
  [open an issue](https://github.com/kKen94/glissando/issues): it helps.
- **Some music is still thin:** most of the songs are in English or Italian, and Latin, reggae and soundtracks have the
  fewest, so some moods have little choice there.
- **New songs depend on free services** that are slow at times: the page then says so, and uses more of its own list.

## For developers

A static Angular app: no server to run and no key needed to start, only Node.js 26 (the exact version is in `.nvmrc`).

```sh
npm ci
npm start  # http://localhost:4200
```

[CONTRIBUTING.md](CONTRIBUTING.md) says how it is built, checked and published; [docs/adr](docs/adr/README.md) has the
reasons behind each decision, such as [how a song gets its mood](docs/adr/0007-songs-from-open-data.md).

## Credits and licence

Songs and artists come from [MusicBrainz](https://musicbrainz.org), [ListenBrainz](https://listenbrainz.org) and
[Wikidata](https://www.wikidata.org), the sound from [ReccoBeats](https://reccobeats.com). An AI model estimated the
moods; the lyrics on [LRCLIB](https://lrclib.net) helped it with part of the songs, and tell their language. Only
numbers are kept, never the text.

The code is under the [MIT](LICENSE) licence. The atlas (`public/atlas/`) uses MusicBrainz and ListenBrainz data: CC0,
except the genre tags, which are [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/); so the atlas is
published under CC BY-NC-SA 3.0, with credit to MusicBrainz and ListenBrainz.

Glissando is an independent project: Spotify neither makes nor endorses it.
