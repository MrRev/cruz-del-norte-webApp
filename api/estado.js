// GET /api/estado → { backend: true|false, servicios: { ... } }
//
// Comprueba lo que la web necesita para vender, no solo que los servicios
// estén encendidos (con la base caída siguen encendidos):
//   login (AUTH) · búsqueda (SC-01 + base de datos) · reservas (SC-02) ·
//   pagos (SC-04) · pasajes (SC-05)
// En paralelo y con plazo corto, para que la web avise en pocos segundos.
//
// No usa la caché de Vercel (una respuesta vieja haría aparecer "¡Listo!" con
// el backend caído), pero reutiliza el resultado 3 s en memoria para que
// muchas visitas no multipliquen las consultas al backend.
import { READ_TIMEOUT_MS, backend, backendBaseUrl, json } from './_lib/backend.js'

const REUSE_MS = 3_000
let last = null // { at, result }
let running = null

// Respondió el servicio con datos de la base: un 404 ("no existe la reserva 0")
// también prueba que el servicio y la base funcionan.
const reachedDatabase = async path => {
  try { await backend(path); return true } catch (error) { return !error.caido && error.status !== 503 && error.status !== 500 }
}

const serviceUp = async path => {
  try {
    const response = await fetch(`${backendBaseUrl()}${path}`, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) })
    await response.body?.cancel()
    return response.ok
  } catch { return false }
}

async function check() {
  const hoy = new Date().toISOString().slice(0, 10)
  const [busqueda, reservas, pagos, pasajes] = await Promise.all([
    reachedDatabase(`/api/v1/viajes/disponibilidad?${new URLSearchParams({ origen: 'Lima', destino: 'Ica', fecha: hoy })}`), // incluye el login
    reachedDatabase('/api/v1/reservas/0'),
    reachedDatabase('/api/v1/pagos/0/aprobado'),
    serviceUp('/openapi/sc05.json'),
  ])
  const servicios = { busqueda, reservas, pagos, pasajes }
  return { backend: Object.values(servicios).every(Boolean), servicios }
}

export const GET = async () => {
  if (!last || Date.now() - last.at > REUSE_MS) {
    running ??= check().then(result => { last = { at: Date.now(), result }; return result }).finally(() => { running = null })
    await running
  }
  return json(last.result)
}
