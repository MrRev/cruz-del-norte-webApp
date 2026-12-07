// GET /api/estado → { backend: true|false }
// Comprueba si el sistema de ventas responde. Usa la ruta de la API de viajes
// (SC-01) a través del gateway: si el servicio o la VPS están caídos, falla.
// Sin caché: es la única fuente que puede declarar que el backend volvió, y
// una respuesta guardada haría aparecer "¡Listo!" con el backend aún caído.
import { backendBaseUrl, json } from './_lib/backend.js'

export const GET = async () => {
  let backend = false
  try {
    const response = await fetch(`${backendBaseUrl()}/openapi/sc01.json`, { method: 'GET', signal: AbortSignal.timeout(4_000) })
    backend = response.ok
    await response.body?.cancel()
  } catch {
    backend = false
  }
  return json({ backend })
}
