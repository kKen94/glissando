import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@constants';
import { JourneyService, PlaylistService } from '@services';
import { SCREEN_ROUTES } from '@views';

import { clearStorage, provideScreenTesting } from '../../helpers/dom';

/** Where the router lands when it is asked for an address, after the guards. */
const landing = async (url: string, setUp: () => void = () => undefined): Promise<string> => {
  TestBed.configureTestingModule({ providers: [...provideScreenTesting(), provideRouter(SCREEN_ROUTES)] });
  setUp();
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  return router.url;
};

describe('Given what each screen needs', () => {
  afterEach(() => {
    clearStorage();
  });

  it.each<[string, string, (() => void) | undefined, string]>([
    ['the welcome screen', '/', undefined, '/'],
    [
      'the welcome screen, on a later visit',
      '/',
      () => localStorage.setItem(STORAGE_KEYS.taste, JSON.stringify({ returning: true })),
      '/feel',
    ],
    ['the second mood without the first', '/goal', undefined, '/feel'],
    ['the second mood after the first', '/goal', () => TestBed.inject(JourneyService).stepFace('feel', 0), '/goal'],
    ['the playlist before it is made', '/playlist', undefined, '/feel'],
    ['the playlist once made', '/playlist', () => TestBed.inject(PlaylistService).build(), '/playlist'],
    ['the last screen before saving', '/done', () => TestBed.inject(PlaylistService).build(), '/playlist'],
    [
      'the last screen once saved',
      '/done',
      () => vi.spyOn(TestBed.inject(PlaylistService), 'saved').mockReturnValue({ name: 'n', url: 'u', count: 1 }),
      '/done',
    ],
    ['an unknown address', '/nowhere', undefined, '/'],
  ])('Then %s lands on %#', async (_, url, setUp, expected) => {
    expect.assertions(1);

    expect(await landing(url, setUp)).toBe(expected);
  });
});
