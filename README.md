# Cruz del Norte · Web de clientes

Sitio web para que los clientes de **Cruz del Norte** busquen viajes y compren pasajes de bus en línea: eligen sus asientos en el mapa del bus, ingresan los datos de los pasajeros, pagan y descargan su pasaje en PDF.

Todos los datos (rutas, salidas, asientos, precios, reservas y pasajes) vienen del **backend real**. La web no tiene datos de ejemplo. Se despliega en **Vercel**: la interfaz es estática y las **funciones de servidor** de la carpeta `api/` hablan con el backend, de modo que ninguna credencial llega al navegador.

| Repositorio | Qué es |
|---|---|
| **Este repo** | Web de clientes |
| [duggandev/cruz-del-norte](https://github.com/duggandev/cruz-del-norte) | Backend: microservicios FastAPI (SC-01 a SC-06) detrás de un gateway nginx |
| [duggandev/cruz-del-norte-w](https://github.com/duggandev/cruz-del-norte-w) | Consola de operaciones (ventanilla y administración) |

## Stack

El mismo que la consola de operaciones:

- **React 19** + **Vite 8**
- **Tailwind CSS 4** (paleta de la marca en `src/styles.css`)
- **React Router 7** para las páginas
- **lucide-react** para los íconos
- **Funciones de Vercel** (`api/`, Node.js) como intermediario con el backend

## Requisitos

- **Node.js 20.19+ o 22.12+** (lo exige Vite 8)
- Acceso al backend (por defecto `https://cruzdelnorte.duckdns.org`) y la contraseña de la cuenta de servicio
- Para publicar: una cuenta de [Vercel](https://vercel.com) conectada a GitHub

## Instalación

```bash
git clone https://github.com/MrRev/cruz-del-norte-webApp.git
cd cruz-del-norte-webApp
npm install
cp .env.example .env.local
```

Complete `API_PASSWORD` y `PURCHASE_TOKEN_SECRET` (y, si la tiene, la clave de DNI) en `.env.local` y arranque:

```bash
npm run dev
```

La web queda en `http://localhost:5173`. `npm run dev` también ejecuta las funciones de `api/`, igual que Vercel.

## Variables de entorno

Son variables **del servidor**: las leen las funciones de `api/`, nunca el navegador. En su PC van en `.env.local` (no se sube al repo); en Vercel, en **Settings → Environment Variables**. La plantilla es `.env.example`.

| Variable | Obligatoria | Uso |
|---|---|---|
| `API_BASE_URL` | No | Gateway del backend. Por defecto `https://cruzdelnorte.duckdns.org`. |
| `API_USUARIO` | Sí | Usuario de la cuenta de servicio (rol `VENTAS`). |
| `API_PASSWORD` | Sí | Contraseña de la cuenta de servicio. |
| `PURCHASE_TOKEN_SECRET` | Sí | Firma los tokens de compra. Cadena aleatoria de 32+ caracteres. |
| `DNI_API_URL` | No | Servicio de consulta de DNI. Por defecto `https://api.apiperu.pe`. |
| `DNI_API_TOKEN` / `DNI_API_KEY` | No | Credenciales de apiperu.pe. Con ellas, al escribir un DNI se completan nombres y apellidos; sin ellas, se escriben a mano. |
| `REALTIME_VENTAS_TOKEN` | No | `true` activa el **tiempo real** del mapa de asientos (ver "Tiempo real"). ⚠️ Temporal: expone el token de ventas. |
| `REALTIME_WS_URL` | No | URL del WebSocket si no es la de `API_BASE_URL` (con `ws://` o `wss://`). |

Para generar `PURCHASE_TOKEN_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

⚠️ **Nunca use el prefijo `VITE_` para credenciales**: Vite copia esas variables al JavaScript público. El build se detiene si encuentra una variable `VITE_` con `PASSWORD`, `TOKEN`, `SECRET` o `KEY` en el nombre.

Después de cambiar `.env.local`, reinicie `npm run dev`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga automática y las funciones de `api/` |
| `npm run build` | Build de producción en `dist/` |
| `npm run preview` | Sirve el último build en `http://localhost:4173` (sin las funciones de `api/`) |

## Páginas

| Ruta | Página |
|---|---|
| `/` | **Inicio**: buscador, rutas destacadas con precio desde y próxima salida, pasos para comprar |
| `/destinos` | **Destinos**: todas las rutas y las **próximas salidas** de los próximos 7 días, agrupadas por día |
| `/servicios` | **Servicios**: beneficios, cómo comprar y tipos de bus |
| `/ayuda` | **Ayuda**: preguntas frecuentes, contacto y agencias |
| `/viajes?origen=&destino=&fecha=` | Resultados de búsqueda |
| `/compra/:idViaje` | **Compra**: asientos → pasajeros → pago → pasajes |
| `/terminos`, `/privacidad`, `/libro-de-reclamaciones` | Páginas legales (contenido pendiente) |

## Cómo funciona una compra

| Paso | En la web | Función de `api/` → backend |
|---|---|---|
| Buscar | Salidas de una ruta y fecha | `GET /api/disponibilidad` → `GET /api/v1/viajes/disponibilidad` (SC-01) |
| Mapa de asientos | Horizontal en computadora, vertical en celular. Cambios **al instante** con el tiempo real activado; si no, cada 15 s | `GET /api/asientos` → `GET /api/v1/viajes/{id}/asientos` (SC-01) |
| Elegir asiento | Queda reservado al tocarlo, con cuenta regresiva (hasta 10 por compra) | `retener` → `POST /api/v1/reservas/hold` → reserva `TEMPORAL` (SC-02) + **token de compra** |
| Quitar asiento o salir | Se libera | `liberar` → `POST /api/v1/reservas/{id}/liberacion` (SC-02) |
| Pasajeros | DNI, nombres y apellidos por asiento. Autocompletado por DNI y sin DNI repetidos | `pasajero` → `PATCH /api/v1/reservas/{id}/pasajero` (SC-02); `POST /api/dni` → apiperu.pe |
| Pago | Un pago por asiento con su propia `Idempotency-Key`: un reintento nunca cobra dos veces | `pagar` → `POST /api/v1/pagos` (SC-04) → reserva `CONFIRMADA` |
| Pasajes | Código y PDF descargable por pasajero | `emitir` → `POST /api/v1/pasajes` (SC-05) → `/documentos/{codigo}.pdf` |

- El **precio** de cada asiento lo calcula el backend; la web paga exactamente ese monto.
- La compra en curso se guarda en `sessionStorage`: recargar la página no la pierde. Si la reserva vence, se ofrece elegir de nuevo.
- **Pago:** el backend todavía no tiene una pasarela real (el proveedor Culqi no está implementado) y aprueba los pagos con su simulador, sin cobro a la tarjeta.

## Tiempo real del mapa de asientos

Si dos personas miran el mismo viaje, cada una ve **al instante** los asientos que retiene o libera la otra, y también las ventas de la consola. Usa el WebSocket que ya tiene el backend (`/api/v1/reservas/ws/{idViaje}`, SC-02), igual que la consola:

1. Al abrir el mapa, la web pide un token a `/api/tiempo-real`.
2. Se conecta al socket de la VPS y recibe `snapshot` (estado de todos los asientos), `seat_held` y `seat_released`. Aparece el indicador **"En vivo"**.
3. Si la conexión se corta, reintenta sola (1 s, 2 s, 4 s… hasta 10 s) y pide un token nuevo si el anterior venció.
4. El mapa se sigue refrescando cada 30 s como respaldo, porque el backend no avisa cuando una reserva **vence**.

Que dos personas elijan el mismo asiento al mismo tiempo nunca termina en venta doble: el backend acepta solo la primera reserva (índice único por viaje y asiento) y la otra persona ve "El asiento ya no está disponible".

⚠️ **Temporal y desactivado por defecto** (`REALTIME_VENTAS_TOKEN=true` para activarlo). El socket del backend solo acepta tokens `ADMIN` o `VENTAS`, así que `/api/tiempo-real` entrega al navegador el **token de la cuenta de servicio**: quien abra F12 obtiene acceso de vendedor por 2 horas (reservas, DNI y pagos de todos) y puede saltarse el token de compra. No lo active con datos reales. La solución definitiva está en el backend: un socket **de solo lectura sin token** que no envíe ids de reservas, y que avise cuando una reserva vence. Al tenerlo, se borra `api/tiempo-real.js` y la web se conecta sin token.

Sin la variable (o en `false`), `/api/tiempo-real` responde 404 y la web refresca el mapa cada 15 s.

## Si algo se cae

La web sigue abriendo y navegando, y avisa con una **franja arriba de la página** (con botón **Reintentar**). Cuando todo vuelve, muestra *"¡Listo! Todo funciona con normalidad otra vez"*, la franja se oculta sola y las secciones con datos se recargan.

| Qué falla | Qué pasa | Franja |
|---|---|---|
| **El backend** (VPS) | La web carga normal (la sirve Vercel); las secciones con datos muestran su mensaje | "Nuestro sistema de ventas no está disponible en este momento…" |
| **El servidor de la web** (Vercel caído o pausado) | Para quien ya visitó la web desde ese navegador, el **service worker** abre la copia guardada: se navega por Inicio, Destinos, Servicios y Ayuda | "No pudimos conectar con nuestro sitio…" |
| **El internet del usuario** | Igual que el anterior | "Sin conexión a internet…" |

- **Cómo se detecta:** cada llamada a `/api` clasifica la falla (`src/shared/api/http.js`); además, al abrir la web y luego **cada 5 s** con la pestaña visible se consultan `/api/ping` (Vercel) y `/api/estado` (backend). Si el tiempo real del mapa se corta, se comprueba al instante.
- **`/api/estado` revisa lo necesario para vender**, no solo que los servicios estén encendidos: login, una búsqueda (SC-01 + base de datos), reservas (SC-02), pagos (SC-04) y pasajes (SC-05), en paralelo. Reutiliza el resultado 3 s en memoria.
- **Tiempos límite:** consultas, mapa y reservar esperan al backend **3,5 s** en total (incluido el inicio de sesión); pagar y emitir, **12 s**. El navegador espera a nuestras funciones 5 s (15 s para pagar y emitir).
- **Errores internos del backend (500/503, p. ej. la base de datos caída)** se muestran como "sistema de ventas no disponible", nunca el detalle técnico.
- **Tiempos medidos:** backend que rechaza la conexión → aviso en ~1 s; backend colgado → ~4,5 s; caída con el usuario quieto → ≤5 s; base de datos caída → ~0,5 s; recuperación → "¡Listo!" en ≤5 s.
- **Un asiento ocupado (409) o un pago rechazado no son caídas:** no muestran la franja.
- **El aviso se mantiene al cambiar de página:** una respuesta exitosa de una página no da por recuperado el backend (puede venir de la caché de Vercel, como `/api/disponibilidad`). Solo `/api/estado`, sin caché, declara que volvió: con Reintentar o en la comprobación periódica (cada 5 s).
- **Pago:** si el backend no respondió antes de procesar, se informa *"No se realizó ningún cobro"*; si se agotó el tiempo, *"No pudimos confirmar tu pago a tiempo. Si vuelves a intentarlo no se te cobrará dos veces"* (cada pago usa su propia clave de idempotencia).
- **Textos:** `src/shared/connection/ConnectionBanner.jsx` y `api/compra.js`.

### Service worker (PWA)

`vite.config.js` genera `dist/sw.js` desde `src/pwa/sw.template.js` en cada build, con la lista de archivos de la web y una versión nueva (así se reemplaza la copia guardada al publicar).

- **Páginas:** primero la red; si Vercel no responde o no devuelve la web (por ejemplo, la página de "proyecto pausado"), se usa la copia guardada.
- **Archivos de la web** (JS, CSS, íconos): se guardan al instalar.
- **`/api/*` nunca se guarda:** viajes, compras y tokens siempre van a la red.
- Solo se registra en el build publicado, no con `npm run dev`.
- **Limitación:** funciona para quien ya visitó la web al menos una vez desde ese navegador. Una primera visita con Vercel caído no puede cargar nada.

La web también es instalable (`public/manifest.webmanifest`): en el celular, "Agregar a pantalla de inicio".

## Rutas y próximas salidas

El backend no tiene un endpoint que liste las rutas, así que las rutas que opera la empresa están en `src/features/travel/services/catalog.js` (`OPERATED_ROUTES`). La web consulta (vía `/api/disponibilidad`) la disponibilidad de cada una para los próximos `UPCOMING_DAYS` días (por defecto 7) y calcula precio desde, cantidad de salidas y próxima salida. El resultado se guarda en memoria 2 minutos.

**Para agregar una ruta**, súmela a `OPERATED_ROUTES` con su origen, destino y duración.

## Conexión con el backend

```
Navegador ──▶ /api/* (funciones de Vercel) ──▶ backend en la VPS
                  │
                  ├─ guarda la cuenta de servicio (nunca llega al navegador)
                  ├─ solo expone las operaciones de compra (nada de /admin)
                  ├─ quita de las respuestas los ids de reservas ajenas
                  ├─ firma un token de compra por asiento retenido
                  └─ limita retenciones y consultas de DNI por IP
```

Hoy el backend exige un token con rol `VENTAS` para consultar viajes, reservar, pagar y emitir pasajes: no tiene endpoints públicos. Las funciones de `api/` hacen ese papel (`api/_lib/backend.js`):

1. Inician sesión con `API_USUARIO` / `API_PASSWORD` (`POST /api/v1/auth/login`), guardan el JWT en memoria, lo renuevan antes de que venza y reintentan una vez si el backend responde 401.
2. Al **retener** un asiento devuelven un **token de compra** firmado con `PURCHASE_TOKEN_SECRET` (HMAC-SHA256, válido 60 minutos) que contiene solo esa reserva. Liberar, cambiar el pasajero, pagar, emitir y consultar DNI **exigen ese token** y actúan únicamente sobre su reserva: un cliente no puede tocar reservas ajenas.
3. El token de la pasarela lo decide el servidor (`PAYMENT_TOKEN_PASARELA`, por defecto el simulador del backend), no el navegador.

| Función | Método | Uso |
|---|---|---|
| `/api/disponibilidad?origen&destino&fecha` | GET | Salidas de una ruta y fecha |
| `/api/asientos?idViaje` | GET | Mapa de asientos con precios |
| `/api/compra` | POST | `{ accion: retener \| liberar \| pasajero \| pagar \| emitir, ... }` |
| `/api/dni` | POST | `{ dni, token }` → nombres y apellidos |
| `/api/ping` | GET | ¿Responde el servidor de la web? (no toca el backend) |
| `/api/estado` | GET | `{ backend, servicios: { busqueda, reservas, pagos, pasajes } }`, sin caché de Vercel (3 s en memoria) |
| `/api/tiempo-real` | GET | Token para el WebSocket de asientos (solo con `REALTIME_VENTAS_TOKEN=true`, ver "Tiempo real") |

Como las llamadas al backend salen del servidor (no del navegador), el backend **no** necesita el dominio de Vercel en `CORS_ALLOWED_ORIGINS`.

## Despliegue en Vercel

1. En [vercel.com](https://vercel.com) → **Add New… → Project** → importe este repositorio.
2. Vercel detecta Vite y usa `vercel.json`: build `npm run build`, salida `dist`, y redirección de las páginas a `index.html` (para que `/destinos` no dé 404 al recargar).
3. En **Environment Variables** agregue `API_BASE_URL`, `API_USUARIO`, `API_PASSWORD`, `PURCHASE_TOKEN_SECRET` y, si tiene, `DNI_API_TOKEN` / `DNI_API_KEY`. Para el tiempo real, `REALTIME_VENTAS_TOKEN=true` (ver advertencia).
4. **Deploy.** Cada push a `main` vuelve a desplegar; cada PR genera una vista previa.

**Limitaciones actuales** (dependen del backend, no de la web):

- El backend aprueba los pagos con su simulador: no hay cobro real hasta integrar Culqi.
- El backend acepta la contraseña de demostración de `ventas`, visible en la consola de operaciones. Conviene definir `AUTH_USERS_JSON` en la VPS con contraseñas propias y actualizar `API_PASSWORD` en Vercel.
- Los límites por IP viven en la memoria de cada instancia de Vercel: frenan abusos simples, no ataques distribuidos. Para más protección, active el firewall de Vercel o use Vercel KV.

## Estructura

```text
api/                            funciones de servidor (Vercel)
  _lib/backend.js               cuenta de servicio, tokens de compra, límites por IP
  disponibilidad.js · asientos.js · compra.js · dni.js · tiempo-real.js · ping.js · estado.js
vercel.json                     build, salida y redirección de páginas
src/
  main.jsx                      punto de entrada
  app/App.jsx                   rutas y scroll entre páginas
  pages/                        una página por opción del menú, resultados y compra
  features/
    landing/components/         secciones de la portada (hero, rutas, servicios, preguntas frecuentes)
    travel/                     buscador, próximas salidas, servicio de viajes y rutas operadas (catalog.js)
    purchase/                   compra: hook usePurchase, mapa de asientos, pasos, pago, DNI
  shared/
    api/http.js                 cliente HTTP hacia /api/*
    ui/                         cabecera, pie, logo y encabezado de página
    contact.js                  teléfonos, correo y agencias
    format.js                   moneda y fechas en es-PE
  pwa/                          service worker (plantilla) y su registro
  shared/connection/            estado de la conexión y franja de avisos
  styles.css                    Tailwind + paleta de la marca
```

## Pendientes

- Datos de contacto y agencias reales en `src/shared/contact.js` (hoy son de ejemplo) y preguntas frecuentes en `src/features/landing/components/Faq.jsx`.
- Contenido de términos y condiciones, privacidad y Libro de Reclamaciones.
- Endpoints públicos en el backend, para que la web no dependa de una cuenta de ventas.
- Socket de asientos de solo lectura sin token en el backend, para quitar el token de ventas del tiempo real.
- Pago con tarjeta (Culqi) y envío del pasaje por correo.
