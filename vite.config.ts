import { defineConfig, type Plugin } from 'vite';
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const BUILD = Date.now().toString(36);

/** After the build, write sw.js listing every file in dist so the whole game works offline. */
function offlineManifest(): Plugin {
  return {
    name: 'yomichi-offline',
    apply: 'build',
    closeBundle() {
      const root = 'dist', files: string[] = [];
      const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(relative(root, p)); } };
      walk(root);
      const list = files.filter(f => f !== 'sw.js' && !/^audio[\/\\].+\.(m4a|mp3|ogg|wav)$/.test(f) && !/^strokes[\/\\]/.test(f) && !/^ref[\/\\]/.test(f) && !/^speech[\/\\]/.test(f) && !/ort-wasm.*\.wasm$/.test(f)).map(f => './' + f.split('\\').join('/'));
      const sw = `// generated at build ${BUILD}: precaches the whole game for offline play
const CACHE = 'yomichi-${BUILD}';
const FILES = ${JSON.stringify(['./', ...list])};
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('yomichi-') && k !== CACHE && k !== 'yomichi-cdn' && k !== 'yomichi-audio').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const host = new URL(req.url).host;
  if (host === 'cdn.jsdelivr.net') { // pinned speech-recognizer library (speech test): keep a copy for offline use
    e.respondWith(caches.open('yomichi-cdn').then(c => c.match(req).then(r => r || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (new URL(req.url).origin !== location.origin) return;
  if (new URL(req.url).pathname.endsWith('/version.json')) return; // update check always asks the server
  if (/\\/(audio\\/.+\\.(m4a|mp3|ogg|wav)|strokes\\/[0-9a-f]+\\.json)$/.test(new URL(req.url).pathname)) { // voice clips: fetched on first play, kept offline
    e.respondWith(caches.open('yomichi-audio').then(c => c.match(req).then(r => r || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (/\\/speech\\//.test(new URL(req.url).pathname)) return; // the speech engine keeps its own copy
  const fresh = req.mode === 'navigate' || /\\.json(\\?|$)/.test(req.url);
  if (fresh) { // page and data files: network first, so updates arrive; cache when offline
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./'))));
    return;
  }
  // versioned files (?v=build) must match exactly, so a new build's art is fetched instead of the old cached copy;
  // the loose match is only the offline fallback
  e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); return res; }).catch(() => caches.match(req, { ignoreSearch: true }))));
});
`;
      // a syntax error here silently breaks offline play and updates on every phone: refuse to build one
      try { new Function(sw); } catch (err) { throw new Error(`generated sw.js is not valid JavaScript: ${(err as Error).message}`); }
      writeFileSync(join(root, 'sw.js'), sw);
      writeFileSync(join(root, 'version.json'), JSON.stringify({ build: BUILD }));
      console.log(`offline: sw.js precaches ${list.length} files`);
    },
  };
}

// __BUILD__ is stamped on data-file URLs so a phone never keeps an old manifest after a deploy
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: [offlineManifest()],
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
});
