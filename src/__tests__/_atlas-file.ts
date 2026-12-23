import type { AtlasFileArtists, AtlasFilePiece, AtlasIndexFile, AtlasMapFile, AtlasPieceFile } from '@models';

/** The index of an atlas of five artists in two pieces; two of them have the same name. */
export const INDEX: AtlasIndexFile = {
  version: 'test',
  built: '2026-12-23',
  credits: 'ListenBrainz, MusicBrainz, ReccoBeats',
  genres: [
    { f: ['pop', 'polka'], s: ['italoDisco'] },
    { f: ['rock'], s: [] },
  ],
  artists: {
    n: ['Queen', '883', 'Max Pezzali', 'Queen', 'Verdena'],
    g: [1, 0, 0, 0, 1],
    p: [1, 0, 0, 0, 1],
  },
  pieces: [
    { n: 3, f: { pop: 3 }, s: { italoDisco: 3 }, d: { 1990: 1, 2010: 1 }, l: { it: 2, none: 1 }, best: true },
    { n: 1, f: { rock: 1 }, s: {}, d: { 1990: 1 }, l: { en: 1 }, best: false },
  ],
};

/** The map of its artists: the first Queen next to Verdena, 883 next to Max Pezzali, the other Queen across from the first. */
export const MAP: AtlasMapFile = { d: 2, v: ['f7', '7f', '9f', '07', 'f9'].join('') };

/** The first piece of that atlas: three songs of two artists, the last one with no words, rated by nobody. */
export const FIRST_PIECE: AtlasPieceFile = {
  artists: { a: [1, 2], id: ['mbid-883', 'mbid-max'], near: [[2, 0], [1]] },
  songs: {
    t: ['Gli anni', 'Due anime', 'Tema'],
    a: [0, 1, 1],
    w: ['', 'Max Pezzali & Nek', ''],
    y: [1995, 2013, 0],
    l: 'iin',
    snd: 'Az_0000aaaaaa1zzzzzz1',
    m: '14921014300000000000----------',
    c: '200',
    h: '960',
    i: ['ITB009500001', '', ''],
  },
};

/** The second piece of that atlas. */
export const SECOND_PIECE: AtlasPieceFile = {
  artists: { a: [0, 4], id: ['mbid-queen', 'mbid-verdena'], near: [[], [0]] },
  songs: {
    t: ['Innuendo'],
    a: [0],
    w: [''],
    y: [1991],
    l: 'e',
    snd: '0000000',
    m: '0000003090',
    c: '1',
    h: '9',
    i: ['GBUM71106237'],
  },
};

/**
 * An index with these pieces.
 *
 * @param pieces What each piece holds; 2,500 songs of pop in English, of no exact genre and no year, not of the best known
 *   artists, unless it says so.
 * @param artists Its artists: none unless the test says so.
 * @returns The index.
 */
export const indexOf = (
  pieces: readonly Partial<AtlasFilePiece>[],
  artists: AtlasFileArtists = { n: [], g: [], p: [] },
): AtlasIndexFile => ({
  ...INDEX,
  artists,
  pieces: pieces.map(piece => ({ n: 2500, f: { pop: 2500 }, s: {}, d: {}, l: { en: 2500 }, best: false, ...piece })),
});
