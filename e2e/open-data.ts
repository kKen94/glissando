import type { Page, Route } from '@playwright/test';

import type { OpenDataFake } from './models/open-data-fake.model';

const CORS = { 'access-control-allow-origin': '*' };

const json = async (route: Route, body: unknown): Promise<void> =>
  route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

const LISTENBRAINZ = 'https://api.listenbrainz.org';
const MUSICBRAINZ = 'https://musicbrainz.org';
const RECCOBEATS = 'https://api.reccobeats.com';

/**
 * Three invented recordings, with invented codes: every radio brings them. Of all sounds, theirs are the closest to the
 * start, the middle and the end of a way from sad to calm, so a playlist along that way takes at least one of them over
 * songs nobody read: in 150 playlists of 150, each with another luck.
 */
export const RECORDINGS = [
  {
    mbid: 'e2e-recording-1',
    title: 'Paper Lanterns',
    isrc: 'QZE2E2600001',
    sound: { valence: 0.3, energy: 0.4, danceability: 0.6, acousticness: 0.4, mode: 0 },
  },
  {
    mbid: 'e2e-recording-2',
    title: 'Quiet Harbour',
    isrc: 'QZE2E2600002',
    sound: { valence: 0.55, energy: 0.3, danceability: 0.6, acousticness: 0.4, mode: 0 },
  },
  {
    mbid: 'e2e-recording-3',
    title: 'Slow Tide',
    isrc: 'QZE2E2600003',
    sound: { valence: 0.7, energy: 0.05, danceability: 0.6, acousticness: 0.4, mode: 0 },
  },
];

/**
 * Stands in for ListenBrainz, MusicBrainz and ReccoBeats: every radio brings three invented songs by an invented
 * artist, a typed artist is always found, and every song has its sound. A service set as down answers 503.
 *
 * @param page The page.
 * @returns What it was asked, and the services to take down.
 */
export const fakeOpenData = async (page: Page): Promise<OpenDataFake> => {
  const fake: OpenDataFake = {
    hits: { radios: 0, artists: 0, metadata: 0, sound: 0 },
    down: new Set(),
    unexpected: [],
  };
  const answer = async (
    route: Route,
    service: 'ListenBrainz' | 'MusicBrainz' | 'ReccoBeats',
    body: () => unknown,
  ): Promise<void> => {
    if (fake.down.has(service)) {
      await route.fulfill({ status: 503, headers: CORS, contentType: 'application/json', body: '{}' });
    } else {
      await json(route, body());
    }
  };
  await page.route(
    url => [LISTENBRAINZ, MUSICBRAINZ, RECCOBEATS].includes(url.origin),
    async route => {
      const request = route.request();
      const url = new URL(request.url());
      const call = `${request.method()} ${url.origin}${url.pathname}`;
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': '*' } });
      } else if (call === `GET ${LISTENBRAINZ}/1/lb-radio/tags`) {
        fake.hits.radios += 1;
        await answer(route, 'ListenBrainz', () => RECORDINGS.map(recording => ({ recording_mbid: recording.mbid })));
      } else if (call.startsWith(`GET ${LISTENBRAINZ}/1/lb-radio/artist/`)) {
        fake.hits.radios += 1;
        const artist = url.pathname.split('/').pop() ?? '';
        await answer(route, 'ListenBrainz', () => ({
          [artist]: RECORDINGS.map(recording => ({
            recording_mbid: recording.mbid,
            similar_artist_mbid: 'e2e-artist-near',
            similar_artist_name: 'The Invented Band',
          })),
        }));
      } else if (call === `GET ${LISTENBRAINZ}/1/metadata/recording/`) {
        fake.hits.metadata += 1;
        const asked = new Set((url.searchParams.get('recording_mbids') ?? '').split(','));
        await answer(route, 'ListenBrainz', () =>
          Object.fromEntries(
            RECORDINGS.filter(recording => asked.has(recording.mbid)).map(recording => [
              recording.mbid,
              {
                artist: {
                  name: 'The Invented Band',
                  artists: [{ artist_mbid: 'e2e-artist-near', name: 'The Invented Band', area: 'United Kingdom' }],
                },
                recording: { name: recording.title, length: 210_000, isrcs: [recording.isrc] },
                release: { year: 2019 },
              },
            ]),
          ),
        );
      } else if (call === `GET ${MUSICBRAINZ}/ws/2/artist`) {
        fake.hits.artists += 1;
        const name = /artist:"([^"]*)"/.exec(url.searchParams.get('query') ?? '')?.[1] ?? '';
        await answer(route, 'MusicBrainz', () => ({ artists: [{ id: 'e2e-artist-typed', name, score: 100 }] }));
      } else if (call === `GET ${RECCOBEATS}/v1/audio-features`) {
        fake.hits.sound += 1;
        const asked = new Set((url.searchParams.get('ids') ?? '').split(','));
        await answer(route, 'ReccoBeats', () => ({
          content: RECORDINGS.filter(recording => asked.has(recording.isrc)).map(recording => ({
            isrc: recording.isrc,
            ...recording.sound,
            instrumentalness: 0,
            speechiness: 0.04,
          })),
        }));
      } else {
        fake.unexpected.push(call);
        await route.fulfill({ status: 501, headers: CORS, contentType: 'application/json', body: '{}' });
      }
    },
  );
  return fake;
};
