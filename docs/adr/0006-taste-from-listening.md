# 0006. The taste from what a person plays most, read in the browser

- **Status:** accepted, 2026-12-23
- **Constraints:** no server of ours (ADR 0003); each person's own key (ADR 0005); Spotify's Developer Terms and
  Developer Policy

## Context

A person who connects Spotify was still asked which music they like, though Spotify knows. The Web API gives the artists
and the songs a person plays most (`/me/top/artists`, `/me/top/tracks`), over the last weeks, months and year, up to 50
for each, with the permission `user-top-read`; and the songs a person saved with the heart, their Liked Songs
(`/me/tracks`, 50 to a request, with the permission `user-library-read`; still available after Spotify's February 2026
changes, checked on 2026-12-15). An artist may come with its genres, but the documented artist object no longer lists
them, so the page cannot count on them. The sound of a person's own songs would come from ReccoBeats, and the Developer
Terms forbid transferring Spotify Content to third parties (IV.2.5).

## Options

1. **Read the most played in the browser, and match them to the atlas.** The genres come from the artists' genres and
   from the families of their songs in the atlas; in the playlist, the atlas songs the person plays, and those by
   artists they play or near these, count more. Nothing leaves the browser: only which pieces of the atlas the page
   downloads depends on it (ADR 0007). A person's own songs join only when the atlas has them.
2. **Also send the person's songs to ReccoBeats, for their sound.** Their songs would join the playlist, but it
   transfers Spotify Content to a third party.
3. **Keep asking.** The simplest, but it asks for what Spotify already knows.

## Decision

Option 1: it uses what Spotify knows without sending it anywhere.

## Consequences

- The page asks for three permissions, `playlist-modify-private`, `user-top-read` and `user-library-read` (the last one
  added on 2026-12-15). Before connecting, the key screen and a friend's welcome say what is read and that it stays in
  the browser (Developer Terms V.4, consent).
- A session made before this change lacks `user-top-read` or `user-library-read`: the genres and the playlist ask for
  them with one button, which signs in again. The permissions a token was given are kept from Spotify's `scope`.
- The listening is read once per connection, within 20 seconds: six calls, three periods for the artists and three for
  the songs, and the Liked Songs, four requests at a time, at most the first 2,000 Spotify lists (40 calls). Each liked
  song counts toward the families as much as the last of the most played (`LIKED_WEIGHT`): a person likes many songs,
  and together they must not drown what the person plays most. Past that, or on any failure, the page goes on without it
  and offers to try again.
- What is read stays in memory, never in storage (Developer Terms IV.3.1): a reload reads it again, and disconnecting
  forgets it at once. The browser keeps the titles of the last playlists, so the next ones have other songs (ADR 0007):
  disconnecting also forgets those chosen knowing the listening.
- The families read are applied only while the person has picked nothing; once they pick, the families wait for "Use
  these". No family known means the person picks, as before.
- In the playlist, a song or an artist the person knows counts more (`PATH.known`, `TASTE.close`) and is marked. At most
  one song in five is one they know, and a third are by artists they play (`PATH.playedShare`).
- **The artists near a person's.** Until 23 December 2026 the page took little more than whole families from the
  listening: for who plays Italian rock, any rock. Now the atlas has a map of its artists (`map.json`, 160 kB), where
  those played by the same people are near. The browser finds on it how close each artist is to the hundred a person
  plays most (`CLOSENESS`), takes more of the pieces of the atlas with the close ones, and makes their songs cheaper.
- **Each language gets its share** of the close artists, as much as the person plays it, and of the pieces downloaded.
  The Italian artists are near each other on the map, as the same people play them, and in a few pieces: for 38 people
  who play 42% of Italian music on average, the lists had 76% of it without this, and have 41% with it.
- It was measured on public listeners of ListenBrainz, with a map learned without them: 420 lists for 140 of them, each
  telling the page half of the hundred artists they play most. By other artists they play, which the page did not know,
  were 22% of the songs before and are 48% now; with the artists told, 47% before and 75% now. The moods are as near to
  the trip as before, and five times the same trip bring back one song in a hundred. One artist typed, without Spotify,
  works the same way: 39% instead of 16%. These listeners play a lot and keep count of it, so for other people it may be
  less.
- **Accepted risk:** the Developer Policy asks not to analyse Spotify Content to build profiles of users (III.13). The
  page reads the listening only for the person who connected, in their browser and for the time of the tab, and keeps
  nothing. If Spotify reads it otherwise, the reading is switched off with its permission and the page asks again.
- The end-to-end fake Spotify answers the two reads (`e2e/spotify.ts`); the tests check the genres picked, the mark in
  the playlist, and an old session asking for the permission.
