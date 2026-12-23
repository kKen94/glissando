import { describe, expect, it } from 'vitest';

import { songsToPlan } from '@helpers';

import { levels, testSong } from '../_atlas';

const SAD = levels({ sadness: 3 });
const SUMMER = new Date(2026, 6, 1);

describe('Given the songs to plan a playlist from', () => {
  const found = testSong('Found live', SAD, { origin: 'live' });
  const listed = testSong('In the list', SAD);
  const songs = [testSong('Of the atlas', SAD), testSong('White Christmas', SAD)];
  const titles = (...asked: Parameters<typeof songsToPlan>): string[] => songsToPlan(...asked).map(song => song.title);

  it('Then they are those of the atlas and those found live, and Christmas songs wait for December', () => {
    expect.assertions(2);

    expect(titles({ songs, came: 'some', close: new Map() }, [found, listed], SUMMER)).toEqual([
      'Of the atlas',
      'Found live',
    ]);
    expect(titles({ songs, came: 'all', close: new Map() }, [], new Date(2026, 11, 24))).toEqual([
      'Of the atlas',
      'White Christmas',
    ]);
  });

  it('Then without the atlas they are the songs known, so a list is never planned again from fewer', () => {
    expect.assertions(1);

    expect(titles(undefined, [found, listed], SUMMER)).toEqual(['Found live', 'In the list']);
  });
});
