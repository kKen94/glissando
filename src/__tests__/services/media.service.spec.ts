import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MediaService } from '@services';

import { forgetMedia, useMedia } from '../_dom';

describe('Given the screen and the pointer', () => {
  afterEach(() => {
    forgetMedia();
  });

  it('Then a browser without matchMedia counts as a narrow touch screen', () => {
    forgetMedia();
    const media = TestBed.inject(MediaService);

    expect(media.wide()).toBe(false);
    expect(media.finePointer()).toBe(false);
    expect(media.standalone()).toBe(false);
  });

  it('Then a wide window with a mouse is told apart, and a resize is followed', () => {
    const screen = useMedia({ wide: true, fine: true });
    const media = TestBed.inject(MediaService);

    expect(media.wide()).toBe(true);
    expect(media.finePointer()).toBe(true);
    expect(media.standalone()).toBe(false);
    screen.resize(false);
    expect(media.wide()).toBe(false);
  });

  it('Then an installed app is told apart from a browser’s tab', () => {
    useMedia({ standalone: true });

    expect(TestBed.inject(MediaService).standalone()).toBe(true);
  });
});
