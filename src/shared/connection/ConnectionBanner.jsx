import { CheckCircle2, CloudOff, Loader2, RotateCcw, ServerCrash, WifiOff } from 'lucide-react'
import { checkNow, useConnection } from './connection'

// Textos de los avisos: un solo lugar para ajustarlos.
const MESSAGES = {
  'sin-internet': {
    icon: WifiOff,
    title: 'Sin conexión a internet.',
    text: 'Revisa tu conexión. Puedes seguir navegando; las búsquedas y compras volverán a funcionar al reconectarte.',
  },
  'servidor-web': {
    icon: CloudOff,
    title: 'No pudimos conectar con nuestro sitio.',
    text: 'Puedes seguir navegando por la información guardada; las búsquedas y compras no están disponibles por ahora.',
  },
  backend: {
    icon: ServerCrash,
    title: 'Nuestro sistema de ventas no está disponible en este momento.',
    text: 'Puedes seguir navegando; las búsquedas y compras volverán a funcionar en unos minutos.',
  },
}

export function ConnectionBanner() {
  const { problema, comprobando, recuperado } = useConnection()

  if (recuperado) {
    return (
      <div role="status" className="bg-mint-500 text-white">
        <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 text-sm font-semibold sm:px-6">
          <CheckCircle2 size={18} aria-hidden="true" /> ¡Listo! Todo funciona con normalidad otra vez.
        </p>
      </div>
    )
  }
  if (!problema) return <div role="status" aria-live="polite" className="sr-only" />

  const { icon: Icon, title, text } = MESSAGES[problema]
  return (
    <div role="status" aria-live="polite" className="border-b border-amber-500/40 bg-amber-400/20 text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
        <p className="flex flex-1 items-start gap-2.5 text-sm">
          <Icon size={19} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span><strong className="font-semibold">{title}</strong> {text}</span>
        </p>
        <button
          type="button"
          onClick={() => checkNow()}
          disabled={comprobando}
          className="flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg bg-pine-800 px-4 text-sm font-bold text-white transition hover:bg-pine-900 disabled:opacity-70 sm:self-auto"
        >
          {comprobando ? <><Loader2 size={15} className="animate-spin" aria-hidden="true" /> Comprobando…</> : <><RotateCcw size={15} aria-hidden="true" /> Reintentar</>}
        </button>
      </div>
    </div>
  )
}
