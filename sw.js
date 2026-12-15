/* AutoDOI service worker: the page, its data files, the pinned citation engine, styles and locales, and the PDF viewer once used are kept for offline use.
 * The page itself is fetched from the network first so an update arrives as soon as it is deployed; the data files are served
 * from the cache and refreshed behind; the engine, styles and locales are pinned to commits and the PDF viewer (vendor/pdfjs-<version>/) to
 * its version, so once cached they never change.
 * Lookups (Crossref, doi.org, OpenAlex and the rest) always go to the network and are never cached. */
var VERSION = '1.18.12'; // keep in step with APP_VERSION (tests/syntax.test.js checks)
var CACHE = 'autodoi-' + VERSION;
var PAGE = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
var PINNED = /^https:\/\/(?:cdn\.jsdelivr\.net\/npm\/citeproc@|raw\.githubusercontent\.com\/citation-style-language\/(?:styles|locales)\/[0-9a-f]{40}\/)/;

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(PAGE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k.indexOf('autodoi-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (ev) {
  var req = ev.request; if (req.method !== 'GET') return;
  var url = new URL(req.url), same = url.origin === self.location.origin;
  var root = new URL('./', self.location.href).pathname; // where this worker, and so the page, is served from
  var isPage = same && (url.pathname === root || url.pathname === root + 'index.html'); // the page itself: only its own path, as an HTML document, may become the offline copy (not a folder under it)
  if (req.mode === 'navigate' || isPage) { // the page: network first, the cached copy when offline
    ev.respondWith(fetch(req).then(function (res) {
      var type = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
      if (res.ok && isPage && /^text\/html/i.test(type)) { // a 404 or a 5xx, another document on this origin, or a non-HTML answer must not become the offline copy
        var copy = res.clone();
        ev.waitUntil(caches.open(CACHE).then(function (c) { return c.put('./index.html', copy); }).catch(function () {}));
      }
      return res;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  if (same && /\/data\//.test(url.pathname)) { // style index, EndNote shortlist, word list: cached copy now, fresh copy for next time
    ev.respondWith(caches.open(CACHE).then(function (c) { return c.match(req).then(function (hit) {
      var refresh = fetch(req).then(function (res) { if (res.ok) return c.put(req, res.clone()).then(function () { return res; }); return res; });
      ev.waitUntil(refresh.catch(function () {})); // registered now, while the event is still active: once the cached copy has answered, a late waitUntil would be refused
      return hit || refresh.catch(function () { return hit; });
    }); }));
    return;
  }
  if (PINNED.test(req.url) || (same && (/\.(?:svg|webmanifest)$/.test(url.pathname) || /\/vendor\/pdfjs-\d+\.\d+\.\d+\//.test(url.pathname)))) { // pinned by commit or version: cache first
    ev.respondWith(caches.open(CACHE).then(function (c) { return c.match(req).then(function (hit) { return hit || fetch(req).then(function (res) { if (res.ok) ev.waitUntil(c.put(req, res.clone()).catch(function () {})); return res; }); }); }));
  }
  // anything else (the lookups) goes straight to the network
});
