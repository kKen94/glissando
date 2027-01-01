import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import type { EnvironmentProviders, Provider, Type } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { type Mock, vi } from 'vitest';

import { LanguageService } from '@services';

import { provideFakeAtlas } from './_atlas';
import { provideTestTranslations } from './_translations';

/**
 * The element a test reads or taps, by its `data-automation` name.
 *
 * @param root Where to look.
 * @param id The name.
 * @returns The element; the test fails when it is missing.
 */
export const byAutomation = <T extends Element = HTMLElement>(root: ParentNode, id: string): T => {
  const element = root.querySelector<T>(`[data-automation="${id}"]`);
  if (!element) {
    throw new Error(`No element with data-automation="${id}"`);
  }
  return element;
};

/**
 * Whether an element is on screen, by its `data-automation` name.
 *
 * @param root Where to look.
 * @param id The name.
 * @returns Whether it is there.
 */
export const hasAutomation = (root: ParentNode, id: string): boolean =>
  root.querySelector(`[data-automation="${id}"]`) !== null;

/**
 * The text of an element, without the spaces around it.
 *
 * @param root Where to look.
 * @param id The element's `data-automation` name.
 * @returns Its text.
 */
export const textOf = (root: ParentNode, id: string): string => byAutomation(root, id).textContent?.trim() ?? '';

/**
 * The faces drawn in a part of the page, by their mood.
 *
 * @param root Where to look.
 * @returns The moods, in the order of the page.
 */
export const facesIn = (root: ParentNode): string[] =>
  [...root.querySelectorAll('[gls-face]')].map(face => face.getAttribute('data-mood') ?? '');

/**
 * Makes the screen wide or narrow, the pointer a mouse or a finger, and the page an app or not, as `matchMedia` tells
 * the page.
 *
 * @param media What the screen is.
 * @param media.wide At least 960 px wide.
 * @param media.fine A mouse rather than a finger.
 * @param media.standalone A window of its own, as an installed app has, rather than a browser's tab.
 * @returns A way to change the width later, as resizing the window does.
 */
export const useMedia = ({ wide = false, fine = false, standalone = false } = {}): {
  resize: (wide: boolean) => void;
} => {
  const listeners: ((event: { matches: boolean }) => void)[] = [];
  const answers: Readonly<Record<string, boolean>> = {
    '(min-width: 960px)': wide,
    '(pointer: fine)': fine,
    '(display-mode: standalone)': standalone,
  };
  const matchMedia = vi.fn((query: string) => ({
    matches: answers[query] ?? false,
    addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => {
      if (query.includes('min-width')) {
        listeners.push(listener);
      }
    },
  }));
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
  return { resize: matches => listeners.forEach(listener => listener({ matches })) };
};

/** Removes the `matchMedia` of {@link useMedia}: jsdom has none. */
export const forgetMedia = (): void => {
  Reflect.deleteProperty(window, 'matchMedia');
};

/** Clears what the page keeps in the browser between tests. */
export const clearStorage = (): void => {
  localStorage.clear();
  sessionStorage.clear();
};

/** A screen on a test bed: its fixture, its element, and the router's `navigate`, which goes nowhere. */
export interface Screen<T> {
  readonly fixture: ComponentFixture<T>;
  readonly page: HTMLElement;
  readonly navigate: Mock<Router['navigate']>;
}

/**
 * The providers a screen needs: a router with no routes, a fake HTTP backend and the real translations.
 *
 * @returns The providers.
 */
export const provideScreenTesting = (): (Provider | EnvironmentProviders)[] => [
  provideRouter([]),
  provideHttpClient(),
  provideHttpClientTesting(),
  provideTestTranslations(),
  // The atlas and the open services answer at once and from memory, unless a test provides its own.
  ...provideFakeAtlas(),
];

/** What a screen needs besides the usual providers. */
export interface ScreenOptions {
  /** Providers that replace or add to {@link provideScreenTesting}. */
  readonly providers?: (Provider | EnvironmentProviders)[];
  /** What to prepare once the services exist and before the screen is created, such as stored data or spies. */
  readonly setUp?: () => void | Promise<void>;
  /** The screen's inputs, set before its first render. */
  readonly inputs?: Readonly<Record<string, unknown>>;
}

/**
 * Shows a screen in English, with `router.navigate` replaced so a test checks where a tap goes.
 *
 * @param component The screen.
 * @param options What it needs besides the usual providers.
 * @returns The screen.
 */
export const showScreen = async <T>(component: Type<T>, options: ScreenOptions = {}): Promise<Screen<T>> => {
  TestBed.configureTestingModule({
    imports: [component],
    providers: [...provideScreenTesting(), ...(options.providers ?? [])],
  });
  await TestBed.inject(LanguageService).choose('en');
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  await options.setUp?.();
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(options.inputs ?? {})) {
    fixture.componentRef.setInput(name, value);
  }
  await fixture.whenStable();
  return { fixture, page: fixture.nativeElement as HTMLElement, navigate };
};

/**
 * Taps an element and waits for the screen to settle.
 *
 * @param fixture The screen's fixture.
 * @param id The element's `data-automation` name.
 * @returns When the screen has settled.
 */
export const tap = async (fixture: ComponentFixture<unknown>, id: string): Promise<void> => {
  byAutomation<HTMLElement>(fixture.nativeElement as HTMLElement, id).click();
  await fixture.whenStable();
};
