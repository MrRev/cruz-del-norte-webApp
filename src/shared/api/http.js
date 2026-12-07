import { reportOk, reportProblem } from '../connection/connection'

// Cliente HTTP de la web. Todas las llamadas van a las funciones de servidor
// de este mismo sitio (/api/*, carpeta api/ del repo), que hablan con el
// backend. El navegador nunca recibe credenciales.
//
// Además clasifica las fallas para el aviso de conexión (shared/connection):
// - fetch falla           → sin internet, o el servidor de la web no responde
// - error sin JSON        → respuesta que no es de nuestras funciones (p. ej. Vercel pausado)
// - error con `caido`     → nuestras funciones respondieron, pero el backend no
const OFFLINE = 'Parece que no tienes conexión a internet. Revisa tu conexión e intenta nuevamente.'
const WEB_DOWN = 'No pudimos conectar con nuestro sitio. Intenta nuevamente en unos minutos.'
const CHECKS = new Set(['/api/ping', '/api/estado'])

export async function request(path, options = {}) {
  const headers = new Headers(options.headers || {})
  headers.set('Accept', 'application/json')
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  let response
  try {
    response = await fetch(path, { ...options, headers })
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
  if (data?.caido) {
    reportOk({ web: true })
    reportProblem('backend')
  } else {
    // Si además la respuesta pasó por el backend (incluso un 409 o un 422), el backend responde.
    reportOk({ web: true, backend: !CHECKS.has(path.split('?')[0]) })
  }

  if (!response.ok) {
    const error = new Error(data?.mensaje || 'No pudimos completar la operación. Intenta nuevamente.')
    error.status = response.status
    error.caido = data?.caido || null
    throw error
  }
  return data
}

export const postJson = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) })
