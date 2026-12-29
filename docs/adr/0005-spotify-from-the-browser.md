# 0005. Spotify from the browser, with each person's own key

- **Status:** accepted, 2026-12-23
- **Constraints:** no server of ours and no secret in the page (ADR 0003); free for whoever uses it; Spotify's Developer
  Terms

## Context

Saving a playlist to someone's Spotify needs an app registered on Spotify's developer dashboard, which gives a Client
ID, and the person's consent through Spotify's sign-in. An app in development mode serves its owner and up to five
people the owner adds by hand, and its owner needs Premium; wider access is granted only to organizations with a large
audience. The Developer Terms also say not to transfer Spotify Content to third parties, other than processors, such as
server providers, that the app needs.

## Options

1. **Each person's own key.** Whoever has Premium creates a key on the dashboard, guided by the page, and pastes its
   Client ID; a link carries it to the five people they add. The sign-in is the Authorization Code flow with PKCE, made
   for pages that cannot keep a secret.
2. **One key of ours for everyone.** The simplest for people, but it serves six people until Spotify grants wider
   access, which it does not grant to a project like this one.
3. **A server of ours holding a secret.** Ruled out by ADR 0003.

## Decision

Option 1: the only one that works for everyone today without a server.

## Consequences

- The page asks for one permission, `playlist-modify-private`: creating a private playlist and adding its songs.
  **Changed by ADR 0006:** two more, `user-top-read` and `user-library-read`, for what the person plays most and the
  songs they like.
- The key and the session stay in the browser's local storage, the sign-in in progress in its session storage. A session
  belongs to the key it was made with: with another key, the person signs in again.
- A key that arrives in a link (`#key=…`) is taken, and removed from the address at once, even when the link is opened
  where the page already is.
- The songs come from the atlas, with or without Spotify: with Spotify, the page looks each one up and saves the
  playlist. A song Spotify did not answer for stops the save, with a message, rather than being left out. A person's own
  songs are not read: their sound would come from ReccoBeats, and sending Spotify data there waits for a decision on the
  Developer Terms. **Changed by ADR 0006:** what the person plays most is read in the browser and matched to the atlas;
  nothing goes to ReccoBeats.
- The end-to-end tests stand in for Spotify (`e2e/spotify.ts`), and fail on any other request for another site
  (`e2e/fixtures.ts`): nothing in the CI reaches Spotify.
