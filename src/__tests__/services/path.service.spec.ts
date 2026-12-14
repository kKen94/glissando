import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { MOODS, NO_MOODS } from '@constants';
import { songKey } from '@helpers';
import type { AtlasSong, PathPreferences, PathRequest } from '@models';
import { PathService } from '@services';

const NONE: PathPreferences = {
  families: new Set(),
  decades: new Set(),
  lyrics: new Set(),
  artists: [],
  liked: new Set(),
  avoided: new Set(),
  listenedSongs: new Set(),
  listenedArtists: new Set(),
};

const levels = (picked: Readonly<Record<string, number>>): number[] => MOODS.map(mood => picked[mood.id] ?? 0);

const song = (
  title: string,
  artist: string,
  picked: Readonly<Record<string, number>>,
  more: Partial<AtlasSong> = {},
): AtlasSong => ({
  title,
  artist,
  moods: levels(picked),
  families: ['pop'],
  decade: null,
  lyrics: null,
  ...more,
});

const request = (more: Partial<PathRequest> = {}): PathRequest => ({
  feel: levels({ sadness: 2 }),
  goal: levels({ sadness: 2 }),
  size: 1,
  preferences: NONE,
  ...more,
});

const path = (): PathService => TestBed.inject(PathService);

describe('Given the path from one mood to the other', () => {
  it('Then the stops go in a straight line from the start to the arrival', () => {
    const way = { feel: levels({ sadness: 3 }), goal: levels({ peace: 3 }), size: 4 };

    expect(path().stop(way, 0)).toEqual(levels({ sadness: 3 }));
    expect(path().stop(way, 1)).toEqual(levels({ sadness: 2, peace: 1 }));
    expect(path().stop(way, 3)).toEqual(levels({ peace: 3 }));
    expect(path().stop({ ...way, size: 1 }, 0)).toEqual(levels({ peace: 3 }));
    expect(path().stop({ feel: [], goal: [], size: 2 }, 1)).toEqual(NO_MOODS);
  });

  it('Then each stop shows its strongest face, the earlier one on a tie', () => {
    const way = { feel: levels({ sadness: 3 }), goal: levels({ peace: 3 }), size: 3 };

    expect(path().face(way, 0)).toBe('😢');
    expect(path().face(way, 1)).toBe('😢');
    expect(path().face(way, 2)).toBe('😌');
    expect(path().face({ feel: NO_MOODS, goal: NO_MOODS, size: 1 }, 0)).toBe('😞');
  });

  describe('When a playlist is planned', () => {
    it('Then each stop takes the nearest song not used yet', () => {
      const sad = song('Sad', 'A', { sadness: 3 });
      const between = song('Between', 'B', { sadness: 1, peace: 1 });
      const calm = song('Calm', 'C', { peace: 3 });
      const way = request({ feel: levels({ sadness: 3 }), goal: levels({ peace: 3 }), size: 3 });

      expect(path().plan(way, [calm, between, sad])).toEqual([sad, between, calm]);
    });

    it('Then a song with fewer levels than faces counts the missing ones as none', () => {
      const short = { ...song('Short', 'A', {}), moods: [0, 2] };

      expect(path().plan(request(), [song('Far', 'B', { joy: 3 }), short])).toEqual([short]);
    });

    it('Then a playlist longer than the songs stops when they run out', () => {
      expect(path().plan(request({ size: 5 }), [song('Only', 'A', {})])).toHaveLength(1);
    });

    it('Then the default songs are the atlas, none of them twice', () => {
      const planned = path().plan(request({ size: 20 }));

      expect(new Set(planned.map(songKey)).size).toBe(20);
    });

    it.each<[string, Partial<AtlasSong>, Partial<PathPreferences>]>([
      ['a preferred family', { families: ['rock'] }, { families: new Set(['rock']) }],
      ['a preferred decade', { decade: 1990 }, { decades: new Set([1990]) }],
      ['a preferred language', { lyrics: 'it' }, { lyrics: new Set(['it']) }],
      ['a favorite artist, typed in part', { artist: 'The Beatles' }, { artists: ['beatl'] }],
      ['a song liked before', {}, { liked: new Set(['Second — B']) }],
      ['a song the person plays most on Spotify', {}, { listenedSongs: new Set(['Second — B']) }],
      ['an artist the person plays on Spotify', {}, { listenedArtists: new Set(['b']) }],
    ])('Then %s wins between two songs as near', (_, second, preferences) => {
      const first = song('First', 'A', { sadness: 2 });
      const other = song('Second', 'B', { sadness: 2 }, second);

      expect(path().plan(request({ preferences: { ...NONE, ...preferences } }), [first, other])).toEqual([other]);
      expect(path().plan(request(), [first, other])).toEqual([first]);
    });

    it('Then an artist typed in one or two letters matches no one, and a song changed before stays out', () => {
      const first = song('First', 'A', { sadness: 2 });
      const other = song('Second', 'Be', { sadness: 2 });

      expect(path().plan(request({ preferences: { ...NONE, artists: ['be'] } }), [first, other])).toEqual([first]);
      expect(
        path().plan(request({ preferences: { ...NONE, avoided: new Set(['First — A']) } }), [first, other]),
      ).toEqual([other]);
    });

    it('Then a song by the artist of the song before moves away, so one artist does not fill the list', () => {
      const one = song('One', 'Same', { sadness: 2 });
      const two = song('Two', 'Same', { sadness: 2 });
      const three = song('Three', 'Other', { sadness: 2 });

      expect(path().plan(request({ size: 2 }), [one, two, three])).toEqual([one, three]);
    });
  });

  describe('When a song is changed', () => {
    it('Then its stop takes the nearest song not in the playlist, away from the artist before it', () => {
      const one = song('One', 'A', { sadness: 2 });
      const two = song('Two', 'B', { sadness: 2 });
      const byA = song('Three', 'A', { sadness: 2 });
      const four = song('Four', 'C', { sadness: 2 });

      expect(path().replacement(request({ size: 2 }), [one, two], 1, [one, two, byA, four])).toBe(four);
      expect(path().replacement(request({ size: 2 }), [one, two], 0, [one, two])).toBeUndefined();
      expect(path().replacement(request({ size: 2 }), [one, two], 0)).toBeDefined();
    });
  });
});
