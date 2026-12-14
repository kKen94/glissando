# 0006. The taste from what a person plays most, read in the browser

- **Status:** proposed, 2026-12-14
- **Constraints:** no server of ours (ADR 0003); each person's own key (ADR 0005); Spotify's Developer Terms and
  Developer Policy

## Context

A person who connects Spotify was still asked which music they like, though Spotify knows. The Web API gives the artists
and the songs a person plays most (`/me/top/artists`, `/me/top/tracks`), over the last weeks, months and year, up to 50
for each, with the permission `user-top-read`. An artist may come with its genres, but the documented artist object no
longer lists them, so the page cannot count on them. The sound of a person's own songs would come from ReccoBeats, and
the Developer Terms forbid transferring Spotify Content to third parties (IV.2.5).

## Options

1. **Read the most played in the browser, and match them to the atlas.** The genres come from the artists' genres and
   from the families of their songs in the atlas; in the playlist, the atlas songs the person plays, or whose artists
   they play, count more. Nothing leaves the browser. A person's own songs join only when the atlas has them.
2. **Also send the person's songs to ReccoBeats, for their sound.** Their songs would join the playlist, but it
   transfers Spotify Content to a third party.
3. **Keep asking.** The simplest, but it asks for what Spotify already knows.

## Decision

Option 1: it uses what Spotify knows without sending it anywhere.

## Consequences

- The page asks for two permissions, `playlist-modify-private` and `user-top-read`. Before connecting, the key screen
  and a friend's welcome say what is read and that it stays in the browser (Developer Terms V.4, consent).
- A session made before this change lacks `user-top-read`: the genres and the playlist ask for it with one button, which
  signs in again. The permissions a token was given are kept from Spotify's `scope`.
- The listening is read once per connection: six calls, three periods for the artists and three for the songs, within 20
  seconds. Past that, or on any failure, the page goes on without it and offers to try again.
- What is read stays in memory, never in storage (Developer Terms IV.3.1): a reload reads it again, and disconnecting
  forgets it at once.
- The families read are applied only while the person has picked nothing; once they pick, the families wait for "Use
  these". No family known means the person picks, as before.
- In the playlist, a known song or artist counts more (`PATH_WEIGHTS.listenedSong`, `listenedArtist`) and is marked.
  Growing the atlas is what brings more of a person's own songs.
- **Accepted risk:** the Developer Policy asks not to analyse Spotify Content to build profiles of users (III.13). The
  page reads the listening only for the person who connected, in their browser and for the time of the tab, and keeps
  nothing. If Spotify reads it otherwise, the reading is switched off with its permission and the page asks again.
- The end-to-end fake Spotify answers the two reads (`e2e/spotify.ts`); the tests check the genres picked, the mark in
  the playlist, and an old session asking for the permission.
