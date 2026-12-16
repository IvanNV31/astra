# Arquitectura final de entrega · AST-056

Referencia: `b70448dbb4d41e1c2c055f671920f567ad7ff8f5` publicada el **16 de diciembre de 2026**. Next.js 16, React 19 y TypeScript generan un export estático. Vercel aloja el frontend; Supabase aporta Auth, Postgres/PostgREST, RLS, Storage, Realtime y funciones Deno. No hay servidor Next de aplicación ni SSR en Vercel.

## Original y final

El [diagrama original enviado al profesor](../docs/diagrams/architecture-original.png) planteaba React + Vite, Supabase, TMDB/AniList/LLM y Vercel. La entrega utiliza Next.js + React/TypeScript y mantiene esa separación. Storage aloja ahora **avatares y portadas privadas de listas**. Episodios, avisos, ES/EN y preferencias se añadieron durante AST-058.

```mermaid
flowchart LR
  USER["Usuario móvil / escritorio"] --> WEB
  subgraph VERCEL["Vercel: astra-entrega"]
    WEB["Next.js estático: React + TypeScript"]
    SW["Service Worker + Manifest"]
    VERSION["release.json: SHA y CI"]
    WEB --- SW
    WEB --- VERSION
  end
  subgraph SUPABASE["Supabase: Astra-Proyecto-Final"]
    AUTH["Auth: código de correo, sesión y recovery"]
    REST["PostgREST / RPC: JWT + RLS"]
    DB["Postgres: catálogo y datos personales"]
    STORE["Storage privado: avatars + list-covers"]
    RT["Realtime: invalidación list_updates"]
    CAT["Edge catalog: búsqueda, fichas y calendario"]
    REC["Edge IA: historial y afinidad"]
    SHARED["Handler compartido: catálogo, caché y cuotas"]
    PUSH["Edge notifications: secreto de servidor"]
    AUTH --- DB
    REST --> DB
    STORE --> DB
    DB --> RT
    CAT --> SHARED
    REC --> SHARED
    REC --> DB
    SHARED --> DB
    PUSH --> DB
  end
  WEB --> AUTH
  WEB --> REST
  WEB --> STORE
  WEB --> CAT
  WEB --> REC
  RT --> WEB
  SHARED --> TMDB["TMDB REST: películas, series y anime"]
  SHARED --> ANILIST["AniList: reserva y fichas previas"]
  REC --> GEMINI["Gemini API: salida estructurada"]
  AUTH --> MAIL["SMTP: códigos de correo"]
  SCHEDULER["Programador autorizado"] --> PUSH
  PUSH --> TRANSPORT["Servicios Web Push"]
  TRANSPORT --> SW
```

[Abrir arquitectura final en SVG](../docs/diagrams/architecture.svg). [Diagrama completo con el estilo del original](../docs/diagrams/architecture-high-level.svg). Las flechas muestran dependencias lógicas; el handler compartido se ejecuta dentro del runtime de catálogo/recomendaciones, no en un microservicio separado.

## Frontend, datos y cachés

`AuthController` verifica `getUser` y el perfil antes de abrir la colección. Los controladores descartan respuestas de cuentas anteriores, fijan el JWT de cada operación y revalidan tras cambios de datos, foco o conexión. Las escrituras optimistas están en cola por fila; el aviso de éxito llega después de confirmar la última escritura. Un fallo mantiene error/reintento y consulta de conciliación.

El catálogo público puede reutilizar metadatos locales; la última colección confirmada se guarda bajo la clave de la cuenta, sin escrituras pendientes, y se limpia al salir/caducar la sesión. Estas cachés de aplicación son distintas de la caché del service worker. Idioma, apariencia y accesibilidad son preferencias del dispositivo.

Antes de subir, el navegador intenta reducir avatares a 512 px y portadas a 1200 px, sin ampliar, en WebP (JPEG de reserva); conserva el original si no puede reducirlo. La entrada sigue limitada a PNG/JPEG/WebP y 2 MiB. Las URLs firmadas duran 24 horas y se reutilizan por cuenta en memoria y almacenamiento local hasta una hora antes de vencer (hasta 200 firmas persistidas). Se limpia la caché al cambiar/cerrar la sesión. Una URL ya emitida puede seguir siendo válida hasta caducar después de revocar el acceso; la ruta almacenada en DB sigue siendo privada.

La ficha de escritorio ocupa la pantalla completa, con banner a todo el ancho y temporadas en lista vertical. La navegación conserva el foco si la persona ya lo movió durante el cambio de pantalla; la hoja móvil mantiene su recorrido de valoración.

## Backend y autorización

Hay quince tablas públicas con RLS y auxiliares privados fuera de la Data API. RPCs e identidades de catálogo impiden puntuar unidades ajenas o leer listas sin acceso. `get_list_detail` usa la media exacta de episodios cuando existe; recomendaciones todavía consume la proyección de notas de temporada en `ratings`.

Los buckets `avatars` y `list-covers` son privados, con tipos/tamaño limitados y URLs firmadas de 24 horas. Avatar: carpeta de cuenta. Portada: carpeta de lista, escritura del propietario y lectura de participantes activos. Realtime publica únicamente ID/contador de invalidación; el cliente vuelve a leer bajo autorización. [Modelo](data-model.md), [API](api.md), [reglas](business-rules.md).

## Catálogo, IA y calendario

El anime se busca primero en TMDB, como una ficha con temporadas y episodios. Solo una primera página de búsqueda anime vacía activa la búsqueda de reserva en AniList; un error o Descubrir no activa esa reserva. Las fichas AniList existentes conservan sus identidades y notas, sin migración ni fusión automática.

`catalog` y `recommendations` verifican JWT e identidad en servidor. El catálogo normaliza TMDB/AniList por proveedor/tipo/ID, aplica TTL y cuotas compartidas y registra las unidades reales de puntuación. Calendario combina `catalog: schedule` con seguimientos privados; convierte instantes a hora local y conserva fechas sin hora.

Recomendaciones exige tres títulos puntuados, lee historial bajo JWT/RLS, excluye puntuados y valida identidades/referencias de Gemini. No envía correo, nombre, @usuario ni ID de cuenta al LLM. Falta de clave o cuota devuelve afinidad identificada; otros fallos mantienen error. Las explicaciones son transitorias y `no-store`; `recommendation_cache` existe pero no participa en este runtime.

Gemini se conecta por HTTPS desde una Edge Function. MCP corresponde a herramientas del entorno de desarrollo; Astra no incorpora un servidor MCP propio.

## Avisos y PWA

El centro de avisos no depende del permiso push. `notifications` es una función distinta: no verifica JWT de usuario, sino `x-astra-cron`. Lee candidatos como backend, deduplica por dispositivo/evento, retira endpoints caducados y permite reintentar fallos. Requiere VAPID y un programador autorizado. Su estado ACTIVE no acredita recepción física ni programación efectiva.

El worker cachea solo recursos públicos del build, excluye Supabase y escrituras y espera consentimiento para actualizar. Maneja eventos push/clic en navegador compatible. HTTPS y shell offline se verificaron el 16; instalación/actualización física tienen validación propia. [PWA](../docs/pwa.md).

## Desarrollo, CI y publicación

```mermaid
flowchart LR
  IVAN["Iván: alcance, feedback y autorización"] --> AGENTS["Claude Code y Codex por fases"]
  AGENTS --> GIT["GitHub: issues, ramas, commits y PR"]
  GIT --> CI["Actions: validate y database"]
  CI --> GATE["quality-gate"]
  GATE --> DEPLOY["Publicación deliberada en Vercel"]
```

No se ejecutó un equipo de subagentes en paralelo por esta revisión. Las instrucciones markdown/skills complementan los roles y herramientas. [Modalidad de trabajo y MCP](../docs/ai-workflow.md).

[Abrir ciclo de desarrollo en SVG](../docs/diagrams/architecture-development.svg).

| Entorno | Estado de referencia |
|---|---|
| Local/CI | Node 24, Supabase CLI 3.5.0, Postgres 17, Docker y Mailpit; proveedores controlados según prueba |
| Producción | Vercel astra-entrega y Supabase fwsbpmswvlgvqaccfisc; catorce migraciones; catalog v9, recommendations v3, notifications v1 |

Publicar exige checkout limpio, main actual y los tres checks del SHA exacto. Solo configuración Supabase publicable y VAPID pública llegan al navegador; secretos permanecen en servidor. El [CI de b70448d](https://github.com/IvanNV31/astra/actions/runs/49904367368) y el smoke HTTPS/PWA acreditan esa publicación. Recuperar frontend no revierte DB. [Operación](../docs/deployment.md), [aceptación](acceptance-criteria.md).
