import { describe, expect, it } from 'vitest';

import { scopesOf } from '@helpers';

describe('Given the permissions in an answer of Spotify', () => {
  it.each([
    ['listed', 'playlist-modify-private user-top-read', ['playlist-modify-private', 'user-top-read']],
    [
      'listed with extra spaces',
      ' user-top-read  playlist-modify-private ',
      ['user-top-read', 'playlist-modify-private'],
    ],
    ['an empty list', '', []],
    ['missing', undefined, ['kept']],
  ])('Then permissions %s give %j', (_, scope, scopes) => {
    expect(scopesOf(scope, ['kept'])).toEqual(scopes);
  });
});
