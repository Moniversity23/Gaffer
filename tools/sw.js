/* The Gaffer: everything is stored on first visit, then the game never needs the network again. */
const V = 'gaffer-__VERSION__', FILES = __FILES__
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(V), old = (await caches.keys()).filter(k => k.startsWith('gaffer-') && k !== V)
  for (let i = 0; i < FILES.length; i += 6) await Promise.all(FILES.slice(i, i + 6).map(async f => {
    // unchanged hashed files are copied from the previous version instead of downloaded again
    if (/-[\w-]{8}\.\w+$/.test(f)) for (const k of old) { const r = await (await caches.open(k)).match(f, { ignoreVary: true }); if (r) { await c.put(f, r); return } }
    const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); await c.put(f, r)
  }))
  await self.skipWaiting()
})()))
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('gaffer-') && k !== V) await caches.delete(k); await self.clients.claim() })()))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return
  e.respondWith((async () => { const c = await caches.open(V), m = (await c.match(e.request, { ignoreSearch: true, ignoreVary: true })) ?? (e.request.mode === 'navigate' ? await c.match('./') : null); if (m) return m; return fetch(e.request) })())
})
