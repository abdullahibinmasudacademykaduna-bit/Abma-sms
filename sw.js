/* Greenwood SMS — service worker
   Caches the app shell so the app keeps working offline.
   All data lives in localStorage (demo) or Firestore (production) —
   either way, once the shell is cached the whole app is usable
   without a network.

   HOW UPDATES REACH PHONES
   - App files are fetched network-first: whenever the phone is online it
     asks the server for the latest file, and only uses the saved copy when
     the network fails (offline support).
   - The request uses cache:'no-cache', so the browser must re-check with
     the server instead of reusing its own 10-minute copy (GitHub Pages
     tells browsers to keep files for 10 minutes). Without this, a fix can
     be live on GitHub yet stay invisible on a phone for a while.
   - Only good (HTTP 200) responses are saved, so a temporary error page
     can never replace a working file in the saved copy.
   - Bump CACHE_NAME whenever files are added/removed or you want every
     phone to throw away its old saved copies. */

const CACHE_NAME = 'greenwood-sms-v6';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/icons.js',
  './js/db.js',
  './js/auth.js',
  './js/db.firebase.js',
  './js/auth.firebase.js',
  './js/firebase-config.js',
  './js/ui.js',
  './js/charts.js',
  './js/modules/dashboard.js',
  './js/modules/people.js',
  './js/modules/academics.js',
  './js/modules/attendance.js',
  './js/modules/exams.js',
  './js/modules/fees.js',
  './js/modules/expenditure.js',
  './js/modules/timetable.js',
  './js/modules/library.js',
  './js/modules/generic.js',
  './js/modules/portals.js',
  './js/modules/users.js',
  './js/modules/settings.js',
  './js/router.js',
  './js/app.js',
  './icons/icon.svg',
];

self.addEventListener('install', event=>{
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      // addAll() fails the whole install if ANY url 404s. firebase-config.js
      // only exists once a production deploy creates it (not in the demo
      // kit before setup), so cache what we can rather than let one
      // missing file block caching everything else.
      Promise.all(APP_SHELL.map(url => cache.add(url).catch(()=>{})))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', event=>{
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    ))
  );
  self.clients.claim();
  // Let open pages know a new version is active. Nothing reloads by itself,
  // so nobody loses unsaved typing; a page can show an "update ready" prompt.
  event.waitUntil(
    self.clients.matchAll({type:'window'}).then(list =>
      list.forEach(c => c.postMessage({type:'SW_UPDATED', cache: CACHE_NAME}))
    )
  );
});

self.addEventListener('fetch', event=>{
  const req = event.request;
  if(req.method !== 'GET') return;

  const url = new URL(req.url);
  if(url.origin === self.location.origin){
    // Network-first for the app's own files (see the note at the top).
    // Page navigations keep the plain request: re-creating them with extra
    // options can change how redirects are handled.
    const fresh = req.mode === 'navigate' ? fetch(req) : fetch(req, {cache:'no-cache'});
    event.respondWith(
      fresh.then(res=>{
        if(res && res.status === 200){
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(()=>{});
        }
        return res;
      }).catch(()=> caches.match(req))
    );
  } else {
    event.respondWith(
      fetch(req).catch(()=> caches.match(req))
    );
  }
});
