import { describe, expect, it } from 'vitest';

import { languagesOfPieces, weightsOfArtists } from '@helpers';

import { INDEX, indexOf } from '../_atlas-file';

describe('Given the pieces of the atlas', () => {
  it('Then the language of each is the one most of its songs are in', () => {
    expect(languagesOfPieces(INDEX)).toEqual(['it', 'en']);
    expect(languagesOfPieces(indexOf([{ l: { none: 900, es: 1600 } }, { l: {} }]))).toEqual(['es', '']);
  });

  it('Then an artist of each weighs as many songs as it has, next to the usual one', () => {
    // Three artists with six songs, and one with two: two songs is the usual artist.
    const index = indexOf([{ n: 6 }, { n: 2 }, { n: 4 }], {
      n: ['A', 'B', 'C', 'D', 'E', 'F'],
      g: [],
      p: [0, 0, 0, 1, 2, 1],
    });

    expect(weightsOfArtists(index)).toEqual([1, 0.5, 2]);
  });
});
