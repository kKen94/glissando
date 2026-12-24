# 0007. The songs: an atlas of open data, and new songs found live

- **Status:** accepted, 2026-12-23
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

- **The atlas** (`public/atlas/<hash>/`, built by `scripts/atlas`) has 120,000 songs of 9,600 artists: those of the
  atlas before it, so a build never loses one, and those of the artists people listen to on ListenBrainz. The candidates
  are its most listened artists over eight periods, the artists of Italy that Wikidata links to MusicBrainz, those
  people listen to together with them, and those near every artist so taken: Dalida and Art Garfunkel are near none of
  the most famous. An artist is taken with at least 300,000 listens, an Italian one with 1,000, as few people listen to
  Italian music there. Then each exact genre with fewer than 30 artists gets more, the most listened of those people
  tagged with it on MusicBrainz: by listens alone there were four of salsa, none of bachata, and neither Chopin nor
  Vivaldi.
- **Its songs** are the most listened ones of each artist: up to 25 of an Italian artist, with at least 100 listens
  each, and up to 15 of the others, with at least 5,000. The artists of a genre with few give up to 40, with at least
  30: with 15 there were 177 songs of bachata, too few for its lists. Past those come the hits, up to 60 an artist: the
  eighteenth song of The Beatles has more listens than the first of most artists. The songs with an article on Wikipedia
  come too, up to twelve an artist, as some that everybody in Italy knows have few listens there. Until 23 December 2026
  the artists came from their number of articles, and the songs from the articles and from radios that sample at random:
  of the 1,000 most listened artists, 458 were missing, and the twelfth song of some artists had eight listens.
- **Their details:** the code (ISRC) and the country from ListenBrainz; the year, the earlier of MusicBrainz's first
  release and the release ListenBrainz names; the sound from ReccoBeats, the median of the releases of each code. When
  it does not know the code, as with "Hotel California", the song is looked for in the list of all the tracks of its
  artist, whom the code of another song tells, as by name the first of a dozen "Queen" is somebody else; and then by
  title, with straight apostrophes: with the curly ones of MusicBrainz the search finds 9 titles in 100 instead of 69.
  The language comes from the words, where LRCLIB has them, or else from the reader, who tells it right 96 times in 100.
  An artist named in another script has the name in Latin letters MusicBrainz sorts it by.
- **Its genres** come from the tags people gave the artist on MusicBrainz, or from Wikidata, or else from the artists
  people listen to with it (right for its first family 86 times in 100, on artists with tags). The family most people
  mean comes first: "jazz rap" counts half for jazz, so Kendrick Lamar is hip hop and has jazz only by the way. A genre
  has many names (`STYLE_OTHER_NAMES`): with one for each, a single song counted as by an Italian songwriter, as De
  André is tagged "cantautore" and the radios know "canzone d'autore". Who scores mostly TV series comes from the works
  on Wikidata, as the tags say "soundtrack" for films too.
- **The genres of the Italian artists** come from a reader, who gets the name and three songs of each: few people tag
  them, and more than a quarter had no genre. Of 206 that many people tagged, all share a family with what the reader
  said. Wikidata calls 370 of them singer-songwriters, dance acts included; the reader knows 163 as "cantautori".
- **What stays out:** a song with suicide or self-harm at its centre. The readers flag the ones they know, and the words
  on LRCLIB are searched for it, for a reader to judge the songs found. An artist with a third of its songs like that
  stays out whole, and so does one people tagged with a music about suicide, or made to spread hate
  (`ATLAS_PLAN.leftOut`), or that the reader of the Italian artists knows as of a neo-fascist scene, or as mostly
  speech. A track whose sound is only speech stays out as well, and an artist with a third of its tracks like that: two
  comedians are among the most listened. A title that names suicide (`SUICIDE_TITLE`) leaves its song out too, whatever
  it is about, as people who feel down read the titles of their list. That is the only one of these checks that reaches
  the songs found live, which nobody reads.
- **Christmas songs** come only from 1 December to 6 January, on the person's own calendar (`CHRISTMAS_SEASON`). Their
  title tells them: they are 1 in 400, so in July one list in twenty would have had one.
- **The map of its artists** says which are played by the same people. It comes from what a few thousand public
  listeners of ListenBrainz play (CC0), three for each artist asked, of every kind and one in four Italian; from the
  artists ListenBrainz finds near each one, which weigh little, as they put a singer next to the composer of the same
  film; and from the genres and languages, which place the artists few play. Each artist has 32 numbers, a letter each:
  with 48 the lists are the same, and the map weighs half as much again. No name of a listener is kept, not even in the
  cache, and the map says nothing of any of them.
- **The page downloads only what a playlist needs.** The atlas is cut in 72 pieces, each with artists of one language
  and the same families, and an index says how many of its songs have each genre, decade and language. A playlist takes
  the pieces of the artists typed and one of each family picked, then draws others until they hold 12,000 songs, about
  350 kB: with 25,000 the songs suit the path as well, and the plan takes twice the time. A piece where twice the share
  of the songs has what the person picked has four times the chances. Chosen by family alone, a quarter of a list of
  grunge was grunge, with 280 songs of it in the atlas; now 91% is. Those with the best known artists come by turns with
  the others; another draw gives other pieces. When the person said some artists, the pieces come by how many of the
  artists near theirs they have, in shares by language (ADR 0006), and those with the best-known songs lose their turn.
- **A song many people listen to is cheaper** (`TASTE.heard`), by its tenth among the songs of its language: by mood
  alone, a list of a library this large is mostly of songs few have heard. It counts people and not listens, as a few
  fans can play a song thousands of times; and a song with an article is in the seventh tenth at least, as what people
  of ListenBrainz play of Italy is mostly metal. The songs of a list went from the fifth tenth to the eighth, with the
  same faces.
- **What listeners feel** is an estimate by a language model (an AI), made once when the atlas is built: the page itself
  runs no model. For each song the reader gets the title, the artist, the genres and the numbers of the sound, 800 songs
  at a time. It imagines thirty listeners who understand the language, and says how strongly they feel each of the ten
  faces, from 0, hardly anybody, to 9, almost everybody and very strongly; then how well it knew the recording. The
  atlas keeps these eleven digits. The first 3,500 songs were read with their words, which are worth four points on the
  songs of the study below, at five to nine times the price. Until 23 December 2026 the readers rated what the words say
  instead, and a song about a killer that makes people dance came out dark.
- **Live,** at each playlist: ListenBrainz radios for the artists the person types and the exact genres they pick,
  MusicBrainz to find a typed artist, ReccoBeats for the sound of the songs found. Each service has its time limit; a
  late or failed service means fewer new songs, and the page says which one.
- **A family picked whole starts no radio:** its songs come from the atlas alone, which has 3,800 to 54,000 of each. On
  24 December 2026 the real songs of the 13 radios were put next to the atlas in 260 lists. Less than one song in twenty
  came from them, too few to change how right a list is, and they were no better: read without knowing where each came
  from, 86% of theirs were of the family and 82% of the atlas's, the same within an error of 10 points; and the sound
  alone, which is all a live song has, gave a right face as often as the atlas. But the radios of pop, rock, jazz and
  electronic took 8 to 20 seconds, when the page waits for 6, and each told ListenBrainz what the person picked.
- **What goes to the open services** is only what the person types and picks, and the codes found on those services.
  Nothing read from Spotify (names, IDs, ISRCs) goes there, and the families the listening suggests start no radio.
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
  | What listeners feel, with words     | 320   | 76%   | 5%       |
  | **What listeners feel, no words**   | 513   | 76%   | 4%       |
  | The sound alone, as for a song live | 320   | 71%   | 3%       |

  The second is 785 well-known songs, each given one to four faces from memory before looking at its levels: 86%, where
  the way before had 87% with the words and 59% without. That memory belongs to a model too, and it had praised a method
  that people did not confirm: the listeners count more. The limits: the songs of the study are mostly in English, the
  reader finds joy more often than people do, and peace and wonder less, and an estimate is not a vote.

- **The way through the moods** is planned on the whole playlist at once (a beam search), with a limit on how far a song
  may stray from its stop, no artist too often, no title twice, whoever plays it, and few songs the person knows. A face
  the person did not pick counts a tenth in the distance, as almost every song has a little of many; where several faces
  are picked for an end, each has its share of the songs there; and a little of a face looks for songs where it is
  clear, as looking for a faint one finds songs with no clear mood (`ASKED`). Near the two ends a song is judged by its
  strongest faces, and one that listeners feel as sad never takes a calm or joyful stop (`SAD_SONGS`). On the ways
  between every two faces, in every family of genres, a face of the arrival is felt strongly in more than 99% of the
  last five songs, against 90% with the first 3,500 songs, and 57% in jazz: by the reader's own estimate, so the
  listeners would say less. In the lists of ten trips asked five times each, 97 of the 103 well-known songs suit their
  place by the faces an AI model gave them from memory.
- **What the person picks** is a cost on the same scale as the distance in mood (`TASTE`): a song of another decade or
  genre has to be much nearer to its stop to be taken. The mood still comes first: a song that misses its stop costs
  more too (`PATH.misses`), so where a genre has nothing for a stop, as bachata has nothing tense, a near song of its
  family comes instead of a far one of the genre. With a decade picked, 99% of a list is of it, against 22% when it only
  lowered the cost a little; with an exact genre, 96% on average, against 62% with the first 3,500 songs, and less with
  one of few songs. A song found live is less sure, and is cheaper because it is new: with an exact genre about one song
  in twenty is found live; never more than a fifth, as its face comes from the sound alone.
- **A family picked whole is of the artists it is the main one of:** any other is dearer (`TASTE.sideFamily`), even with
  an exact genre of the family. Until 24 December 2026 an exact genre was enough: as Hans Zimmer has contemporary music
  too, 57% of a classical list was by artists of other families, and more than half of those by composers of films. Now
  99% of a list is by artists the family is the main one of, against 67%. Read without knowing how each was chosen, 92%
  of the songs are of the family, against 74%, a gain of 8 to 30 points; the faces are as right, and the songs almost as
  close to their stops. The price is in the small families: in ten lists of the same trip, 5% of the songs were in one
  before, against 3%, and in soul 11%, against 4%.
- **With few songs that suit, the playlist is shorter than asked,** and the page says why: better than filling it with
  songs of another mood, or with more than two in twenty by an artist. The songs there are go along the whole way, so
  the list still comes to the mood wanted, and a stop left empty takes any song that suits it, however many nearer ones
  cannot come. Of 2,256 lists of twenty songs (every genre or none, each language or instrumental, four trips), 34 are
  short, as with blues in Italian. Until 24 December 2026 they were 72, and most of those ended before the way did: now
  these 72 have 16.7 songs on average, against 14.2, and 92% come to the last stop, against 22%.
- **The same choices give other songs** each time: the browser keeps the titles of the last ten playlists, whose songs
  cost more, the recent ones most, and each playlist gives every song its own luck (`PATH.recent`, `PATH.luck`). Five
  times the same trip give at least 99 different songs of 100; in a browser that keeps nothing, about one song in five
  was in a list before. Changing the size keeps the luck, so more than eight songs in ten stay.
- **Terms and privacy:** the page shows its terms of use and its privacy policy, with the minimum terms Spotify asks
  (Developer Terms V.11 and V.12), next to every sign-in and in the settings. Disconnecting forgets at once what came
  from Spotify: the listening, the genres it suggested, the songs found there and the link of the playlist saved.

## Consequences

- A playlist starts from the atlas alone in a moment, and gets its new songs within the time limits.
- **Licences:** MusicBrainz, ListenBrainz and Wikidata data are CC0, but genre tags are CC BY-NC-SA 3.0, so the atlas is
  published under that licence, with the credit in the page. ReccoBeats asks no credit and says nothing about
  republishing its numbers. The words of the songs are never stored nor shown.
- Growing the atlas means building it again, with `npm run atlas --` and one phase at a time: `artists`, `fetch`,
  `words`, `years`, `batches`, then the reading, and `merge`; then `listeners` and `map`, as the map is of the artists
  of one atlas. How many artists, songs and listeners it takes is in `ATLAS_PLAN`. ListenBrainz tells the most listened
  songs of an artist only to who has a user token: the script reads `LISTENBRAINZ_TOKEN`, or the file
  `~/.config/glissando/listenbrainz-token`, outside the repository, and sends it only in the header of those requests.
- A page left open while a new atlas comes out still asks for the pieces of its own, so the atlas published before stays
  in `public/atlas` until the next one.
- GitHub Pages sees which pieces a page downloads. They depend on the genres, decades and languages picked, the artists
  typed and those the person plays, so they hint at them; the names never leave the browser, and the privacy policy says
  so.
- **Accepted risks:** from 7 January 2027 the Developer Policy forbids an app integrated with content of another
  service; the page uses open services next to Spotify, so Spotify could revoke a key. ReccoBeats' numbers for older
  songs match Spotify's, so republishing them in the atlas could be challenged.
