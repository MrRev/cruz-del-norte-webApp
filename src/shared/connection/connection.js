import { useSyncExternalStore } from 'react'

// Estado de la conexión de la web, compartido por toda la app.
//
// Tres problemas posibles, de más a menos grave:
//   'sin-internet'  → el dispositivo no tiene conexión
//   'servidor-web'  → el servidor de la web (Vercel) no responde o está pausado
//   'backend'       → el sistema de ventas (VPS) no responde
//
// Se actualiza con cada llamada a /api (ver shared/api/http.js), con los
// eventos online/offline del navegador y con comprobaciones periódicas.
const flags = { offline: typeof navigator !== 'undefined' && navigator.onLine === false, web: false, backend: false }
const currentProblem = () => (flags.offline ? 'sin-internet' : flags.web ? 'servidor-web' : flags.backend ? 'backend' : null)
let snapshot = { problema: currentProblem(), comprobando: false, recuperado: false, reconexiones: 0 }
const listeners = new Set()
let recoveredTimer = null

function publish(patch = {}) {
  const before = snapshot.problema
  const problema = currentProblem()
  const next = { ...snapshot, ...patch, problema }
  if (before && !problema) {
    // Se recuperó: aviso de "¡Listo!" unos segundos y las secciones recargan sus datos.
    next.recuperado = true
    next.reconexiones = snapshot.reconexiones + 1
    clearTimeout(recoveredTimer)
    recoveredTimer = setTimeout(() => publish({ recuperado: false }), 4_000)
  }
  if (problema) next.recuperado = false
  snapshot = next
  listeners.forEach(listener => listener())
}

export function reportProblem(kind) {
  if (kind === 'sin-internet') flags.offline = true
  if (kind === 'servidor-web') flags.web = true
  if (kind === 'backend') flags.backend = true
  if (snapshot.problema !== currentProblem()) publish()
}

// Una respuesta de nuestras funciones prueba que hay internet y que el servidor
// de la web responde. El backend solo lo da por recuperado checkNow().
export function reportOk() {
  const changed = flags.web || flags.offline
  flags.web = false
  flags.offline = false
  if (changed) publish()
}

const fetchJson = async (url, ms) => {
  const response = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(ms) })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error('sin respuesta válida')
  return data
}

// Comprueba en orden: internet → servidor de la web → sistema de ventas.
let checking = null
export function checkNow() {
  checking ??= (async () => {
    publish({ comprobando: true })
    try {
      if (navigator.onLine === false) { flags.offline = true; return }
      flags.offline = false
      try {
        await fetchJson('/api/ping', 3_000)
        flags.web = false
      } catch {
        flags.web = true
        return
      }
      try {
        const estado = await fetchJson('/api/estado', 5_000)
        flags.backend = !estado.backend
      } catch {
        flags.backend = true
      }
    } finally {
      checking = null
      publish({ comprobando: false })
    }
  })()
  return checking
}

// Comprobación periódica cada 5 s mientras la pestaña está visible, para avisar
// en pocos segundos aunque el usuario no haga nada. Se pausa en segundo plano y
// comprueba al instante al volver a la pestaña.
const CHECK_EVERY_MS = 5_000
let started = false
function start() {
  if (started || typeof window === 'undefined') return
  started = true
  const tick = () => {
    if (!document.hidden) checkNow()
    setTimeout(tick, CHECK_EVERY_MS)
  }
  // Primera comprobación al abrir la web: así se avisa aunque la página no pida
  // datos (p. ej. si se abrió la copia guardada con el servidor caído).
  setTimeout(tick, 1_500)
  window.addEventListener('offline', () => reportProblem('sin-internet'))
  window.addEventListener('online', () => { flags.offline = false; checkNow() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNow() })
}

const subscribe = listener => { start(); listeners.add(listener); return () => listeners.delete(listener) }
const getSnapshot = () => snapshot

export function useConnection() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

// Número que aumenta cada vez que la conexión se recupera: ponerlo en las
// dependencias de un efecto hace que esa sección vuelva a cargar sus datos.
export function useReconnects() {
  return useConnection().reconexiones
}
