import { useEffect, useRef, useState } from 'react'
import { request } from '../../../shared/api/http'
import { checkNow } from '../../../shared/connection/connection'

// Tiempo real del mapa de asientos con el WebSocket del backend
// (/api/v1/reservas/ws/{idViaje}), igual que la consola de operaciones.
//
// El token lo entrega api/tiempo-real.js (ver advertencia allí). Si esa
// función está desactivada o el socket falla, el estado queda en 'off' o
// 'reconectando' y la página sigue con el refresco periódico.
//
// Mensajes del backend:
//   snapshot       → { asientos: [{ idAsiento, estado, disponible, idReserva, ... }] }
//   seat_held      → { idAsiento, idReserva, estado }
//   seat_released  → { idAsiento, idReserva }
const PING_MS = 25_000
const MAX_RETRY_MS = 10_000

export function useSeatRealtime(idViaje, { enabled = true, onSnapshot, onHeld, onReleased }) {
  const [status, setStatus] = useState('conectando') // conectando | en-vivo | reconectando | off
  const handlers = useRef({ onSnapshot, onHeld, onReleased })
  handlers.current = { onSnapshot, onHeld, onReleased }

  useEffect(() => {
    if (!enabled || !idViaje) return undefined
    let socket = null
    let session = null // { token, expiresAt, wsUrl }
    let stopped = false
    let retry = 0
    let retryTimer = null
    let pingTimer = null

    const getSession = async (force = false) => {
      if (!force && session && session.expiresAt - Date.now() > 60_000) return session
      session = await request('/api/tiempo-real')
      return session
    }

    const scheduleReconnect = forceToken => {
      if (stopped) return
      setStatus('reconectando')
      const wait = Math.min(1000 * 2 ** retry++, MAX_RETRY_MS)
      retryTimer = setTimeout(() => connect(forceToken), wait)
    }

    const connect = async (forceToken = false) => {
      if (stopped) return
      try {
        const { token, wsUrl } = await getSession(forceToken)
        if (stopped) return
        socket = new WebSocket(`${wsUrl}/${encodeURIComponent(idViaje)}?access_token=${encodeURIComponent(token)}`)
      } catch (error) {
        // 404: tiempo real desactivado en el servidor → se queda el refresco periódico.
        if (error.status === 404) { setStatus('off'); return }
        scheduleReconnect(false)
        return
      }
      socket.onopen = () => {
        retry = 0
        setStatus('en-vivo')
        clearInterval(pingTimer)
        pingTimer = setInterval(() => { if (socket?.readyState === WebSocket.OPEN) socket.send('ping') }, PING_MS)
      }
      socket.onmessage = event => {
        let payload
        try { payload = JSON.parse(event.data) } catch { return }
        const { onSnapshot: snap, onHeld: held, onReleased: released } = handlers.current
        if (payload.type === 'snapshot') snap?.(payload.asientos || [])
        else if (payload.type === 'seat_held') held?.(payload)
        else if (payload.type === 'seat_released') released?.(payload)
      }
      socket.onclose = event => {
        clearInterval(pingTimer)
        if (stopped) return
        // Se cortó el tiempo real sin que lo cerráramos: puede que el backend se
        // haya caído. Se comprueba al instante para avisar sin esperar.
        if (event.code !== 1008) checkNow()
        // 1008: el backend rechazó el token (p. ej. venció) → se pide uno nuevo.
        scheduleReconnect(event.code === 1008)
      }
      socket.onerror = () => socket?.close()
    }

    setStatus('conectando')
    connect()
    return () => {
      stopped = true
      clearTimeout(retryTimer)
      clearInterval(pingTimer)
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close()
    }
  }, [enabled, idViaje])

  return status
}
