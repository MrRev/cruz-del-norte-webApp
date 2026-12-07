// Registra el service worker (solo en el build publicado: en desarrollo
// guardaría versiones viejas mientras se programa).
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => console.warn('No se pudo registrar el service worker', error))
  })
}
