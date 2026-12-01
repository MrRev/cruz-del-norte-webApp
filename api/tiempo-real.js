// GET /api/tiempo-real
// Entrega al navegador el token de la cuenta de servicio (rol VENTAS) para
// conectarse al WebSocket de asientos del backend (/api/v1/reservas/ws/{id}).
//
// ⚠️ TEMPORAL. Ese token no se puede limitar: da acceso de vendedor por
// 2 horas a quien lo copie (reservas, DNI y pagos de todos). Se usa porque el
// WebSocket del backend solo acepta ADMIN o VENTAS. Reemplazar por un socket
// de solo lectura sin token en el backend (SC-02) y quitar esta función.
//
// Solo funciona con REALTIME_VENTAS_TOKEN=true en las variables de Vercel.
// Sin ella responde 404 y la web vuelve al refresco periódico del mapa.
import { HttpError, backendBaseUrl, handle, json, rateLimit, serviceSession } from './_lib/backend.js'

export const GET = handle(async request => {
  if (process.env.REALTIME_VENTAS_TOKEN !== 'true') throw new HttpError(404, 'Tiempo real desactivado.')
  rateLimit(request, 'tiempo-real', 30, 10 * 60_000)
  const { token, expiresAt } = await serviceSession()
  const wsBase = (process.env.REALTIME_WS_URL || backendBaseUrl().replace(/^http/, 'ws')).replace(/\/$/, '')
  return json({ token, expiresAt, wsUrl: `${wsBase}/api/v1/reservas/ws` })
})
