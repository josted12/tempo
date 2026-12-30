// Osmose Music without network: the page and its files (scripts, styles, fonts, pictures) are kept by
// this worker of the browser. The page is always asked from the network first (the newest version), and
// taken from here only when the network does not answer. Files with a fingerprint in their name
// (/assets/) never change: taken from here when kept. The data and the songs' files are kept by the app.
const SHELL = 'osmose-music-shell-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('osmose-music-shell-') && n !== SHELL).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__offline__/')) return
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(SHELL).then((c) => c.put('/', copy))
          }
          return res
        })
        .catch(() => caches.open(SHELL).then((c) => c.match('/')).then((hit) => hit || Response.error()))
    )
    return
  }
  if (url.pathname.startsWith('/assets/') || /\.(js|css|woff2?|png|svg|ico|webp)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(SHELL).then(async (c) => {
        const hit = await c.match(req)
        if (hit && url.pathname.startsWith('/assets/')) return hit
        try {
          const res = await fetch(req)
          if (res.ok) c.put(req, res.clone())
          return res
        } catch {
          return hit || Response.error()
        }
      })
    )
  }
})
