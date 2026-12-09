# Modelo de datos · AST-006

Esquema implementado en `supabase/migrations/20261201000100_astra_schema.sql` y políticas en `20261201000200_astra_rls.sql`. Se verificó en Postgres local y se aplicó el 2 de diciembre de 2026 a `fwsbpmswvlgvqaccfisc` (Astra-Proyecto-Final), donde pasaron las 94 comprobaciones de restricciones y RLS. Evidencia: `docs/qa/ast-006-supabase.md`. Los tipos del esquema se generan en `lib/database.types.ts`.

| Entidad | Datos / relaciones principales |
|---|---|
| profiles | `id` de Auth, `username` único en minúsculas (3–20), `display_name` (1–40), `avatar_path` opcional |
| titles | UUID interno; clave única `(provider, media_type, external_id)`; `rating_mode`, nombre y metadatos JSON |
| title_seasons | UUID, título, proveedor/ID externo y número opcional; FK compuesta `(title_id, id)` |
| catalog_cache | PK `(provider, cache_key, language)`, payload y expiración indexada; solo backend |
| ratings | UUID, usuario/título/temporada, `score` 1–5 en pasos exactos de 0,5; clave única con NULLS NOT DISTINCT |
| collection_states | PK usuario/título; `in_watchlist` e `is_following` independientes |
| favorites | Par usuario/título único |
| lists | UUID, propietario, nombre (1–50), descripción (0–160), fechas; portada visual pendiente |
| list_items | PK lista/título, posición no negativa y fecha |
| list_members | PK lista/usuario, rol `editor`/`viewer`, estado `invited`/`active`; propietario representado solo en `lists` |
| recommendation_cache | PK usuario/firma SHA-256, payload y expiración indexada; lectura propia no caducada, escritura backend |

TMDB tiene espacios de IDs separados para películas y series: no basta con `(provider, external_id)`. AniList usa `media_type = anime`, con `rating_mode = title` para películas y `season` para series verificadas. El catálogo y las temporadas solo admiten escritura desde backend. El contrato de correspondencia de temporadas se concreta en #17: esta migración no inventa temporadas ni descarga datos de proveedores.

Las notas de película y de temporada tienen restricciones distintas. La FK compuesta impide puntuar una temporada de otro título; un trigger exige presencia/ausencia de temporada según `rating_mode`. La identidad de catálogo y su unidad de puntuación son inmutables. `score` es numeric sin redondeo previo: un valor como 4,49 se rechaza en vez de convertirse en 4,5. Los promedios se derivarán de notas existentes en #19, sin guardar cero como ausencia de nota.

Un trigger crea el perfil dentro de la transacción de registro de Auth, normalizando `username` de sus metadatos. Un nombre inválido o repetido revierte también la creación de cuenta. Sin metadatos, usa un identificador válido basado en UUID; la edición del perfil se integra en #31. Las cuentas previas a la migración necesitan conciliación antes del despliegue.

El calendario se deriva de `collection_states` y metadatos de emisiones del catálogo con caché. No necesita tablas de planes, salas, chats, feed ni suscripciones push.

## Acceso

Las once tablas tienen RLS y permisos explícitos. Datos personales: solo propietario. Listas: propietario o miembro activo, con escritura por rol. Un invitado solo puede leer su propia invitación, aceptarla sin cambiar rol o rechazarla eliminándola. El propietario gestiona invitaciones, pero no acepta en nombre del destinatario. El límite de cinco incluye al propietario; actualizar/bloquear la fila de lista evita superar ese máximo con aceptaciones simultáneas, incluso en REPEATABLE READ.

No hay lectura general de perfiles ni notas ajenas. La invitación por @usuario y la comparación acotada a participantes/títulos de la lista se implementarán en #28 y #29. Tampoco se implementan en este issue las operaciones de UI, los promedios, la sincronización de Por ver al puntuar ni el catálogo HTTP: sus issues conservan esos criterios.

`npm run db:test` cubre restricciones y roles reales de Postgres con identidades de prueba; `db:test:concurrency` comprueba el máximo con dos conexiones simultáneas. Los fixtures se revierten o se eliminan al terminar. La cobertura de producto se amplía en #20. Instrucciones de entorno y despliegue: `supabase/README.md`.

## AST-023/024/028 · Selección e invitaciones

La migración `20261206000100_shared_lists.sql` añade `create_personal_list` (lista y títulos iniciales atómicos bajo RLS), `set_list_item` (selección explícita idempotente para propietario/editor), `invite_to_list` (handle exacto, solo propietario) y `get_list_access` (invitaciones propias y miembros de listas propias). No cambia el modelo de tablas ni abre perfiles. Las invitaciones exponen solamente nombre de lista, handle del propietario y rol ofrecido; no sus títulos. El máximo de cinco participantes activos conserva el bloqueo de `membership_guard`. Pruebas y límites: `docs/qa/ast-028-listas-compartidas.md`.

## AST-025/029/031/035 · Comparación y edición de perfil

`get_list_detail` devuelve propietario, rol, participantes activos y opiniones acotadas a la lista. Promedia primero las temporadas de cada persona y después a las personas con nota; diferencia máxima–mínima, sin convertir ausencias en cero. `list_updates` contiene únicamente `list_id` y un contador; es la tabla publicada en Realtime, con RLS por acceso a lista. `ratings` permanece sin publicar.

El bucket privado `avatars` limita MIME y tamaño a PNG/JPEG/WebP, 2 MiB, y restringe sus operaciones al prefijo de cuenta. `update_own_profile` normaliza y valida nombre/usuario y referencia de archivo. El trigger de avatar protege también escrituras directas. Las dos migraciones del 7 de diciembre y su validación están documentadas en `docs/qa/ast-025-029-031-035-semana2.md`.
