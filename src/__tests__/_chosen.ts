import type { SoundFeatures } from '@models';

import type { Chosen } from '../../scripts/atlas/atlas-build.model';

/** The sound of a sad song. */
export const SOUND: SoundFeatures = {
  valence: 0.2,
  energy: 0.3,
  danceability: 0.4,
  acousticness: 0.5,
  instrumentalness: 0,
  speechiness: 0.05,
  mode: 1,
};

/** A chosen song: by Lucio Dalla, Italian, with a code; what changes says otherwise. */
export const chosen = (mbid: string, change: Partial<Chosen> = {}): Chosen => ({
  mbid,
  title: `Song ${mbid}`,
  artist: 'Lucio Dalla',
  artistMbid: 'a-dalla',
  area: 'Italy',
  year: 1986,
  lengthMs: 240_000,
  isrcs: [`ITB00${mbid}`],
  listens: 50,
  listeners: 5,
  famous: false,
  families: ['songwriters'],
  styles: [],
  italian: true,
  ...change,
});
