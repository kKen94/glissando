import { describe, expect, it } from 'vitest';

import { LIKED_WEIGHT } from '@constants';
import { comparableTitle, familiarityOf, familiesOfGenre, listeningOf, rankWeight, trackPair } from '@helpers';
import type { FamilyId, ListenedTrack, ListeningTaste, TopArtist } from '@models';

/** The families the atlas gives its artists. */
const ATLAS: Readonly<Record<string, FamilyId[]>> = {
  'Lucio Dalla': ['songwriters'],
  Radiohead: ['rock'],
  'Daft Punk': ['electronic'],
};

/** Artists known only by the genres Spotify gives them. */
const artists = (...genres: string[][]): TopArtist[] =>
  genres.map((list, index) => ({ name: `A${index}`, genres: list }));

/** The taste of a listening, from the most played of each period and the liked songs. */
const tasteOf = (
  artists: readonly (readonly TopArtist[])[],
  tracks: readonly (readonly ListenedTrack[])[],
  atlas: Readonly<Record<string, FamilyId[]>>,
  liked: readonly ListenedTrack[] = [],
): ListeningTaste => listeningOf({ artists, tracks, liked }, artist => atlas[artist] ?? []);

describe('Given the genres Spotify gives an artist', () => {
  it.each([
    ['classic rock', ['rock']],
    ['Hip-Hop', ['hiphop']],
    ['rap italiano', ['hiphop']],
    ['R&B', ['soul']],
    ['contemporary r&b', ['soul']],
    ['cantautori', ['songwriters']],
    ['chanson française', ['songwriters']],
    ['électro', ['electronic']],
    ['trip hop', ['electronic']],
    ['dubstep', ['electronic']],
    ['k-pop', ['pop']],
    ['pop rock', ['pop', 'rock']],
    ['southern rock', ['rock', 'blues']],
    ['emo rap', ['rock', 'hiphop']],
    ['video game music', ['soundtracks']],
    ['popular', []],
    ['indie italiano', []],
    ['', []],
  ])('Then "%s" names %j', (genre, families) => {
    expect(familiesOfGenre(genre)).toEqual(families);
  });
});

describe('Given the place of an artist or a song among the most played', () => {
  it.each([
    [0, 1],
    [1, 0.98],
    [49, 0.02],
    [120, 0.02],
    [-3, 1],
  ])('Then place %i counts %d', (rank, weight) => {
    expect(rankWeight(rank)).toBeCloseTo(weight);
  });
});

describe('Given the title of a song', () => {
  it.each([
    ['Creep - Remastered 2009', 'creep'],
    ['Caruso – Live', 'caruso'],
    ['Exit Music (For a Film)', 'exitmusic'],
    ['Exit Music (For A Film) - Remastered', 'exitmusic'],
    ['One More Time [Radio Edit]', 'onemoretime'],
    ['Anti-Hero', 'antihero'],
    ['Song 2', 'song2'],
    ['(Untitled)', 'untitled'],
  ])('Then "%s" compares as "%s"', (title, comparable) => {
    expect(comparableTitle(title)).toBe(comparable);
  });
});

describe('Given the artists and songs a person plays most', () => {
  it('Then the families come from the genres of each artist and from the atlas, counted by place over the periods', () => {
    const taste = tasteOf(
      [[{ name: 'Radiohead', genres: ['alternative rock', 'art rock'] }], [{ name: 'Daft Punk', genres: ['electro'] }]],
      [],
      ATLAS,
    );

    expect(taste.families).toEqual(['rock', 'electronic']);
    expect(taste.artists).toEqual(
      new Map([
        ['radiohead', 1],
        ['daftpunk', 1],
      ]),
    );
    expect(taste.songs).toEqual(new Set());
  });

  it('Then an artist without genres gets the families the atlas gives them', () => {
    expect(tasteOf([[{ name: 'Lucio Dalla', genres: [] }]], [], ATLAS).families).toEqual(['songwriters']);
  });

  it('Then a song played is kept by title and artist, and its families come from the atlas by its own artist', () => {
    const taste = tasteOf(
      [],
      [
        [
          { title: 'Creep - Remastered 2009', artists: ['Radiohead'] },
          { title: 'Caruso', artists: ['Andrea Bocelli'] },
          { title: 'One More Time', artists: ['Romanthony', 'Daft Punk'] },
        ],
      ],
      ATLAS,
    );

    expect(taste.songs).toEqual(
      new Set(['creep|radiohead', 'caruso|andreabocelli', 'onemoretime|romanthony', 'onemoretime|daftpunk']),
    );
    expect(taste.artists).toEqual(
      new Map([
        ['radiohead', 1],
        ['andreabocelli', rankWeight(1)],
        ['romanthony', rankWeight(2)],
        ['daftpunk', rankWeight(2)],
      ]),
    );
    expect(taste.families).toEqual(['rock', 'electronic']);
  });

  it('Then an artist counts more the higher they are and the more periods and songs have them', () => {
    const dalla: TopArtist = { name: 'Lucio Dalla', genres: [] };
    const mina: TopArtist = { name: 'Mina', genres: [] };
    const taste = tasteOf([[dalla, mina], [mina]], [[{ title: 'Caruso', artists: ['Lucio Dalla', 'Mina'] }]], ATLAS, [
      { title: 'Futura', artists: ['LUCIO DALLA'] },
    ]);

    expect(taste.artists.get('luciodalla')).toBeCloseTo(2 + LIKED_WEIGHT);
    expect(taste.artists.get('mina')).toBeCloseTo(2 + rankWeight(1));
  });

  it('Then at most three families are kept, the strongest, with ties in the order of the families', () => {
    expect(tasteOf([artists(['jazz'], ['metal'], ['rock'], ['pop'], ['blues'])], [], {}).families).toEqual([
      'jazz',
      'metal',
      'rock',
    ]);
    expect(tasteOf([artists(['jazz']), artists(['rock'])], [], {}).families).toEqual(['rock', 'jazz']);
  });

  it('Then a family with too small a share of the listening is left out', () => {
    const many = artists(...Array.from({ length: 9 }, () => ['rock']), ['jazz']);

    expect(tasteOf([many], [], {}).families).toEqual(['rock']);
  });

  it('Then a liked song counts too: its artists, and the families the atlas gives them', () => {
    const taste = tasteOf([], [], ATLAS, [
      { title: 'Caruso', artists: ['Lucio Dalla'] },
      { title: 'Grande grande grande', artists: ['Mina'] },
    ]);

    expect(taste.songs).toEqual(new Set(['caruso|luciodalla', 'grandegrandegrande|mina']));
    expect(taste.artists).toEqual(
      new Map([
        ['luciodalla', LIKED_WEIGHT],
        ['mina', LIKED_WEIGHT],
      ]),
    );
    expect(taste.families).toEqual(['songwriters']);
  });

  it('Then a liked song weighs as little as the last of the most played', () => {
    const taste = tasteOf([[{ name: 'Radiohead', genres: ['art rock'] }]], [], ATLAS, [
      { title: 'One More Time', artists: ['Daft Punk'] },
    ]);

    expect(taste.songs).toEqual(new Set(['onemoretime|daftpunk']));
    expect(taste.families).toEqual(['rock']);
    const nine = Array.from({ length: 9 }, () => ({ title: 'One More Time', artists: ['Daft Punk'] }));
    expect(tasteOf([[{ name: 'Radiohead', genres: ['art rock'] }]], [], ATLAS, nine).families).toEqual([
      'rock',
      'electronic',
    ]);
  });

  it('Then listening the page knows nothing of gives no families, and a name of no letters is no artist', () => {
    const taste = tasteOf(
      [[{ name: '!!!', genres: ['indie italiano'] }]],
      [[{ title: 'X', artists: ['', 'Mina'] }]],
      ATLAS,
    );

    expect(taste).toEqual({ artists: new Map([['mina', 1]]), songs: new Set(['x|mina']), families: [] });
  });
});

describe('Given a song and what a person listens to', () => {
  it('Then they know the song itself, or only its artist, or neither, and nothing is said before it is read', () => {
    const taste = tasteOf([], [[{ title: 'Creep', artists: ['Radiohead'] }]], ATLAS);

    expect(familiarityOf({ title: 'Creep - Remastered', artist: 'Radiohead' }, taste)).toBe('song');
    expect(familiarityOf({ title: 'Exit Music', artist: 'Radiohead' }, taste)).toBe('artist');
    expect(familiarityOf({ title: 'Caruso', artist: 'Lucio Dalla' }, taste)).toBeUndefined();
    expect(familiarityOf({ title: 'Creep', artist: 'Radiohead' }, undefined)).toBeUndefined();
  });
});

describe('Given a song as two sources write it', () => {
  it('Then its title without the words of its version and one artist make the pair that compares them', () => {
    expect(trackPair('Creep - Remastered 2009', 'Radiohead')).toBe(trackPair('Creep', 'radiohead'));
    expect(trackPair('Creep', 'Radiohead')).toBe('creep|radiohead');
  });
});
