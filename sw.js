// Offline app-shell service worker. SOURCE TEMPLATE: tools/make-site.py stamps a build id over the
// placeholder below (in dist/site only) so every deploy gets a fresh cache name and old caches are dropped.
// Everything is relative to the SW location, so it works at / and at /request-card-maker/.
const BUILD = '3d6450b87851';
const CACHE = `card-maker-${BUILD}`;
// make-site.py replaces the empty list on the next line with every shipped file (relative paths).
const PRECACHE = [".nojekyll", "404.html", "README.md", "fonts/LICENSES.md", "fonts/albert-sans-latin-500-normal.woff2", "fonts/albert-sans-latin-ext-500-normal.woff2", "fonts/bebas-neue-latin-400-normal.woff2", "fonts/bebas-neue-latin-ext-400-normal.woff2", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "index.html", "manifest.webmanifest", "src/avatar/crop.js", "src/avatar/cropEditor.js", "src/avatar/load.js", "src/export/exportCore.js", "src/export/exporter.js", "src/fonts.js", "src/layout.js", "src/main.js", "src/presets/presets.js", "src/render/backdrop.js", "src/render/card.js", "src/render/icons.js", "src/render/text.js", "src/state.js", "src/ui/actions.js", "src/ui/background.js", "src/ui/device.js", "src/ui/diagnostics.js", "src/ui/dom.js", "src/ui/form.js", "src/ui/persist.js", "src/ui/preview.js", "src/ui/toast.js", "styles.css"];
const SHELL = ['./', ...PRECACHE];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('card-maker-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      // Cache successful same-origin responses lazily (modules, fonts, ...).
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await cache.match('index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
