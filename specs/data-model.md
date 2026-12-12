# Modelo de datos de entrega · AST-056

Esquema versionado en diez [migraciones](../supabase/migrations/) y tipos en [lib/database.types.ts](../lib/database.types.ts). El historial remoto se verificó al día el 11 de diciembre de 2026 en `fwsbpmswvlgvqaccfisc`. Las migraciones son la fuente de verdad de restricciones, privilegios y políticas.

## Tablas de Astra

| Tabla | Claves, datos y relaciones | Acceso y uso actual |
|---|---|---|
| `public.profiles` | PK/FK `id → auth.users`; username único normalizado, display_name, avatar_path | Lectura/actualización propia; RPCs acotadas para contexto de listas |
| `public.titles` | UUID; único `(provider, media_type, external_id)`; rating_mode y metadata JSON | Lectura de catálogo; escritura solo backend |
| `public.title_seasons` | UUID, title_id, provider/external_id, número opcional | Unidades reales de puntuación; escritura backend |
| `public.catalog_cache` | PK proveedor/cache_key/idioma; payload y expires_at | Solo backend; respuestas públicas de catálogo/schedule |
| `public.ratings` | UUID; user/title/season; score numeric; único NULLS NOT DISTINCT | Notas propias bajo RLS; comparación autorizada por RPC |
| `public.collection_states` | PK usuario/título; in_watchlist, is_following | Estado propio; seguimiento alimenta Viendo/Calendario |
| `public.favorites` | PK usuario/título | Marca propia independiente |
| `public.lists` | UUID, owner_id, nombre 1–50, descripción 0–160 y fechas | Propietario administra metadatos y acceso |
| `public.list_members` | PK lista/usuario; role viewer/editor; status invited/active | Invitación y membresía; el propietario se representa en lists |
| `public.list_items` | PK lista/título, posición no negativa y fecha | Propietario/editor modifican; miembros activos consultan |
| `public.list_updates` | PK/FK lista, contador version | Invalidación Realtime con RLS por acceso a lista |
| `public.recommendation_cache` | PK usuario/firma SHA-256, payload y expires_at | Reservada; el flujo actual de recomendaciones no la lee/escribe |
| `private.catalog_limits` | bucket, window_start, hits, blocked_until | Cuotas/backoff atómicos; acceso mediante helpers de servidor |
| `private.personal_collection_locks` | PK usuario/título y versión | Serializa notas/Por ver ante concurrencia |

Las doce tablas públicas tienen RLS. `private` está fuera de la Data API; sus auxiliares tienen `search_path` vacío y privilegios explícitos.

## Relaciones

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : identifica
  PROFILES ||--o{ RATINGS : puntua
  PROFILES ||--o{ COLLECTION_STATES : sigue
  PROFILES ||--o{ FAVORITES : marca
  PROFILES ||--o{ LISTS : posee
  PROFILES ||--o{ LIST_MEMBERS : participa
  TITLES ||--o{ TITLE_SEASONS : contiene
  TITLES ||--o{ RATINGS : recibe
  TITLE_SEASONS o|--o{ RATINGS : unidad
  TITLES ||--o{ COLLECTION_STATES : estado
  TITLES ||--o{ FAVORITES : favorita
  LISTS ||--o{ LIST_MEMBERS : invita
  LISTS ||--o{ LIST_ITEMS : incluye
  TITLES ||--o{ LIST_ITEMS : aparece
  LISTS ||--o| LIST_UPDATES : invalida
```

[Abrir diagrama SVG](../docs/diagrams/data-model.svg).

Las cachés y los contadores de proveedor se mantienen separados de notas/membresías. Los eventos del calendario se derivan de catálogo y seguimiento; no hay tablas de planes, cron, feed o push.

## Integridad de catálogo y notas

TMDB separa namespaces de película y serie; la identidad incluye proveedor/tipo/ID externo. La identidad y unidad de puntuación del título son inmutables para evitar reinterpretar notas existentes.

Una FK compuesta `(title_id, season_id)` impide puntuar una temporada ajena. El trigger exige o prohíbe season_id según rating_mode. El numeric sin redondeo previo admite solo 1–5 en pasos de 0,5. La ausencia de nota es ausencia de fila, no score cero.

Películas se puntúan por título; series TMDB por temporada real. AniList MOVIE usa title; otras entradas se registran como una unidad de puntuación con ID real y sin temporada numerada inventada. Los promedios son derivados.

`set_personal_rating` y los triggers retiran de Por ver al puntuar. Los bloqueos de colección impiden que escrituras concurrentes reconstruyan una combinación inválida. Favoritas y seguimiento siguen siendo independientes.

## Perfiles, registro y avatar

Un trigger crea el perfil dentro de la transacción de alta Auth. Datos inválidos/username duplicado revierten también la cuenta; `username_available` solo devuelve disponibilidad y no sustituye la unicidad.

La confirmación por código de AST-054 utiliza los datos de Auth; no añade una tabla de códigos, una clave privilegiada de navegador ni una marca local de cuenta confirmada.

`avatars` es un bucket privado de Storage, PNG/JPEG/WebP y 2 MiB. Las rutas usan `<uid>/<uuid>.<ext>` y las políticas permiten leer/subir/borrar en el prefijo propio. El perfil referencia un objeto existente. La UI firma su URL durante 3600 segundos; no persiste esa URL temporal.

## Listas y exposición acotada

Propietario/editor/lector e invitado pendiente se resuelven en RLS y RPCs. El propietario cuenta para el máximo de cinco activos, sin duplicarse en list_members. Aceptaciones y cambios de membresía bloquean/actualizan la lista y mantienen el máximo bajo concurrencia.

`create_personal_list` crea lista y selección en una transacción. `set_list_item` es explícito e idempotente. `invite_to_list` resuelve un handle exacto sin abrir un directorio de perfiles. `get_list_access` devuelve invitaciones propias y miembros de listas propias.

`get_list_detail` verifica acceso y devuelve participantes activos y opiniones solo de títulos de la lista. Promedia primero por persona y luego entre personas con nota. Los invitados/exteriores quedan fuera.

`list_updates` publica ID y contador; cambios en notas/contenido/participantes invalidan la comparación. La lectura posterior sigue autorizada y ratings permanece fuera de la publicación Realtime.

## Migraciones y comprobación

| Versión | Cambio |
|---|---|
| 20261201000100 | Esquema inicial |
| 20261201000200 | RLS y límites de membresía |
| 20261203000100 | Registro/username disponible |
| 20261203000200 | Cuotas y backoff de catálogo |
| 20261204000100 | Registro de títulos y notas personales |
| 20261205000100 | Consistencia concurrente de Por ver |
| 20261206000100 | RPCs de listas compartidas |
| 20261207000100 | Comparación e invalidaciones Realtime |
| 20261207000200 | Edición propia de perfil y avatar privado |
| 20261208000100 | Cuotas de recomendaciones |

`db:test` verifica restricciones/RLS en transacciones, `db:test:concurrency` utiliza dos conexiones y `test:security` añade sesiones HTTP reales de roles distintos. CI regenera tipos y rechaza diferencias. [Operación local y remota](../supabase/README.md), [contratos](api.md), [aceptación alojada](acceptance-criteria.md).
