// Service worker de Cruz del Norte (lo genera vite.config.js en dist/sw.js).
//
// Permite abrir y navegar la web aunque el servidor de la web (Vercel) esté
// caído o pausado, para quien ya la visitó antes desde ese navegador:
// - Páginas: primero la red; si no responde (o no devuelve la web), la copia guardada.
// - Archivos de la web (JS, CSS, íconos): se guardan al instalar y se sirven desde la copia.
// - /api/*: SIEMPRE la red. Nunca se guardan datos de viajes, compras ni tokens.
const VERSION = '__VERSION__'
const CACHE = `cdn-web-${VERSION}`
const PRECACHE = __PRECACHE__
const SHELL = '/index.html'
const NAVIGATION_TIMEOUT_MS = 6_000

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith('cdn-web-') && name !== CACHE).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

// ¿Es realmente nuestra web? (y no, p. ej., la página de "proyecto pausado" de Vercel)
async function isOurApp(response) {
  if (!response.ok || !(response.headers.get('content-type') || '').includes('text/html')) return false
  return (await response.clone().text()).includes('id="root"')
}

async function navigation(request) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(NAVIGATION_TIMEOUT_MS) })
    if (await isOurApp(response)) {
      cache.put(SHELL, response.clone())
      return response
    }
    throw new Error(`respuesta inesperada (${response.status})`)
  } catch {
    // Sin servidor: la copia guardada de la web. La app avisa que está sin conexión.
    const cached = await cache.match(SHELL)
    return cached || new Response('<h1>Cruz del Norte</h1><p>No pudimos conectar con el sitio. Intenta nuevamente en unos minutos.</p>', {
      status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }
}

async function staticFile(request) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) cache.put(request, response.clone())
  return response
}

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return
  if (request.mode === 'navigate') { event.respondWith(navigation(request)); return }
  if (PRECACHE.includes(url.pathname) || url.pathname.startsWith('/assets/')) event.respondWith(staticFile(request))
})
