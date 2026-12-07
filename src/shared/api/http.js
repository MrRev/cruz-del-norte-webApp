import { reportOk, reportProblem } from '../connection/connection'

// Cliente HTTP de la web. Todas las llamadas van a las funciones de servidor
// de este mismo sitio (/api/*, carpeta api/ del repo), que hablan con el
// backend. El navegador nunca recibe credenciales.
//
// Además clasifica las fallas para el aviso de conexión (shared/connection):
// - fetch falla           → sin internet, o el servidor de la web no responde
// - error sin JSON        → respuesta que no es de nuestras funciones (p. ej. Vercel pausado)
// - error con `caido`     → nuestras funciones respondieron, pero el backend no
//
// Una respuesta exitosa NO da por recuperado el backend: puede venir de la
// caché de Vercel (p. ej. /api/disponibilidad) aunque el backend esté caído.
// Solo la comprobación real (/api/estado, sin caché) declara que volvió; así
// el aviso se mantiene al cambiar de página y no "parpadea".
const OFFLINE = 'Parece que no tienes conexión a internet. Revisa tu conexión e intenta nuevamente.'
const WEB_DOWN = 'No pudimos conectar con nuestro sitio. Intenta nuevamente en unos minutos.'
// Plazo para que responda nuestro servidor (que a su vez espera al backend ~3,5 s).
// Pagar y emitir usan uno más largo (ver purchaseService.js).
const DEFAULT_TIMEOUT_MS = 5_000

export async function request(path, { timeoutMs = DEFAULT_TIMEOUT_MS, ...options } = {}) {
  const headers = new Headers(options.headers || {})
  headers.set('Accept', 'application/json')
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  let response
  try {
    response = await fetch(path, { ...options, headers, signal: AbortSignal.timeout(timeoutMs) })
  } catch {
    const offline = navigator.onLine === false
    reportProblem(offline ? 'sin-internet' : 'servidor-web')
    const error = new Error(offline ? OFFLINE : WEB_DOWN)
    error.caido = offline ? 'sin-internet' : 'servidor-web'
    throw error
  }

  const raw = await response.text()
  let data = null
  try { data = raw ? JSON.parse(raw) : null } catch { data = null }

  if (!response.ok && !data) {
    reportProblem('servidor-web')
    const error = new Error(WEB_DOWN)
    error.status = response.status
    error.caido = 'servidor-web'
    throw error
  }

  // Respondieron nuestras funciones: el servidor de la web está bien.
  reportOk()
  if (data?.caido) reportProblem('backend')

  if (!response.ok) {
    const error = new Error(data?.mensaje || 'No pudimos completar la operación. Intenta nuevamente.')
    error.status = response.status
    error.caido = data?.caido || null
    throw error
  }
  return data
}

export const postJson = (path, body, options = {}) => request(path, { ...options, method: 'POST', body: JSON.stringify(body) })
