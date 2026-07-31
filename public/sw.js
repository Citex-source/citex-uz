// Self-destruct SW — очищает кэши, разрегистрируется, перезагружает клиента.
// Был баг: cache-first index.html кэшировал старые чанки → "страница не открывается" после деплоя.
self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys()
      await Promise.all(keys.map(k => caches.delete(k)))
      await self.registration.unregister()
      const clients = await self.clients.matchAll({ type: 'window' })
      for (const c of clients) { try { c.navigate(c.url) } catch (_) {} }
    } catch (_) {}
  })())
})
// Без fetch-обработчика — все запросы идут напрямую в сеть (никакого кэша).
