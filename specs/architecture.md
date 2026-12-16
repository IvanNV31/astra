# Arquitectura final de entrega · AST-056

Referencia: `44819b1d3431047aff2debd0fef4aa1f48f35f42` publicada el **16 de diciembre de 2026**. Next.js 16, React 19 y TypeScript generan un export estático. Vercel aloja el frontend; Supabase aporta Auth, Postgres/PostgREST, RLS, Storage, Realtime y funciones Deno. No hay servidor Next de aplicación ni SSR en Vercel.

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
    DB["Postgres: colección, episodios, listas y suscripciones"]
    STORE["Storage privado: avatars + list-covers"]
    RT["Realtime: invalidación list_updates"]
    CAT["Edge catalog: búsqueda, fichas y calendario"]
    REC["Edge recommendations: historial y afinidad"]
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
  SHARED --> TMDB["TMDB REST"]
  SHARED --> ANILIST["AniList GraphQL"]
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

## Backend y autorización

Hay quince tablas públicas con RLS y auxiliares privados fuera de la Data API. RPCs e identidades de catálogo impiden puntuar unidades ajenas o leer listas sin acceso. `get_list_detail` usa la media exacta de episodios cuando existe; recomendaciones todavía consume la proyección de notas de temporada en `ratings`.

Los buckets `avatars` y `list-covers` son privados, con tipos/tamaño limitados y URLs firmadas de una hora. Avatar: carpeta de cuenta. Portada: carpeta de lista, escritura del propietario y lectura de participantes activos. Realtime publica únicamente ID/contador de invalidación; el cliente vuelve a leer bajo autorización. [Modelo](data-model.md), [API](api.md), [reglas](business-rules.md).

## Catálogo, IA y calendario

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
| Producción | Vercel astra-entrega y Supabase fwsbpmswvlgvqaccfisc; trece migraciones; catalog v7, recommendations v2, notifications v1 |

Publicar exige checkout limpio, main actual y los tres checks del SHA exacto. Solo configuración Supabase publicable y VAPID pública llegan al navegador; secretos permanecen en servidor. El [CI de 44819b1](https://github.com/IvanNV31/astra/actions/runs/49727281833) y el smoke HTTPS/PWA acreditan esa publicación. Recuperar frontend no revierte DB. [Operación](../docs/deployment.md), [aceptación](acceptance-criteria.md).
