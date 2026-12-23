import { type Provider, type WritableSignal, signal } from '@angular/core';
import { type Mock, vi } from 'vitest';

import { AROUSAL, HEARD_UNKNOWN, MOODS } from '@constants';
import { comparableName } from '@helpers';
import type { AtlasLoaded, AtlasSong, AtlasWanted, Discovery, DiscoverySeeds, FamilyId } from '@models';
import { AtlasService, DiscoveryService } from '@services';

const FAMILIES: readonly FamilyId[] = ['pop', 'rock', 'songwriters', 'jazz'];

/**
 * A song of the test atlas: sure of its mood, not a sad one, in English, from the 2000s.
 *
 * @param title Its title, which also names its artist.
 * @param moods Its ten levels.
 * @param change What to change.
 * @returns The song.
 */
export const testSong = (title: string, moods: readonly number[], change: Partial<AtlasSong> = {}): AtlasSong => {
  const total = moods.reduce((sum, level) => sum + level, 0);
  const arousal = total === 0 ? 0 : moods.reduce((sum, level, face) => sum + level * (AROUSAL[face] ?? 0), 0) / total;
  return {
    title,
    artist: `Artist of ${title}`,
    artistId: '',
    isrc: '',
    moods,
    energy: 0.5 + 0.5 * arousal,
    confidence: 1,
    heard: HEARD_UNKNOWN,
    read: true,
    sad: false,
    families: ['pop'],
    styles: [],
    decade: 2000,
    lyrics: 'en',
    origin: 'atlas',
    ...change,
  };
};

/** The ten levels with these faces at these levels, by the id of the face. */
export const levels = (faces: Readonly<Partial<Record<string, number>>>): number[] =>
  MOODS.map(mood => faces[mood.id] ?? 0);

/**
 * An atlas for the tests: four songs for each face at each level, and two songs between each two faces, each by its
 * own artist; four families and two languages take turns.
 *
 * @returns 210 songs.
 */
export const testAtlas = (): AtlasSong[] => {
  const songs: AtlasSong[] = [];
  MOODS.forEach(mood => {
    for (let level = 1; level <= 3; level += 1) {
      for (let variant = 0; variant < 4; variant += 1) {
        songs.push(
          testSong(`${mood.id} ${level}.${variant}`, levels({ [mood.id]: level }), {
            families: [FAMILIES[variant] ?? 'pop'],
            lyrics: variant % 2 === 0 ? 'en' : 'it',
          }),
        );
      }
    }
  });
  MOODS.forEach((a, first) =>
    MOODS.slice(first + 1).forEach(b => {
      songs.push(testSong(`${a.id} 2 ${b.id} 1`, levels({ [a.id]: 2, [b.id]: 1 })));
      songs.push(testSong(`${a.id} 1 ${b.id} 2`, levels({ [a.id]: 1, [b.id]: 2 })));
    }),
  );
  return songs;
};

/** The atlas as the screens and services see it: all its songs come at once, unless the test says otherwise. */
export class FakeAtlas {
  /** The songs a download brings. */
  readonly songs: WritableSignal<readonly AtlasSong[]> = signal(testAtlas());
  /** How close the artists are to the person's, by MusicBrainz id. */
  close: ReadonlyMap<string, number> = new Map();
  readonly ready: Mock<() => Promise<void>> = vi.fn(() => Promise.resolve());
  readonly map: Mock<() => Promise<void>> = vi.fn(() => Promise.resolve());
  readonly load: Mock<(wanted: AtlasWanted) => Promise<AtlasLoaded>> = vi.fn(() =>
    Promise.resolve({ songs: this.songs(), came: 'all', close: this.close }),
  );
  readonly artistIdOf: Mock<(name: string) => Promise<string | undefined>> = vi.fn(() => Promise.resolve(undefined));
  readonly familiesOf: Mock<(name: string) => readonly FamilyId[]> = vi.fn(name =>
    this.songs()
      .filter(song => comparableName(song.artist) === comparableName(name))
      .flatMap(song => song.families),
  );
}

/**
 * An atlas whose songs do not download at first, as when the page is offline.
 *
 * @param fails How many downloads fail before one succeeds; all of them unless the test says otherwise.
 * @param songs The songs a download brings.
 * @returns The atlas.
 */
export const offlineAtlas = (
  fails = Number.POSITIVE_INFINITY,
  songs: readonly AtlasSong[] = testAtlas(),
): FakeAtlas => {
  const atlas = new FakeAtlas();
  let left = fails;
  atlas.load.mockImplementation(() => {
    left -= 1;
    return left < 0
      ? Promise.resolve({ songs, came: 'all', close: atlas.close })
      : Promise.reject(new Error('offline'));
  });
  return atlas;
};

/** The open services as the playlist sees them: they find nothing, unless the test says otherwise. */
export class FakeDiscovery {
  readonly discover: Mock<(seeds: DiscoverySeeds) => Promise<Discovery>> = vi.fn(() =>
    Promise.resolve({ songs: [], near: [], failed: [] }),
  );
}

/**
 * Provides the fake atlas and the fake open services.
 *
 * @param atlas The atlas.
 * @param discovery The open services.
 * @returns The providers.
 */
export const provideFakeAtlas = (atlas = new FakeAtlas(), discovery = new FakeDiscovery()): Provider[] => [
  { provide: AtlasService, useValue: atlas },
  { provide: DiscoveryService, useValue: discovery },
];
