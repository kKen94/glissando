import { describe, expect, it } from 'vitest';

import { inSeason, isChristmasTime, isChristmasTitle } from '@helpers';

import { testSong } from '../_atlas';

describe('Given a title', () => {
  it.each([
    ['Let It Snow! Let It Snow! Let It Snow!', true],
    ['Santa Claus Is Comin’ to Town', true],
    ['Caro Gesù Bambino', true],
    ['Regali di Natale', true],
    ['Petit Papa Noël', true],
    ['Petit papa noel', true],
    ['Feliz Navidad', true],
    ['Canción navideña', true],
    ['Weihnachts-Oratorium, BWV 248', true],
    ['New Year’s Day', false],
    ['Natalia', false],
    ['Jingle Jangle', false],
  ])('Then "%s" is a Christmas song: %s', (title, christmas) => {
    expect(isChristmasTitle(title)).toBe(christmas);
  });
});

describe('Given a day of the year', () => {
  it.each([
    [new Date(2026, 10, 30, 23, 59), false],
    [new Date(2026, 11, 1), true],
    [new Date(2026, 11, 31), true],
    [new Date(2027, 0, 6, 23, 59), true],
    [new Date(2027, 0, 7), false],
    [new Date(2027, 6, 15), false],
  ])('Then on %s Christmas songs are welcome: %s', (day, welcome) => {
    expect(isChristmasTime(day)).toBe(welcome);
  });

  it('Then the songs of Christmas are left out only in the rest of the year', () => {
    const songs = [testSong('Albachiara', []), testSong('White Christmas', [])];

    expect(inSeason(songs, new Date(2026, 11, 24))).toEqual(songs);
    expect(inSeason(songs, new Date(2027, 6, 15)).map(song => song.title)).toEqual(['Albachiara']);
  });
});
