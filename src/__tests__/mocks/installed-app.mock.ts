/** Where the app is. Angular's worker prepares its copy at once on localhost, and in its idle time anywhere else. */
export const APP_URL = 'http://localhost/glissando/';

/** The release on the device, by file: the page, the script it is made of, its texts and its songs. */
export const INSTALLED_RELEASE = {
  'index.html': 'the page on the device',
  'main-1.js': 'the script on the device',
  'i18n/it.json': 'the texts on the device',
  'atlas/a1/0.json': 'the songs on the device',
} as const;

/** The release that comes after it. Its songs have changed, and the name of their folder with them. */
export const NEXT_RELEASE = {
  'index.html': 'the page of the next release',
  'main-2.js': 'the script of the next release',
  'i18n/it.json': 'the texts of the next release',
  'atlas/b2/0.json': 'the songs of the next release',
} as const;

/** The one after that. */
export const THIRD_RELEASE = {
  'index.html': 'the page of the third release',
  'main-3.js': 'the script of the third release',
  'i18n/it.json': 'the texts of the third release',
  'atlas/b2/0.json': 'the songs of the next release',
} as const;

/** What GitHub gives, as a 404, at an address with no file. */
export const NOT_THERE = 'the page of GitHub for what is not there';
