// Keeps the one game page on the device, so it opens at once and works with no internet.
// The build writes the version here and into the page. A new version downloads in the background as soon as the game opens; the title screen then changes to it by itself, never a run.
const V = 'aurora-ski-/*VERSION*/', PAGE = new URL('./', self.location).href;
const keep = async r => {   // hosts can send an old page for some minutes after a release: never store it under the new name
  if (!r.ok || !(await r.clone().text()).includes(V)) throw Error('the server still sends another version; the browser tries again later');
  await (await caches.open(V)).put(PAGE, r);
};
self.oninstall = e => { self.skipWaiting(); e.waitUntil(fetch(PAGE, { cache: 'no-cache' }).then(keep)); };
self.onactivate = e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('aurora-ski-') && k !== V) await caches.delete(k); await self.clients.claim(); })());
self.onfetch = e => {   // only the game page itself; everything else goes to the network as usual
  const u = new URL(e.request.url); if (e.request.mode !== 'navigate' || (u.origin + u.pathname).replace(/index\.html$/, '') !== PAGE) return;
  e.respondWith((async () => {
    const kept = await caches.match(PAGE, { cacheName: V }).catch(() => {}); if (kept) return kept;
    const r = await fetch(e.request); e.waitUntil(keep(r.clone()).catch(() => {})); return r;   // the browser cleared the copy: keep a new one
  })());
};
