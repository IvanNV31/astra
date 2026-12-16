# PWA de Astra · AST-055

## Qué se instala

- `public/manifest.webmanifest`: nombre, `start_url` `/#inicio`, `display: standalone`, colores del tema claro e iconos 192/512 (`any`) y 512 `maskable`, más `apple-touch-icon` para iOS.
- `scripts/build-sw.mjs` se ejecuta tras `next build` y genera `out/sw.js` desde `scripts/sw-template.js`. La versión es un hash del shell exportado: cada despliegue con cambios crea `astra-shell-<versión>` y, al activarse, borra las cachés `astra-*` anteriores.
- El registro solo ocurre en el build de producción y en contexto seguro (HTTPS o `127.0.0.1`/`localhost`).

## Qué se cachea y qué no

| Recurso | Estrategia |
|---|---|
| `/` (shell HTML), manifest, logo e iconos | Precaché versionada. La navegación va primero a la red y usa el shell guardado si no hay conexión |
| `/_next/static/**` (JS, CSS, fuentes con hash) | Precaché y caché-primero; los nuevos se guardan tras una respuesta correcta del mismo origen |
| Supabase (Auth, REST, Realtime, Edge Functions) | Nunca se intercepta ni se guarda |
| TMDB/AniList (pósters) y cualquier otro origen | Nunca se intercepta ni se guarda |
| Peticiones con `Authorization` o métodos distintos de GET | Nunca se interceptan |

El service worker solo conoce archivos públicos del build. La caché de aplicación es independiente: conserva metadatos públicos y la última colección confirmada bajo el ID de cuenta, después de verificar identidad. Se limpia al salir/caducar sesión y no persiste escrituras optimistas pendientes. No convierte las operaciones del servidor en escrituras offline.

## Actualización

Una versión nueva se descarga en segundo plano (al cargar y al volver a la pestaña) y queda en espera. Astra muestra «Hay una versión nueva de Astra · Actualizar». Al aceptar, el worker nuevo se activa (`SKIP_WAITING`), toma el control y la página se recarga una sola vez. La primera instalación no recarga ni interrumpe.

## Avisos push

El worker recibe eventos push y abre el destino al tocar el aviso, en navegador compatible y con permiso. Las claves VAPID privadas y el secreto del programador permanecen en backend; solo VAPID pública llega al cliente. [Operación](../supabase/README.md). El centro de avisos de Inicio funciona sin activar push. Recibir un evento físico requiere su comprobación propia.

## Sin conexión

El aviso «Sin conexión» aparece mientras el navegador esté sin red. Sin conexión solo se abre la interfaz guardada. Requieren conexión:

- Iniciar sesión, registrarse y restaurar o renovar la sesión.
- Buscar y descubrir en el catálogo, y abrir fichas.
- Puntuar, Por ver, Favoritas, Viendo y seguimiento.
- Crear, editar y compartir listas, invitaciones y comparación en vivo.
- Recomendaciones y calendario de estrenos.

No hay cola de escrituras sin conexión: nada se guarda hasta recuperar la red.

## Guía de instalación (SYS-02)

Opciones › «Instalar la app»: si el navegador ofrece su diálogo (`beforeinstallprompt`), Astra muestra «Instalar Astra». Siempre muestra pasos manuales para iPhone/iPad (Safari › Compartir › Añadir a pantalla de inicio), Android (Chrome › ⋮ › Instalar aplicación) y escritorio (icono de instalar de Chrome/Edge; Safari › Añadir al Dock). En modo instalado (`display-mode: standalone`) indica que Astra ya está instalada.

## Validación

- `npm test`: controlador PWA (plataforma, conexión, prompt, actualización con consentimiento) y service worker ejecutado en un entorno simulado (precaché, limpieza de versiones, navegación sin red, exclusión de peticiones privadas y de otros orígenes).
- `tests/auth/pwa.spec.ts` (Chromium, build exportado en `127.0.0.1`): manifest e iconos, registro y control, contenido de la caché sin URLs de Supabase, recarga sin conexión, actualización a una versión nueva tras aceptar y guía de instalación.
- El 16 de diciembre, revisión 44819b1, se revalidaron en Vercel HTTPS, registro/activación del worker, `sw.js: no-store`, manifest/iconos y recarga real del shell offline. [Evidencia pública](deployment.md). La instalación y actualización en un dispositivo físico conservan su comprobación propia en la matriz de aceptación; el cierre de issues anteriores no se usa como evidencia física.
