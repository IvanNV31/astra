# Contrato de integración · AST-056

Cliente tipado: [lib/database.types.ts](../lib/database.types.ts). Backend alojado: `https://fwsbpmswvlgvqaccfisc.supabase.co`. Los cuerpos siguientes son ejemplos de contrato con identificadores ficticios, no respuestas acreditadas de producción.

## Transporte y autorización

El SDK Supabase utiliza `apikey` publicable y el JWT de acceso para PostgREST, Storage, Realtime y Edge Functions. El cliente no envía claves de proveedor ni de servicio. `catalog` y `recommendations` mantienen `verify_jwt: true` y verifican además la identidad en el handler.

Las tablas personales se consultan con la sesión propia y RLS. Los ejemplos `<uuid>` representan IDs de registros accesibles a esa sesión. El esquema `private` no se expone por REST.

## Auth y perfil inicial

| Método SDK | Entrada | Resultado |
|---|---|---|
| `auth.signUp` | email/password; metadata username/display_name | Cuenta pendiente de correo o sesión entregada por Auth; nunca confirma localmente |
| `auth.verifyOtp` | `{ email, token, type: "email" }` | AST-054: código de ocho dígitos, sesión real o error |
| `auth.resetPasswordForEmail` | email | Solicitud condicional de recuperación |
| `auth.verifyOtp` (recovery) | email, token, type recovery | Sesión separada solo en memoria para cambiar contraseña |
| `auth.updateUser` | password; sesión de recovery verificada | Cambia contraseña y vuelve al acceso |
| `auth.resend` | `{ type: "signup", email }` | Solicitud de otra confirmación, con límites de Auth |
| `auth.signInWithPassword` | email/password | Sesión; se verifica con getUser y perfil antes de mostrar la app |
| `auth.getSession` / `auth.getUser` | Sesión persistida / JWT | Restauración y verificación de identidad |
| `auth.signOut` | `{ scope: "local" }` | Revoca refresh local y limpia acceso/estado privado |
| RPC `username_available` | `{ candidate: "cine_usuario" }` | Booleano para anon/authenticated; no devuelve perfil ni reserva el handle |

Registro y confirmación permanecen activados. [Pantallas, plantilla, compatibilidad con enlaces antiguos y mensajes](../docs/auth.md).

## Catálogo

El anime se busca primero en TMDB, como una ficha con temporadas y episodios. Solo una primera página de búsqueda anime vacía activa la búsqueda de reserva en AniList; un error o Descubrir no activa esa reserva. Las fichas AniList existentes conservan sus identidades y notas, sin migración ni fusión automática.

**POST `/functions/v1/catalog`**, JSON, sesión obligatoria. Tipos en [catalog-contract.ts](../supabase/functions/_shared/catalog-contract.ts).

~~~json
{
  "provider": "tmdb",
  "mediaType": "movie",
  "language": "es-ES",
  "action": "search",
  "query": "Interestelar",
  "page": 1
}
~~~

| Campo/acción | Restricción y datos |
|---|---|
| provider/mediaType | tmdb con movie/series/anime; anilist con anime |
| language | es-ES o en-US según el selector ES/EN |
| search | query acotada, page; devuelve items/page/hasNextPage |
| discover | page; popularidad del proveedor con los filtros correspondientes |
| detail | id externo; devuelve item y, al registrar, registration con UUID/unidades de puntuación |
| schedule | id externo; devuelve id/status/events; no registra un título |
| season | TMDB/series o TMDB/anime, id externo y season; devuelve episodios de esa temporada para la hoja de valoración |

Las respuestas usan `{ data, meta }`. `meta` contiene provider, language, cache hit/miss y expiresAt. `CatalogTitle` conserva proveedor, externalId, mediaType, nombre, aliases, formato, metadatos, póster, géneros, nota de proveedor y temporadas. La nota del proveedor no es una nota personal de Astra.

~~~json
{
  "provider": "anilist",
  "mediaType": "anime",
  "language": "es-ES",
  "action": "schedule",
  "id": "123"
}
~~~

Un evento de schedule tiene `kind` (episode/release), `date`, `airingAt` (instante o null), `season`, `episode` y `name`. TMDB aporta episodios de última/próxima temporada o estreno disponible; AniList aporta emisiones en una ventana acotada. Calendario combina el resultado con `collection_states.is_following` propio.

TTL: detalle 6 h; schedule 3 h; descubrimiento 30 min; búsqueda 15 min; listas vacías 5 min. La caché separa proveedor/tipo/ID o consulta/página/idioma. Sesión, cuotas y backoff se verifican incluso al leer caché. [Contrato detallado, normalización y límites](../docs/catalog.md).

## Datos personales y listas

REST: `/rest/v1/<tabla>`; RPC: **POST `/rest/v1/rpc/<función>`**. El SDK utiliza los métodos equivalentes. Todas estas operaciones de usuario requieren sesión y aplican RLS/permisos.

| Recurso / RPC | Entrada principal | Resultado / permisos |
|---|---|---|
| profiles | select propio | id/username/display_name/avatar_path |
| ratings | select propio | Notas y unidades de la cuenta |
| `set_personal_rating` | p_title; p_season opcional; p_score o null | Guarda/quita nota propia; valida temporada y pasos de 0,5 |
| `set_episode_rating` | p_title, p_season, p_episode y p_score o null | Nota propia de episodio y proyección de temporada atómica |
| episode_ratings | select/delete propios | Notas por episodio autorizadas |
| `save_push_subscription` | p_endpoint, p_p256dh, p_auth, p_language, p_time_zone, p_premieres, p_episodes, p_lists | Alta/reasignación del endpoint a la cuenta actual |
| push_subscriptions | select columnas no sensibles / delete propios | Preferencias y baja de dispositivos de la cuenta |
| favorites | upsert/delete usuario/título | Marca propia idempotente |
| collection_states | insert/update in_watchlist/is_following propios | Por ver/seguimiento; evita Por ver si ya tiene nota |
| lists | select/insert/update/delete | Propietario administra metadatos; miembros activos leen |
| list_items | select autorizado | Contenido de listas accesibles |
| `create_personal_list` | p_id, p_name, p_description, p_titles[] | Lista y selección inicial atómicas; propietario de la sesión |
| `set_list_item` | p_list, p_title, p_selected | Añadir/quitar explícito; propietario/editor |
| `invite_to_list` | p_list, p_username, p_role viewer/editor | Solo propietario; invitación por handle exacto |
| `get_list_access` | sin parámetros | invitations propias y members de listas propias |
| list_members | update status active propio / delete invitación o membresía / cambio de role por propietario | Aceptación sin elevar rol; rechazo/salida/revocación según RLS; máximo cinco |
| `get_list_detail` | p_list | Participantes, títulos, opiniones y agregados si hay acceso |
| `update_own_profile` | p_name, p_username; p_avatar opcional; p_change_avatar boolean | Solo perfil propio; unicidad y objeto privado válido |

~~~json
{
  "p_title": "<uuid>",
  "p_season": "<uuid>",
  "p_score": 4.5
}
~~~

Para nota por título se omite p_season; para quitar una nota se envía p_score null o se omite. No se utiliza cero como eliminación.

`get_list_detail` devuelve:

~~~json
{
  "list": { "id": "<uuid>", "owner_id": "<uuid>", "name": "Ciencia ficción", "description": "", "cover_path": null },
  "role": "viewer",
  "participants": [{ "id": "<uuid>", "name": "Participante", "username": "cine_usuario", "role": "owner" }],
  "titles": []
}
~~~

Cada título contiene id/item/opinions/average/difference/rated_count. Opinions incluye user_id/score, con null si falta nota. Los participantes activos contribuyen con un promedio personal por título. Se usa la media exacta de episodios cuando existe, y luego el promedio de temporadas de cada persona. Sin notas, average/difference son null; con una, la UI indica falta de comparación. La consulta no abre notas generales ni invitados pendientes.

Errores SQL relevantes: `42501` sin acceso; `23505` conflicto de unicidad; `22023` datos inválidos. La UI utiliza mensajes propios y conserva el estado confirmado después de un fallo.

## Storage y Realtime

Antes de subir, el navegador intenta reducir avatares a 512 px y portadas a 1200 px, sin ampliar, en WebP (JPEG de reserva); conserva el original si no puede reducirlo. La entrada sigue limitada a PNG/JPEG/WebP y 2 MiB. Las URLs firmadas duran 24 horas y se reutilizan por cuenta en memoria y almacenamiento local hasta una hora antes de vencer (hasta 200 firmas persistidas). Se limpia la caché al cambiar/cerrar la sesión. Una URL ya emitida puede seguir siendo válida hasta caducar después de revocar el acceso; la ruta almacenada en DB sigue siendo privada.

Bucket `avatars` privado: PNG/JPEG/WebP, 2 MiB, ruta `<uid>/<uuid>.<ext>`. Subida con `upsert: false`, lectura propia con URL firmada de 24 horas y borrado propio. `update_own_profile` guarda la ruta, no la URL temporal; p_change_avatar false conserva la referencia y true con p_avatar null la retira.

Bucket `list-covers` privado: los mismos tipos/tamaño, ruta `<list_id>/<uuid>.<ext>`, subida sin sobrescribir. Propietario sube/borra; miembros activos leen. El cliente actualiza `lists.cover_path` con la sesión del propietario. Un trigger valida objeto existente y carpeta propia. null retira la foto; después se intenta borrar el objeto anterior. Las URLs firmadas duran 24 horas, con reutilización por cuenta en memoria/almacenamiento local hasta una hora antes de caducar. La caché se elimina al salir o cambiar de cuenta; una URL ya emitida sigue vigente hasta su caducidad.

Realtime suscribe `public.list_updates` filtrando por list_id. El evento lleva un contador de invalidación y provoca `get_list_detail` autorizado. El cliente concilia al suscribir/reconectar y retira el canal al salir. ratings no está publicada.

## Recomendaciones

**POST `/functions/v1/recommendations`**, JWT y JSON `{ "selection": 1 }`. selection admite enteros 1–5; Otra selección cambia página de candidatos. El servidor rechaza notas, prompts, modelos, cuentas, claves y candidatos proporcionados por el cliente.

~~~json
{
  "data": {
    "status": "empty",
    "mode": "basic",
    "fallbackReason": "quota_exhausted",
    "items": []
  }
}
~~~

Cada recomendación contiene `item: CatalogTitle`, explicación y `basedOn: [{ name, score }]`. El cliente comprueba forma/identidades y no presenta una selección básica como IA.

Estados: ready, insufficient_history, empty. Procedencia: ai o basic; basic incluye quota_exhausted o not_configured. Se requieren tres títulos puntuados; se agrupan temporadas y se excluyen todas las identidades puntuadas, también después de terminar el modelo.

Las cuotas compartidas se reservan en servidor; las notas se leen con JWT original/RLS. Una llamada Gemini, sin reintentos automáticos; límite por cuenta 3/minuto y 20/día UTC, global 200/día UTC. Resultados/explicaciones son transitorios y se sirven no-store. [Límites, modelo, privacidad y configuración](../docs/recommendations.md).

## Envío Web Push de servidor

**POST `/functions/v1/notifications`**, invocado por un programador, no desde el formulario del usuario. `verify_jwt: false` en esta función; la autorización obligatoria se realiza con `x-astra-cron` y `NOTIFICATIONS_CRON_SECRET`. Sin configuración devuelve 503, secreto inválido 401 y método distinto de POST 405. Nunca incluir el secreto en frontend, ejemplos reales ni reportes.

Usa `push_candidates()` y `push_deliveries` solo como backend. La respuesta contiene contadores `subscriptions`, `sent`, `skipped`, `failed`, `removed`; no devuelve claves de suscripción. Un fallo de transporte libera la reserva; un endpoint caducado se elimina. [Configuración](../supabase/README.md).

## Errores HTTP y validación alojada

Los handlers responden `{ error: { code, message, retryAfter? } }`; el gateway de JWT puede devolver su propio formato. El cliente reconoce 401 y sanea mensajes. Validación: 400; sin sesión: 401; recurso ausente: 404; historial excesivo: 422; límites: 429 con Retry-After cuando procede; proveedor/servicio y timeout: 503/504 según el caso. Vacío es un resultado válido distinguible de error.

Código de verificación y contraseña nunca se envían a las Edge Functions de catálogo/recomendaciones. [Modelo/roles](data-model.md) y [reglas](business-rules.md).

El 16 de diciembre se verificaron catorce migraciones, `catalog` v9 y `recommendations` v3 activas con JWT, y `notifications` v1 activa con autorización por secreto de servidor. La versión publicada es `b70448d`. El [despliegue](../docs/deployment.md) y la [matriz de aceptación](acceptance-criteria.md) separan esa configuración de la recepción efectiva del correo, recorrido privado, Gemini real y pruebas físicas pendientes.
