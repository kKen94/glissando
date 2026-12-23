# 0007. The songs: an atlas of open data, and new songs found live

- **Status:** proposed, 2026-12-15
- **Constraints:** no server of ours (ADR 0003); what is read from Spotify stays in the browser (ADR 0006); Spotify's
  Developer Terms and Developer Policy; the licences of the sources

## Context

The first playlists came from about a hundred songs whose moods were set by hand, from memory: a song about time lost
ended up among the calm ones. A song's mood needs its sound and its words, measured, and the playlist should be made
mostly of songs near the person's taste that they do not know yet, not of a fixed list. Spotify closed audio features
and recommendations to new apps on 27 November 2024, and its terms forbid sending what the page reads from Spotify to
other services (Developer Terms IV.2.5, Developer Policy III.9).

## Options

1. **Only songs found live, at each playlist.** Always current, but 40 to 100 requests and 15 to 30 seconds per
   playlist; the words would have to be read live; the taste read from Spotify could not steer anything.
2. **Only an atlas, built once.** Fast and reliable, but a fixed list.
3. **An atlas, and new songs found live near what the person types and picks.** The atlas gives every playlist a base at
   once; the live songs make it new.

## Decision

Option 3.

- **The atlas** (`public/atlas/<hash>.json`, built by `scripts/atlas`): the songs of the atlas before it, so a build
  never loses one; songs from ListenBrainz radios by genre, with an Italian radio for each family; and the best known
  songs of famous artists. Those artists are the singers, rappers and groups that Wikidata links to MusicBrainz with a
  record label or a genre, the most linked first, so many Italian ones first; each takes its families from the tags
  people gave it on MusicBrainz, or from its genres on Wikidata when no tag names a genre. Their songs are those
  Wikidata knows with an article on some Wikipedia, up to twelve an artist: those with the most articles first, then
  those on the most releases, as MusicBrainz counts them; a song of an artist not from Italy needs five articles. A
  radio samples at random, often covers, and the radios of the artists missed Bohemian Rhapsody and Gli anni, which this
  way finds. Their details from MusicBrainz (ISRC, year, language, country), the year being the earliest that Wikidata,
  MusicBrainz's first release and the release ListenBrainz names give; their sound from ReccoBeats, the median of the
  releases of each ISRC; the mood of their words, read once from LRCLIB when the atlas is built, of which only the ten
  levels are kept, never the words. The songs of the first builds were rated by two readers, in different groupings, and
  by a third where they differed by 2 or more on a face. Since the trial of 15 December 2026 a reader that reasons
  little rates each new song once, a second reader one song in ten, and a third the songs where those two differ by 2 or
  more: on 200 songs rated before, such a reader stayed within half a level of the earlier rating on 92% of the faces,
  and wrote a thirtieth of the tokens. The atlas keeps the levels in halves, so two readers one level apart meet
  halfway. A song whose words were not read is marked and counts less. A song whose words a reader finds to be about
  suicide or self-harm stays out of the atlas; the songs found live are not read, so this check does not reach them.
- **Live,** at each playlist: ListenBrainz radios for the artists the person types and the genres they pick, MusicBrainz
  to find a typed artist, ReccoBeats for the sound of the songs found. Each service has its time limit; a late or failed
  service means fewer new songs, and the page says which one.
- **What goes to the open services** is only what the person types and picks, and the codes found on those services.
  Nothing read from Spotify (names, IDs, ISRCs) goes there, and the genres the listening suggests start no radio.
- **The mood of a song** goes from what its sound says alone, `S`, to what the words and the sound say together, `W`, as
  far as the reading of the words is trusted: `F = S + trust · (W − S)`. Both have numbers of their own for each face,
  `WORDS_LEVELS` and `SOUND_LEVELS`. On 23 December 2026 they were learned from 785 well-known songs of the atlas, each
  given one to four faces from memory before looking at its levels, and tried on artists they had not learned from, over
  ten groups of artists. The strongest face was one of the song's 87% of the times where the words were read, 534 songs,
  and 59% from the sound alone, 251 songs. The first weights, from research on sound and lyrics, let the words say
  little about power and peace, and "We Are the Champions" came out joyful and sad: 71%. One weight for every face, the
  version before this one, gave 81% and 42%; its 80%, published on 22 December, left out most songs nobody read. The
  judge is one memory, and the songs are well known: less famous ones may do worse.
- **The way through the moods** is planned on the whole playlist at once (a beam search), with a limit on how far a song
  may stray from its stop, no artist too often, and few songs the person knows. A face the person did not pick counts
  half in the distance; where several faces are picked for an end, each has its share of the songs there; and a little
  of a face looks for songs where it is clear, as looking for a faint one finds songs with no clear mood (`ASKED`).
- **What the person picks** is a cost on the same scale as the distance in mood (`TASTE`): a song of another decade or
  genre has to be much nearer to its stop to be taken. With a decade picked, 88% of a list is of it, against 22% when it
  only lowered the cost a little; with a genre of few songs, 43%, against 9%. A song of the atlas whose words nobody
  read counts as farther. One found live counts so only a little, and is cheaper because it is new, so two to four songs
  in twenty are new; never more than a fifth, as the sound alone gives the right face to six in ten of them.
- **The same choices give other songs** each time: the browser keeps the titles of the last ten playlists, whose songs
  cost more, the recent ones most, and each playlist gives every song its own luck (`PATH.recent`, `PATH.luck`). Six
  times the same trip: less than one song in twenty comes from the list before, against six when the page remembered
  three playlists while open, and seventeen after a reload, which forgot them. Changing the size keeps the luck, so nine
  songs in ten stay.
- **Terms and privacy:** the page shows its terms of use and its privacy policy, with the minimum terms Spotify asks
  (Developer Terms V.11 and V.12), next to every sign-in and in the settings. Disconnecting forgets at once what came
  from Spotify: the listening, the genres it suggested, the songs found there and the link of the playlist saved.

## Consequences

- A playlist starts from the atlas alone in a moment, and gets its new songs within the time limits.
- **Licences:** MusicBrainz, ListenBrainz and Wikidata data are CC0, but genre tags are CC BY-NC-SA 3.0, so the atlas
  file is published under that licence, with the credit in the page. ReccoBeats asks no credit and says nothing about
  republishing its numbers. The words of the songs are never stored nor shown.
- Growing the atlas means building it again: `npm run atlas -- artists` (more famous artists: raise
  `ATLAS_PLAN.artists`), then `fetch`, `years`, `batches`, the reading of the words, and `merge`. Wikidata ranks artists
  by their Wikipedia articles in every language, so artists famous mostly in Italy, such as 883, need a longer list. An
  artist with fewer than seven songs with an article can take more from its most listened recordings on ListenBrainz,
  which asks for a user token: the script reads `LISTENBRAINZ_TOKEN`, or the file
  `~/.config/glissando/listenbrainz-token`, outside the repository, and sends it only in the header of those requests.
  Without a token those artists give the songs with an article alone.
- **Accepted risks:** from 7 January 2027 the Developer Policy forbids an app integrated with content of another
  service; the page uses open services next to Spotify, so Spotify could revoke a key. ReccoBeats' numbers for older
  songs match Spotify's, so republishing them in the atlas could be challenged.
