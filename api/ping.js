// GET /api/ping → comprueba que el servidor de la web (Vercel) responde.
// No toca el backend.
import { json } from './_lib/backend.js'

export const GET = () => json({ ok: true })
