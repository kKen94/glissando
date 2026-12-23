import { describe, expect, it } from 'vitest';

import { FELT_LEVELS, MOODS, MOOD_CONFIDENCE, SOUND_SHARE } from '@constants';
import { atlasSongs, comparableName, decadeOf, liveSong, songKey, soundLevels, soundOfRow } from '@helpers';
import type { AtlasFile, AtlasFileSong, OpenRecording, SoundFeatures } from '@models';

const SOUND: readonly number[] = [20, 30, 40, 50, 0, 5, 0];

const row = (change: Partial<AtlasFileSong> = {}): AtlasFileSong => ({
  t: 'Gli anni',
  a: 0,
  y: 1995,
  l: 'it',
  f: ['pop', 'polka'],
  s: ['italoDisco'],
  snd: SOUND,
  m: '1492101430',
  c: 2,
  i: 'ITB009500001',
  ...change,
});

const file = (...songs: AtlasFileSong[]): AtlasFile => ({
  version: 'v',
  built: '2026-12-15',
  credits: 'c',
  artists: [{ n: '883', id: 'mbid-883', near: [] }],
  songs,
});

describe('Given a year', () => {
  it.each([
    [1995, 1990],
    [2026, 2020],
    [1959, null],
    [null, null],
  ])('Then %s falls in the decade %s', (year, decade) => {
    expect(decadeOf(year)).toBe(decade);
  });
});

describe('Given the sound of a song as the atlas keeps it', () => {
  it('Then the hundredths become shares, and a missing number gives no sound', () => {
    expect(soundOfRow(SOUND)).toEqual({
      valence: 0.2,
      energy: 0.3,
      danceability: 0.4,
      acousticness: 0.5,
      instrumentalness: 0,
      speechiness: 0.05,
      mode: 0,
    });
    expect(soundOfRow([20, 30])).toBeNull();
    expect(soundOfRow([])).toBeNull();
  });
});

describe('Given the atlas file', () => {
  it('Then each row becomes a song, as sure of its mood as its reader knew it', () => {
    const [song] = atlasSongs(file(row()));

    expect(song).toMatchObject({
      title: 'Gli anni',
      artist: '883',
      artistId: 'mbid-883',
      isrc: 'ITB009500001',
      energy: 0.3,
      confidence: 1,
      read: true,
      sad: false,
      families: ['pop'],
      styles: ['italoDisco'],
      decade: 1990,
      lyrics: 'it',
      origin: 'atlas',
    });
    expect(song?.moods).toHaveLength(MOODS.length);
    expect(atlasSongs(file(row({ c: 0 })))[0]?.confidence).toBeLessThan(1);
  });

  it('Then what listeners feel is read three digits to a level, and leads its mood', () => {
    const [low, high] = ['0000003000', '0000006000'].map(m => atlasSongs(file(row({ m })))[0]?.moods[6] ?? Number.NaN);

    expect((high ?? 0) - (low ?? 0)).toBeCloseTo((1 - SOUND_SHARE) * (FELT_LEVELS[6]?.[1] ?? 0));
  });

  it('Then a song no reader estimated has the mood of its sound, and is the least sure', () => {
    const [heard] = atlasSongs(file(row({ m: '', c: 0 })));

    expect(heard).toMatchObject({ read: false, sad: false, confidence: MOOD_CONFIDENCE.sound });
    expect(heard?.moods).toEqual(soundLevels(soundOfRow(SOUND) as SoundFeatures));
  });

  it('Then an unknown language is null, and a row with no artist or no sound is left out', () => {
    expect(atlasSongs(file(row({ l: '' })))[0]?.lyrics).toBeNull();
    expect(atlasSongs(file(row({ l: 'none' })))[0]?.lyrics).toBe('none');
    expect(atlasSongs(file(row({ a: 3 }), row({ snd: [1] })))).toEqual([]);
  });

  it('Then a song listeners feel as down or sad is marked', () => {
    const sad = (m: string): boolean | undefined => atlasSongs(file(row({ m })))[0]?.sad;

    expect(['3865111011', '6540000000', '1492101430', '0043040000', '3300000000', ''].map(sad)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });
});

describe('Given a song found while the playlist is made', () => {
  it('Then its mood comes from its sound alone, and its language from its artist country', () => {
    const recording: OpenRecording = {
      mbid: 'r',
      title: 'Albachiara',
      artist: 'Vasco Rossi',
      artistMbid: 'a',
      area: 'Italy',
      year: 1979,
      lengthMs: 200_000,
      isrcs: ['ITB007900001', 'ITB007900002'],
    };
    const sound: SoundFeatures = {
      valence: 0.6,
      energy: 0.7,
      danceability: 0.5,
      acousticness: 0.2,
      instrumentalness: 0,
      speechiness: 0.04,
      mode: 1,
    };

    expect(liveSong(recording, sound, ['rock'], ['classicRock'])).toMatchObject({
      title: 'Albachiara',
      artistId: 'a',
      isrc: 'ITB007900001',
      energy: 0.7,
      confidence: 0.4,
      read: false,
      sad: false,
      families: ['rock'],
      decade: 1970,
      lyrics: 'it',
      origin: 'live',
    });
    expect(liveSong({ ...recording, area: 'Atlantis', isrcs: [] }, sound, [], []).lyrics).toBeNull();
    expect(liveSong({ ...recording, isrcs: [] }, sound, [], []).isrc).toBe('');
  });
});

describe('Given the names of songs and artists', () => {
  it('Then names compare without accents, case or punctuation', () => {
    expect(comparableName('Sigur Rós')).toBe(comparableName('sigur ros'));
    expect(comparableName("Guns N' Roses")).toBe('gunsnroses');
    expect(songKey({ title: 'Respect', artist: 'Aretha Franklin' })).toBe('Respect — Aretha Franklin');
  });
});
