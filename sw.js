// Offline support. Network first, so a new deploy shows up on the next open;
// the cached copy is used when the gym has no signal (or a slow one).

const CACHE = 'gym-buddy-v1'
const ASSETS = [
  './', './index.html', './styles.css', './app.js', './logic.js', './program.js',
  './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
]
const SLOW_MS = 2500

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  event.respondWith(handle(event, req))
})

async function handle(event, req) {
  const cache = await caches.open(CACHE)
  const network = fetch(req).then(res => {
    if (res.ok) cache.put(req, res.clone())
    return res
  })
  event.waitUntil(network.catch(() => {}))
  const cached = await cache.match(req, { ignoreSearch: true })
  if (!cached) return network.catch(() => cache.match('./index.html'))
  const slow = new Promise(resolve => setTimeout(() => resolve(cached), SLOW_MS))
  return Promise.race([network.catch(() => cached), slow])
}
