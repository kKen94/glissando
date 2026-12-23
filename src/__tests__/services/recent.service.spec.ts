import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { PATH, STORAGE_KEYS } from '@constants';
import { RecentService } from '@services';

import { clearStorage } from '../_dom';

const kept = (): unknown => JSON.parse(localStorage.getItem(STORAGE_KEYS.recent) ?? 'null');

describe('Given the songs of the last playlists', () => {
  afterEach(() => {
    clearStorage();
  });

  it('Then they come back once the page is opened again, the most recent list first', () => {
    const recent = TestBed.inject(RecentService);
    recent.keep({ made: 1, songs: ['A', 'B'], listening: false });
    recent.keep({ made: 2, songs: ['C'], listening: false });
    TestBed.resetTestingModule();

    expect(TestBed.inject(RecentService).besides(3)).toEqual([['C'], ['A', 'B']]);
  });

  it('Then a playlist does not count against itself, and its new songs take the place of the old ones', () => {
    const recent = TestBed.inject(RecentService);
    recent.keep({ made: 1, songs: ['A'], listening: false });
    recent.keep({ made: 2, songs: ['B'], listening: false });
    recent.keep({ made: 2, songs: ['B', 'C'], listening: false });

    expect(recent.besides(2)).toEqual([['A']]);
    expect(recent.besides(1)).toEqual([['B', 'C']]);
  });

  it('Then only as many as count are kept, besides the last one', () => {
    const recent = TestBed.inject(RecentService);
    const last = PATH.recent.length + 5;
    for (let made = 1; made <= last; made += 1) {
      recent.keep({ made, songs: [`Song ${made}`], listening: false });
    }

    expect(recent.besides(last)).toHaveLength(PATH.recent.length);
    expect(recent.besides(last)[0]).toEqual([`Song ${last - 1}`]);
  });

  it('Then the ones chosen knowing the listening are forgotten, here and in the browser, and the others stay', () => {
    const recent = TestBed.inject(RecentService);
    recent.keep({ made: 1, songs: ['A'], listening: false });
    recent.keep({ made: 2, songs: ['B'], listening: true });

    recent.forgetListening();

    expect(recent.besides(3)).toEqual([['A']]);
    expect(kept()).toEqual([{ made: 1, songs: ['A'], listening: false }]);
    localStorage.clear();
    recent.forgetListening();
    expect(kept()).toBeNull();
  });
});
