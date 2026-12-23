import { describe, expect, it } from 'vitest';

import { comparableName, decadeOf, liveSong, plainText, songKey } from '@helpers';
import type { OpenRecording, SoundFeatures } from '@models';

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
      heard: 0.5,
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

describe('Given a title written with the characters of a book', () => {
  it.each([
    ['L’anno che verrà', "L'anno che verrà"],
    ['“Heroes”', '"Heroes"'],
    ['a‐ha', 'a-ha'],
    ['…Baby One\u00a0More Time', '...Baby One More Time'],
    ['Albachiara', 'Albachiara'],
  ])('Then a search asks for %s as people type it', (title, typed) => {
    expect(plainText(title)).toBe(typed);
  });
});
