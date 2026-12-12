# Arquitectura de entrega · AST-056

Next.js 16/React 19 y TypeScript generan una aplicación estática. Vercel sirve el frontend y Supabase aloja Auth, Postgres/PostgREST, RLS, Storage, Realtime y las dos Edge Functions. El navegador consume las APIs de Supabase con su clave publicable y, para operaciones autenticadas, el JWT de la sesión.

## Componentes y límites

```mermaid
flowchart LR
  USER["Persona · móvil / escritorio"] --> WEB
  subgraph VERCEL["Vercel · astra-entrega"]
    WEB["Export estático Next.js · out"]
    SW["PWA · shell público versionado"]
    VERSION["release.json · SHA / CI"]
    WEB --- SW
    WEB --- VERSION
  end
  subgraph SUPABASE["Supabase · Astra-Proyecto-Final"]
    AUTH["Auth · correo / contraseña / confirmación"]
    REST["PostgREST · RLS / RPC"]
    DB["Postgres 17 · datos de Astra"]
    STORE["Storage · avatars privado"]
    RT["Realtime · list_updates"]
    CAT["Edge catalog"]
    REC["Edge recommendations"]
    SHARED["Handler de catálogo compartido"]
    CACHE["Caché pública y cuotas de servidor"]
    AUTH --- DB
    REST --> DB
    STORE --> DB
    DB --> RT
    CAT --> SHARED
    REC --> SHARED
    SHARED --> CACHE
    REC --> CACHE
  end
  WEB --> AUTH
  WEB -->|"JWT / datos propios"| REST
  WEB -->|"JWT / avatar propio"| STORE
  WEB -->|"JWT"| CAT
  WEB -->|"JWT"| REC
  RT -->|"Invalidación autorizada"| WEB
  SHARED --> TMDB["TMDB REST"]
  SHARED --> ANILIST["AniList GraphQL"]
  REC --> GEMINI["Gemini · texto estructurado"]
  AUTH --> MAIL["SMTP · confirmación de correo"]
```

Las flechas representan dependencias de datos, no servicios web adicionales de Astra. `recommendations` reutiliza el handler de catálogo dentro de su runtime, con la misma autenticación/caché/límites. No existe un servidor Next de aplicación, SSR, cron, cola de escrituras offline ni backend en Vercel.

[Abrir diagrama SVG](../docs/diagrams/architecture.svg).

## Frontend

`components/astra-app.tsx` administra acceso y proveedores de identidad/colección. `AuthController` verifica usuario/perfil y descarta respuestas de una cuenta anterior. El shell adaptable mantiene navegación por hash, carga, vacío, error y permisos.

Los controladores de `lib/` consultan y mutan datos personales, fijan el JWT original y cancelan resultados obsoletos. El proveedor de colección obtiene tablas paginadas bajo RLS; comparación y perfil usan RPCs acotadas. Preferencias visuales y estado del shell se conservan localmente por cuenta. La colección personal procede de Postgres.

AST-054 incorpora `#confirmar-correo` y `EmailConfirmation`: código recibido mediante Auth/Mailpit en pruebas, verificación real con `verifyOtp`, reenvío de registro y acceso desde otro navegador. El cambio de código y plantilla requiere publicación coordinada.

## Datos y autorización

Postgres contiene doce tablas públicas de Astra y tablas auxiliares privadas. Auth es la autoridad de identidad; no se confía solo en la sesión persistida o en valores de cuenta enviados por el cliente.

Las notas, colección y favoritos tienen RLS por propietario. Listas/participantes/contenido tienen roles de propietario, editor y lector; la invitación pendiente no concede lectura de la lista. Las RPCs de invitación y comparación revelan únicamente los datos necesarios en ese contexto. El máximo de cinco activos se serializa en servidor.

Realtime publica solo `list_updates`, con ID de lista y contador. El cliente vuelve a consultar `get_list_detail` bajo autorización después del evento y al reconectar. Las notas personales no se distribuyen por el canal.

El avatar se sube a un bucket privado y a un prefijo de cuenta, con MIME/tamaño limitados. El perfil almacena la ruta; el cliente obtiene una URL firmada de una hora. [Modelo de datos](data-model.md), [reglas](business-rules.md) y [API](api.md).

## Catálogo, recomendaciones y privacidad

`catalog` exige JWT de sesión y verificación adicional de Auth antes de usar privilegios. Normaliza TMDB/AniList por proveedor/tipo/ID, cachea solo catálogo y aplica cuotas/backoff compartidos en Postgres. El registro de título/temporadas es una operación del backend.

`recommendations` lee las notas con el JWT del usuario y RLS, promedia por título, excluye los ya puntuados y obtiene candidatos mediante el handler compartido. Envía a Gemini títulos/géneros/años/notas, con salida estructurada y comprobación de identidades/referencias. No envía correo, nombre, @usuario ni ID de cuenta. La UI informa del uso de Google en Free tier y de posibles errores de IA.

Se fija una llamada al modelo por generación, sin reintento automático. Al faltar clave o agotarse cuota se devuelve selección básica identificada; otros fallos se mantienen explícitos. Resultados/explicaciones viven en memoria y llevan `no-store`. La tabla histórica `recommendation_cache` permanece en el esquema y no participa en este flujo.

Calendario combina los seguimientos privados con `catalog: schedule`. Los instantes se convierten a zona local y las fechas sin hora mantienen el día del proveedor.

## PWA

El build genera `sw.js` con un hash del shell y sus recursos públicos. El worker excluye Supabase, otros orígenes, peticiones autenticadas y escrituras. Al activar una versión elimina las cachés antiguas de Astra; las actualizaciones esperan consentimiento.

HTTPS, worker y shell offline se comprobaron en Vercel. Instalar y actualizar en dispositivos físicos conserva su aceptación en #55/#58. [Comportamiento PWA](../docs/pwa.md).

## Entornos, CI y versión

| Entorno | Configuración y propósito |
|---|---|
| Local | Supabase CLI 3.5.0, Docker, Postgres 17 y Mailpit. Fixtures/cuentas de cada ejecución; scripts rechazan destino alojado |
| CI | Ubuntu 24.04, Node 24, migraciones desde cero; `validate` + `database` → `quality-gate` |
| Entrega | Vercel `astra-entrega`, export estático; Supabase `fwsbpmswvlgvqaccfisc`, diez migraciones; catalog v5 / recommendations v1 con JWT, verificado el 11 de diciembre |

Solo URL y clave publicable se incorporan al navegador. Secretos TMDB/Gemini y credenciales privilegiadas pertenecen a Supabase. La publicación deliberada exige checkout limpio, main remoto y CI del SHA exacto; sube exclusivamente Build Output v3. Se mantiene `sw.js: no-store` y `release.json` identifica el artefacto.

La versión pública observada antes de integrar #79/#80 el 12 de diciembre fue `134720b`. #79 y #80 se integraron con autorización de Iván. AST-054 añade el código de correo; la versión publicada vigente se identifica en release.json. El rollback de frontend usa un deployment validado y no revierte el backend. [Operación y recuperación](../docs/deployment.md).

La [matriz de aceptación](acceptance-criteria.md) identifica los recorridos alojados, proveedores y dispositivos pendientes; esta arquitectura describe la implementación y la configuración observada, sin declarar terminada toda la aceptación.
