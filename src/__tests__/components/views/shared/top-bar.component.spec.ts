import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { LANGUAGES, SCREENS, STORAGE_KEYS } from '@constants';
import { JourneyService, LanguageService, PlaylistService } from '@services';

import { TopBarComponent } from '../../../../app/components/views/shared/top-bar/top-bar.component';
import { byAutomation, clearStorage, hasAutomation, provideScreenTesting, tap } from '../../../_dom';
import { CLIENT_ID } from '../../../_spotify';

@Component({ selector: 'gls-empty', template: '' })
class EmptyComponent {}

const ROUTES = [
  ...Object.values(SCREENS).map(path => ({ path, pathMatch: 'full' as const, component: EmptyComponent })),
  { path: 'it', component: EmptyComponent },
  { path: 'elsewhere', component: EmptyComponent },
];

/** The top bar on a screen, with the tastes and the playlist the test prepared. */
const barOn = async (url: string, setUp: () => void = () => undefined): Promise<ComponentFixture<TopBarComponent>> => {
  TestBed.configureTestingModule({ providers: [...provideScreenTesting(), provideRouter(ROUTES)] });
  await TestBed.inject(LanguageService).choose('en');
  setUp();
  const fixture = TestBed.createComponent(TopBarComponent);
  await TestBed.inject(Router).navigateByUrl(url);
  await fixture.whenStable();
  return fixture;
};

const page = (fixture: ComponentFixture<TopBarComponent>): HTMLElement => fixture.nativeElement as HTMLElement;

const backFrom = async (url: string, setUp?: () => void): Promise<string | undefined> => {
  const fixture = await barOn(url, setUp);
  if (!hasAutomation(page(fixture), 'back')) {
    return undefined;
  }
  await tap(fixture, 'back');
  return TestBed.inject(Router).url;
};

const dots = (fixture: ComponentFixture<TopBarComponent>): string[] =>
  [...page(fixture).querySelectorAll('.dots i')].map(dot => dot.className || 'next');

describe('Given the bar above the screens', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    clearStorage();
  });

  describe('When the welcome screen is on', () => {
    it('Then it offers the languages, each in itself, and no way back', async () => {
      expect.assertions(4);

      const fixture = await barOn('/');
      const menu = byAutomation<HTMLSelectElement>(page(fixture), 'language-menu');

      expect([...menu.options].map(option => option.value)).toEqual([...LANGUAGES]);
      expect([...menu.options].map(option => option.lang)).toEqual([...LANGUAGES]);
      expect(menu.value).toBe('en');
      expect(hasAutomation(page(fixture), 'back') || hasAutomation(page(fixture), 'dots')).toBe(false);
    });

    it('Then the page of a language has the same bar', async () => {
      expect.assertions(1);

      const fixture = await barOn('/it');

      expect([hasAutomation(page(fixture), 'language-menu'), hasAutomation(page(fixture), 'back')]).toEqual([
        true,
        false,
      ]);
    });

    it('Then another language picked is spoken and remembered, and a change without one does nothing', async () => {
      expect.assertions(3);

      const fixture = await barOn('/');
      const menu = byAutomation<HTMLSelectElement>(page(fixture), 'language-menu');
      menu.value = 'it';
      menu.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      fixture.componentInstance['onLanguageChange'](new Event('change'));
      menu.value = 'pt';
      menu.dispatchEvent(new Event('change'));
      await fixture.whenStable();

      expect(page(fixture).querySelector('.language-code')?.textContent).toBe('IT');
      expect(localStorage.getItem(STORAGE_KEYS.language)).toBe('"it"');
      expect(TestBed.inject(LanguageService).current()).toBe('it');
    });
  });

  it('Then the dots show the step on screen, and say it to screen readers', async () => {
    expect.assertions(2);

    const fixture = await barOn('/genres');

    expect(dots(fixture)).toEqual(['done', 'done', 'on', 'next', 'next', 'next', 'next']);
    expect(page(fixture).querySelector('.dots .visually-hidden')?.textContent?.trim()).toBe('Step 3 of 7');
  });

  it('Then a screen off the way, or an unknown address, has no dots', async () => {
    expect.assertions(2);

    expect(hasAutomation(page(await barOn('/done')), 'dots')).toBe(false);
    TestBed.resetTestingModule();
    expect(hasAutomation(page(await barOn('/elsewhere')), 'dots')).toBe(false);
  });

  it('Then the settings open from every screen but the welcome', async () => {
    expect.assertions(1);

    const fixture = await barOn('/feel');
    await tap(fixture, 'settings');

    expect(byAutomation(page(fixture), 'settings-sheet').hasAttribute('open')).toBe(true);
  });

  describe('When the person goes back', () => {
    const returning = (): void => localStorage.setItem(STORAGE_KEYS.taste, JSON.stringify({ returning: true }));

    it.each<[string, string, (() => void) | undefined, string | undefined]>([
      ['the start', '/start', undefined, '/'],
      ['the key', '/key', undefined, '/start'],
      ['the key, with a playlist made', '/key', () => TestBed.inject(PlaylistService).build(), '/playlist'],
      ['the genres', '/genres', undefined, '/key'],
      ['the genres, without Spotify', '/genres', () => TestBed.inject(JourneyService).chooseMode('atlas'), '/start'],
      [
        'the genres, from a friend link',
        '/genres',
        () => localStorage.setItem(STORAGE_KEYS.key, JSON.stringify({ clientId: CLIENT_ID, shared: true })),
        '/',
      ],
      ['the genres, on a later visit', '/genres', returning, '/feel'],
      ['the details', '/details', undefined, '/genres'],
      ['the first mood', '/feel', undefined, '/details'],
      ['the first mood, on a later visit', '/feel', returning, undefined],
      ['the second mood', '/goal', undefined, '/feel'],
      ['the playlist', '/playlist', undefined, '/goal'],
      ['the last screen', '/done', undefined, undefined],
      ['the connect screen', '/connect', undefined, undefined],
    ])('Then from %s it goes to %#', async (_, url, setUp, expected) => {
      expect.assertions(1);

      expect(await backFrom(url, setUp)).toBe(expected);
    });

    it('Then a back with nowhere to go does nothing', async () => {
      expect.assertions(1);

      const fixture = await barOn('/done');
      fixture.componentInstance['goBack']();

      expect(TestBed.inject(Router).url).toBe('/done');
    });
  });
});
