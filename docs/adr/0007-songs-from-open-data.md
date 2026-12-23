# 0007. The songs: an atlas of open data, and new songs found live

- **Status:** proposed, 2026-12-15
- **Constraints:** no server of ours (ADR 0003); what is read from Spotify stays in the browser (ADR 0006); Spotify's
  Developer Terms and Developer Policy; the licences of the sources

## Context

The first playlists came from about a hundred songs whose moods were set by hand, from memory: a song about time lost
ended up among the calm ones. The mood of a song should come from its sound, measured, and from what people feel with
it, not from one memory, and the playlist should be made mostly of songs near the person's taste that they do not know
yet, not of a fixed list. Spotify closed audio features and recommendations to new apps on 27 November 2024, and its
terms forbid sending what the page reads from Spotify to other services (Developer Terms IV.2.5, Developer Policy
III.9).

## Options

1. **Only songs found live, at each playlist.** Always current, but 40 to 100 requests and 15 to 30 seconds per
   playlist; what listeners feel would have to be estimated live; the taste read from Spotify could not steer anything.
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
  releases of each ISRC; and what listeners feel with each, as the next point says. A song with suicide or self-harm at
  its centre stays out of the atlas; the songs found live are not read, so this check does not reach them.
- **What listeners feel** is an estimate by a language model (an AI), made once when the atlas is built: the page itself
  runs no model. For each song the reader gets the title, the artist, the year, the genres, the numbers of the sound
  and, where LRCLIB has them, the words. It imagines thirty listeners who understand the language, and says how strongly
  they feel each of the ten faces, from 0, hardly anybody, to 9, almost everybody and very strongly; then how well it
  knew the recording. The atlas keeps these eleven digits, never the words. Until 23 December 2026 the readers rated
  what the words say instead, and a song about a killer that makes people dance came out dark.
- **Live,** at each playlist: ListenBrainz radios for the artists the person types and the genres they pick, MusicBrainz
  to find a typed artist, ReccoBeats for the sound of the songs found. Each service has its time limit; a late or failed
  service means fewer new songs, and the page says which one.
- **What goes to the open services** is only what the person types and picks, and the codes found on those services.
  Nothing read from Spotify (names, IDs, ISRCs) goes there, and the genres the listening suggests start no radio.
- **The mood of a song** of the atlas is four fifths what listeners feel and one fifth what its sound says; a song found
  live has the sound alone. The digits go on a scale that is a quarter of the way to each face's own (`FELT_LEVELS`), as
  a song gives joy more easily than wonder; the numbers of the sound (`SOUND_LEVELS`) were learned from the digits of
  the 3,519 songs.
- **How right it is,** by two judges. The first is people: the votes of 867 listeners in the
  [EMMA study](https://link.springer.com/article/10.3758/s13428-024-02336-0) of the University of Innsbruck, used as an
  exam. It decided which question to put to the reader, and that a fifth of the sound helps; no other number was learned
  from it. A first face is right when they felt it at least 70% as strongly as the one they felt most, and opposite when
  it is peace or joy where they felt mostly sadness or tension, or the reverse.

  | Way                                 | Songs | Right | Opposite |
  | ----------------------------------- | ----- | ----- | -------- |
  | What the words say, and the sound   | 320   | 53%   | 13%      |
  | **What listeners feel, with words** | 320   | 76%   | 5%       |
  | What listeners feel, without words  | 194   | 72%   | 9%       |
  | The sound alone, as for a song live | 320   | 71%   | 3%       |

  The second is 785 well-known songs, each given one to four faces from memory before looking at its levels: 86%, where
  the way before had 87% with the words and 59% without. That memory belongs to a model too, and it had praised a method
  that people did not confirm: the listeners count more. The limits: the songs of the study are mostly in English, the
  reader finds joy more often than people do, and peace and wonder less, and an estimate is not a vote.

- **The way through the moods** is planned on the whole playlist at once (a beam search), with a limit on how far a song
  may stray from its stop, no artist too often, and few songs the person knows. A face the person did not pick counts a
  tenth in the distance, as almost every song has a little of many; where several faces are picked for an end, each has
  its share of the songs there; and a little of a face looks for songs where it is clear, as looking for a faint one
  finds songs with no clear mood (`ASKED`). Near the two ends a song is judged by its strongest faces, and one that
  listeners feel as sad never takes a calm or joyful stop (`SAD_SONGS`). On the ways between every two faces, in twelve
  genres, a face of the arrival is felt strongly in 87% of the last five songs, against 63% before 23 December: by the
  reader's own estimate, so the listeners would say less. Of the well-known songs in those lists, 81% suit their place
  by their faces given from memory, against 75%. Down, with 54%, and wonder, with 72%, still have too few songs.
- **What the person picks** is a cost on the same scale as the distance in mood (`TASTE`): a song of another decade or
  genre has to be much nearer to its stop to be taken. With a decade picked, 92% of a list is of it, against 22% when it
  only lowered the cost a little; with a genre of few songs, 51%, against 9%. A song found live is less sure, and is
  cheaper because it is new, so two or three songs in twenty are new; never more than a fifth, as its face comes from
  the sound alone.
- **The same choices give other songs** each time: the browser keeps the titles of the last ten playlists, whose songs
  cost more, the recent ones most, and each playlist gives every song its own luck (`PATH.recent`, `PATH.luck`). Six
  times the same trip: no song comes from the list before, and less than one in twenty from any of those before it; six
  in twenty in a browser that keeps nothing. Changing the size keeps the luck, so more than eight songs in ten stay.
- **Terms and privacy:** the page shows its terms of use and its privacy policy, with the minimum terms Spotify asks
  (Developer Terms V.11 and V.12), next to every sign-in and in the settings. Disconnecting forgets at once what came
  from Spotify: the listening, the genres it suggested, the songs found there and the link of the playlist saved.

## Consequences

- A playlist starts from the atlas alone in a moment, and gets its new songs within the time limits.
- **Licences:** MusicBrainz, ListenBrainz and Wikidata data are CC0, but genre tags are CC BY-NC-SA 3.0, so the atlas
  file is published under that licence, with the credit in the page. ReccoBeats asks no credit and says nothing about
  republishing its numbers. The words of the songs are never stored nor shown.
- Growing the atlas means building it again: `npm run atlas -- artists` (more famous artists: raise
  `ATLAS_PLAN.artists`), then `fetch`, `years`, `batches`, the reading, and `merge`. Wikidata ranks artists by their
  Wikipedia articles in every language, so artists famous mostly in Italy, such as 883, need a longer list. An artist
  with fewer than seven songs with an article can take more from its most listened recordings on ListenBrainz, which
  asks for a user token: the script reads `LISTENBRAINZ_TOKEN`, or the file `~/.config/glissando/listenbrainz-token`,
  outside the repository, and sends it only in the header of those requests. Without a token those artists give the
  songs with an article alone.
- **Accepted risks:** from 7 January 2027 the Developer Policy forbids an app integrated with content of another
  service; the page uses open services next to Spotify, so Spotify could revoke a key. ReccoBeats' numbers for older
  songs match Spotify's, so republishing them in the atlas could be challenged.
