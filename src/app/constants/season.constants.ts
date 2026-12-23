/**
 * What the title of a Christmas song says, in the languages most songs of the atlas have, with its accents or without.
 * Songs of the new year are not here: people hear "New Year's Day" in any month.
 */
export const CHRISTMAS_TITLE = new RegExp(
  `\\b(${[
    'christmas|xmas|santa claus|santa baby|jingle bells?|silent night|holy night|let it snow|winter wonderland',
    'little drummer boy|frosty the snowman|rudolph the red|sleigh ride|mistletoe|bethlehem|deck the halls?',
    'auld lang syne|carol of the bells|most wonderful time of the year|adeste fideles',
    'natale|natalizi[aeo]|ges[uù] bambino|tu scendi dalle stelle|astro del ciel',
    'no[eë]l|navidad|navide[nñ][ao]s?|noche de paz|weihnacht\\w*|stille nacht|tannenbaum',
  ].join('|')})\\b`,
  'i',
);

/** When Christmas songs are welcome: from the first of December to the sixth of January. Months count from 0. */
export const CHRISTMAS_SEASON = { from: { month: 11, day: 1 }, to: { month: 0, day: 6 } };
