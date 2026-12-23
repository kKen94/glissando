import { describe, expect, it } from 'vitest';

import { isAlternate, isSongLength, isSpecialTitle, median, namesSuicide, recordingOf, soundOf } from '@helpers';
import type { FeaturesRow, RecordingMetadata } from '@models';

describe('Given the title of a recording', () => {
  it.each([
    ['Albachiara (Live)', true],
    ['Gli anni - Karaoke Version', true],
    ['Caruso [Remix]', true],
    ['Vita spericolata – dal vivo', true],
    ['Live and Let Die', false],
    ['Albachiara - 2011 Remaster', false],
    ['Exit Music (For a Film)', false],
    ['Song 2', false],
  ])('Then "%s" is another version: %s', (title, alternate) => {
    expect(isAlternate(title)).toBe(alternate);
  });
});

describe('Given a title in square brackets', () => {
  it.each([
    ['[silence]', true],
    ['[encore break 1]', true],
    [' [untitled] ', true],
    ['Caruso [Remix]', false],
    ['[Intro] Song', false],
    ['[a] [b]', false],
    ['Song', false],
  ])('Then "%s" is a special title of MusicBrainz: %s', (title, special) => {
    expect(isSpecialTitle(title)).toBe(special);
  });

  it.each([
    ['Il suicidio del samurai', true],
    ['Suicide Blonde', true],
    ['Harakiri', true],
    ['Killing Yourself to Live', true],
    ['Make Me Wanna Die', true],
    ['Vorrei morire adesso', true],
    ['I Don’t Wanna Die', false],
    ['Non vorrei morire', false],
    ['Kill Bill', false],
    ['Live and Let Die', false],
  ])('Then "%s" names suicide: %s', (title, names) => {
    expect(namesSuicide(title)).toBe(names);
  });
});

describe('Given the length of a recording', () => {
  it.each([
    [200_000, true],
    [89_000, false],
    [90_000, true],
    [720_000, true],
    [721_000, false],
    [null, true],
  ])('Then %s milliseconds is as long as a song: %s', (length, song) => {
    expect(isSongLength(length)).toBe(song);
  });
});

describe('Given the details ListenBrainz gives of a recording', () => {
  const details: RecordingMetadata = {
    artist: {
      name: 'Lucio Dalla & Gianni Morandi',
      artists: [{ artist_mbid: 'a1', name: 'Lucio Dalla', area: 'Italy' }],
    },
    recording: { name: 'Vita', length: 250_000, isrcs: ['ITB008800001'] },
    release: { year: 1988 },
  };

  it('Then it becomes a recording by its credited artist, with the first artist for the place and the id', () => {
    expect(recordingOf('r1', details)).toEqual({
      mbid: 'r1',
      title: 'Vita',
      artist: 'Lucio Dalla & Gianni Morandi',
      artistMbid: 'a1',
      area: 'Italy',
      year: null,
      lengthMs: 250_000,
      isrcs: ['ITB008800001'],
    });
  });

  it('Then its year stays unknown: the release ListenBrainz names is often a reissue, decades after the song', () => {
    // A song of 1988 named with a collection of 2009 would count for the 2000s.
    expect(recordingOf('r1', { ...details, release: { year: 2009 } })?.year).toBeNull();
  });

  it('Then what is not known is empty, and the first artist names it when no credit does', () => {
    expect(
      recordingOf('r2', {
        artist: { artists: [{ artist_mbid: 'a2', name: 'Mina', area: null }] },
        recording: { name: 'Se telefonando', isrcs: null },
      }),
    ).toEqual({
      mbid: 'r2',
      title: 'Se telefonando',
      artist: 'Mina',
      artistMbid: 'a2',
      area: '',
      year: null,
      lengthMs: null,
      isrcs: [],
    });
  });

  it.each([
    ['no title', { ...details, recording: {} }],
    ['no artist', { recording: { name: 'Vita' } }],
    ['no artist id', { ...details, artist: { name: 'Lucio Dalla', artists: [{ name: 'Lucio Dalla' }] } }],
  ])('Then details with %s are no recording', (_, metadata) => {
    expect(recordingOf('r', metadata as RecordingMetadata)).toBeNull();
  });
});

describe('Given the sound of one recording in many rows', () => {
  const row = (valence: number, mode: number): FeaturesRow => ({
    valence,
    energy: 0.5,
    danceability: 0.4,
    acousticness: 0.3,
    instrumentalness: 0,
    speechiness: 0.05,
    mode,
  });

  it('Then each feature is the middle value of the whole rows, and the key is the one most rows have', () => {
    expect(soundOf([row(0.2, 1), row(0.4, 0), row(0.9, 1), { valence: 0.1 }])).toEqual({
      valence: 0.4,
      energy: 0.5,
      danceability: 0.4,
      acousticness: 0.3,
      instrumentalness: 0,
      speechiness: 0.05,
      mode: 1,
    });
    expect(soundOf([row(0.2, 0), row(0.4, 0)])?.valence).toBeCloseTo(0.3);
  });

  it('Then rows that all miss a feature give no sound', () => {
    expect(soundOf([{ valence: 0.5 }])).toBeNull();
    expect(soundOf([])).toBeNull();
  });

  it('Then the middle of an odd list is its middle value, of an even list the mean of the two middle ones', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
