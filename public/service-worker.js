/**
 * The service worker of the installed app: Angular's, with a net under it (ADR 0008).
 *
 * Angular's opens the app from the copy on the device, so it is there at once whatever the signal is, and brings a new
 * release down meanwhile. It asks the network through `self.fetch`, replaced here before it starts, because of two
 * things it takes badly:
 *
 * - An error in place of `ngsw.json`, the list of the files of a release. A 404 is for Angular's worker the order to
 *   remove the app from the device, whoever answers it on the way to GitHub. Here it is no answer at all, as without a
 *   network.
 * - A release that comes down in part, or a page in place of that list. Until another release comes down whole, or the
 *   browser stops it, Angular's worker leaves to the network all that an app opened since asks for: a blank screen, on
 *   the weak line that has just failed. Here it comes from the device, from the last release that is there whole.
 */

const SCOPE = new URL(self.registration.scope);

/** How the names of the caches of Angular's worker start. */
const CACHES = `ngsw:${SCOPE.pathname}`;

/** The address of a file, which is of no screen: the same as in ngsw-config.json. */
const FILE = /\.[^/]*$/;

/**
 * What the app has asked for, to tell it from what Angular's worker brings down by itself. It stays short: a browser
 * soon stops a worker with nothing to do.
 */
const asked = new Set();

const ask = self.fetch;

self.addEventListener('fetch', event => {
  if (new URL(event.request.url).origin === SCOPE.origin) {
    asked.add(event.request);
  } else {
    // What other sites give is never on the device: the browser asks them by itself, as it does for the page.
    event.stopImmediatePropagation();
  }
});

self.fetch = async (request, options) => {
  // Caches that fail have nothing, and the network is still there.
  const kept = asked.has(request) ? await keptFor(request).catch(() => undefined) : undefined;
  if (kept) {
    return kept;
  }
  const answer = await ask(request, options);
  if (!answer.ok && new URL(request.url).pathname === `${SCOPE.pathname}ngsw.json`) {
    throw new TypeError('The list of the files is not there.');
  }
  return answer;
};

/** What the device has for a request. Angular's worker writes down which release is the last one whole. */
async function keptFor(request) {
  const note = await caches.match('/latest', { cacheName: `${CACHES}:db:control` });
  const { latest } = await note.json();
  const isScreen = request.mode === 'navigate' && !FILE.test(new URL(request.url).pathname);
  const like = { ignoreSearch: true, ignoreVary: true };
  const file = await caches.match(isScreen ? `${SCOPE.pathname}index.html` : request, {
    ...like,
    cacheName: `${CACHES}:${latest}:assets:app:cache`,
  });
  // The songs are in caches of their own, and their folder changes name when they change: any copy is the right one.
  return file ?? caches.match(request, like);
}

importScripts('./ngsw-worker.js');
