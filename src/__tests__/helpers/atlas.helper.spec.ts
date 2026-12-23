import { describe, expect, it } from 'vitest';

import { MOODS, WORDS_FOREIGN, WORDS_LEVELS } from '@constants';
import { atlasSongs, comparableName, decadeOf, liveSong, songKey, soundOfRow } from '@helpers';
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
  m: '0460000000',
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
  it('Then each row becomes a song, its mood joining its sound and its words, as sure as the words are', () => {
    const [song] = atlasSongs(file(row()), 'it');

    expect(song).toMatchObject({
      title: 'Gli anni',
      artist: '883',
      artistId: 'mbid-883',
      isrc: 'ITB009500001',
      energy: 0.3,
      read: true,
      families: ['pop'],
      styles: ['italoDisco'],
      decade: 1990,
      lyrics: 'it',
      origin: 'atlas',
    });
    expect(song?.moods).toHaveLength(MOODS.length);
    expect(song?.confidence).toBe(1);
  });

  it('Then its words are read in halves of a level, and a face gains as much as they give it', () => {
    const wonder = (digits: string): number => atlasSongs(file(row({ m: digits })), 'it')[0]?.moods[6] ?? Number.NaN;

    expect(wonder('0000006000') - wonder('0000003000')).toBeCloseTo(1.5 * (WORDS_LEVELS[6]?.[1] ?? 0));
  });

  it('Then words in a language the reader may not know are trusted less, and unread words not at all', () => {
    const [italian] = atlasSongs(file(row()), 'de');
    const [unread] = atlasSongs(file(row({ m: '', c: 0 })), 'it');

    expect(italian?.confidence).toBeCloseTo(0.4 + 0.6 * WORDS_FOREIGN);
    expect(unread).toMatchObject({ read: false, confidence: 0.4 });
  });

  it('Then an instrumental song is surer than one whose words nobody read, and an unknown language is null', () => {
    const [instrumental] = atlasSongs(file(row({ l: 'none', m: '', c: 0 })), 'en');
    const [other] = atlasSongs(file(row({ l: '' })), 'en');

    expect(instrumental).toMatchObject({ lyrics: 'none', confidence: 0.55 });
    expect(other?.lyrics).toBeNull();
  });

  it('Then a row with no artist or no sound is left out', () => {
    expect(atlasSongs(file(row({ a: 3 }), row({ snd: [1] })), 'en')).toEqual([]);
  });

  it('Then words read as down or sad at 2 or more, with some confidence, mark the song in any page language', () => {
    const sad = (m: string, c: number): boolean | undefined => atlasSongs(file(row({ m, c })), 'de')[0]?.sadWords;

    expect([
      sad('0460000000', 2),
      sad('4000000000', 1),
      sad('0300000000', 2),
      sad('0400000000', 0),
      sad('0060000000', 2),
      sad('', 0),
    ]).toEqual([true, true, false, false, false, false]);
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
      sadWords: false,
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
