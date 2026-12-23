import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { songKey } from '@helpers';
import { SpotifyTracksService } from '@services';

import { levels, testSong } from '../_atlas';
import { clearStorage } from '../_dom';

describe('Given what Spotify has of the songs', () => {
  afterEach(clearStorage);

  it('Then without an account nothing is known, and no other song is asked for', async () => {
    expect.assertions(4);

    const service = TestBed.inject(SpotifyTracksService);
    const asked: string[] = [];
    const failure = await service.lookUp(
      () => [testSong('Song', levels({ joy: 2 }))],
      key => {
        asked.push(key);
        return Promise.resolve([]);
      },
    );

    expect(failure).toMatchObject({ reason: 'notConnected' });
    expect(service.tracks().has(songKey(testSong('Song', levels({ joy: 2 }))))).toBe(false);
    expect(service.missing()).toStrictEqual([]);
    expect(asked).toStrictEqual([]);
  });
});
