# Backend de Astra · AST-006

Entorno local reproducible con Supabase CLI 3.5.0 (fijado en `package-lock.json`), Docker y Postgres 17. Las migraciones crean once tablas con restricciones, índices, permisos explícitos y RLS. El esquema `private` contiene funciones auxiliares y no se expone por la Data API.

## Ejecutar y comprobar

Requisitos: Node.js 24+, Docker iniciado y `npm ci`.

```sh
npm run db:start
npm run db:reset
npm run db:lint
npm run db:test
npm run db:test:concurrency
npm run db:types
npm run db:stop
```

`db:start` inicia solo los servicios necesarios para probar Postgres; no levanta Auth HTTP, Storage ni el frontend. No necesita credenciales del proyecto alojado. `db:reset` reconstruye **la base local** y pierde sus datos; no utilizar para conservar información de desarrollo. Los comandos de base usan el destino local, incluso si luego se vincula un proyecto remoto.

`db:test` ejecuta pgTAP con ocho identidades de prueba y roles `anon`, `authenticated` y `service_role`; todas las filas se revierten al finalizar. Se establece el claim de identidad de Auth dentro de las transacciones para comprobar las políticas, sin afirmar que se han iniciado sesiones por HTTP. La prueba de concurrencia usa dos conexiones reales al contenedor local `supabase_db_astra`, UUID aleatorios y limpieza de sus propias filas. Comprueba READ COMMITTED y REPEATABLE READ.

`db:lint` revisa `public` y `private`. Se excluyen los esquemas internos de extensiones, cuyas funciones de prueba no forman parte del SQL de Astra. Los tipos en `lib/database.types.ts` se generan desde la base. CI reconstruye y valida el backend en cada PR.

Para trabajar posteriormente con Auth y la Data API, iniciar la pila completa con `npx supabase stop` y después `npx supabase start`. La confirmación de correo está activada; los correos locales se consultan en el servidor de correo local de Supabase. La integración de la UI corresponde a #4 y #5.

## Entornos y secretos

`config.jsonc` solo describe el entorno local; `project_id = astra` identifica sus contenedores y no es la referencia del proyecto alojado. Los directorios `.temp`, `.branches` y los archivos de entorno están ignorados. No copiar salidas de claves a issues, PRs ni documentación.

| Variable / ajuste | Dónde se configura | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Entorno local / Vercel | URL pública del proyecto, integración #4 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Entorno local / Vercel | Clave publicable del cliente; los datos siguen protegidos por RLS |
| `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` | Entorno de servidor / Edge Functions | Acceso privilegiado del backend; nunca prefijo `NEXT_PUBLIC_` |
| `TMDB_API_KEY` (v3) | Secretos de Edge Functions | Proxy `catalog` de #7; nunca en cliente ni en argumentos del historial |
| Clave del proveedor LLM | Secretos de Edge Functions | Integración #26; no se requiere para estas pruebas |
| Referencia del proyecto y credenciales CLI | Inicio de sesión del CLI, gestionado por Iván | Vincular y aplicar migraciones al proyecto correcto |

No se guardan valores reales en el repositorio. Las Edge Functions alojadas reciben las variables de Supabase de su plataforma. Un backend con `service_role` omite RLS y debe validar la sesión y la autorización antes de operar.

## Proyecto alojado y siguientes migraciones

Las dos migraciones iniciales se aplicaron el 2 de diciembre de 2026 a [Astra-Proyecto-Final](https://supabase.com/dashboard/project/fwsbpmswvlgvqaccfisc), referencia `fwsbpmswvlgvqaccfisc`, URL pública `https://fwsbpmswvlgvqaccfisc.supabase.co`. Se comprobó previamente que el proyecto estaba vacío y usaba Postgres 17.12. Iván autorizó la ejecución en su sesión de Vivaldi; se utilizó SQL Editor sin leer ni copiar credenciales.

El historial del CLI contiene `20261201000100_astra_schema` y `20261201000200_astra_rls`, con sus textos coincidentes con el repositorio. Se verificaron once tablas con RLS y las 94 aserciones de permisos/restricciones en el proyecto alojado; los fixtures se revirtieron. Data API conserva `private` fuera de los esquemas expuestos y tiene desactivada la concesión automática de permisos a tablas nuevas. Evidencia: `docs/qa/ast-006-supabase.md`.

Para siguientes migraciones, Iván puede autenticar/vincular el CLI sin compartir credenciales en el chat. El registro inicial ya existe; no volver a ejecutar manualmente las dos migraciones:

```sh
npx supabase login
npx supabase link --project-ref fwsbpmswvlgvqaccfisc
npx supabase migration list --remote
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

El último comando aplica cambios al proyecto alojado; se ejecuta después de revisar el resultado del dry run. No ejecutar `db reset --remote`. La configuración local de Auth no se publica automáticamente: revisar en el panel Site URL, redirects exactos y confirmación de correo según cada entorno. No activar login anónimo. La configuración del dominio final y despliegue se completa en #53.

AST-004 conecta el cliente a Auth con URL y clave publicable. AST-005 añade registro/confirmación y la tercera migración `20261203000100_signup_username.sql`, aplicada al proyecto alojado el 3 de diciembre de 2026; devuelve disponibilidad de handles sin abrir perfiles. Los tres redirects locales también están guardados. Iván configuró Gmail SMTP; se verificó su persistencia tras recarga y se observó su primera sesión alojada. No se leyó la credencial ni se verificó de forma independiente la entrega a otros destinatarios. Configuración y alcance de pruebas: `docs/auth.md` y `docs/qa/ast-005-registro.md`. Los secretos de catálogo/LLM conservan sus issues. El esquema/RLS de #6 permanece en PR #62 para revisión e integración por Iván.

AST-007 añade `20261203000200_catalog_limits.sql` y la función `catalog`, aplicados/publicados el mismo día con destino explícito al proyecto indicado. Se verificaron Auth, respuestas de ambos proveedores y caché alojada; la clave fue guardada por Iván sin lectura del agente. No se amplían permisos de cliente. Documentación de la función, comandos locales, pruebas, condición de uso del proveedor y mantenimiento de filas vencidas: [Catálogo](../docs/catalog.md). La UI de búsqueda continúa en #13 y la clave LLM en #26.

### AST-058 · Episodios y notificaciones push

AST-058 añade dos migraciones y la función `notifications`. No están aplicadas al proyecto alojado; Iván las revisa y publica:

- `20261213000100_episode_ratings.sql`: tabla `episode_ratings` con RLS propia y RPC `set_episode_rating`. La nota de la temporada en `ratings` pasa a ser la media de sus episodios redondeada a media estrella; al quitar el último episodio se borra la nota de esa temporada.
- `20261213000200_push_notifications.sql`: `push_subscriptions`, `push_deliveries` (deduplicación), `save_push_subscription` y `push_candidates()`, ejecutable solo por `service_role`.

Los tipos añadidos inicialmente a mano se regeneraron desde la pila local aislada y coincidieron con `lib/database.types.ts`. Las migraciones corregidas pasaron 315 aserciones SQL y diez casos de concurrencia, además de los recorridos reales locales de episodios. [Correcciones y evidencia de integración](../docs/qa/ast-058-integracion.md).

| Variable | Dónde | Uso |
|---|---|---|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Vercel / entorno local | Clave pública VAPID (base64url). Sin ella, Opciones muestra que las notificaciones push no están configuradas. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Secretos de Edge Functions | Firma de los envíos. `VAPID_SUBJECT` es `mailto:` o una URL HTTPS. |
| `NOTIFICATIONS_CRON_SECRET` | Secretos de Edge Functions y del programador | Secreto compartido con la tarea programada. |

```sh
npx web-push generate-vapid-keys            # generar una vez; no pegar la privada en chats ni PRs
npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:… NOTIFICATIONS_CRON_SECRET=…
npx supabase functions deploy notifications --no-verify-jwt
```

Programar una llamada `POST https://<proyecto>.supabase.co/functions/v1/notifications` con la cabecera `x-astra-cron: <NOTIFICATIONS_CRON_SECRET>`, por ejemplo cada hora con `pg_cron` + `pg_net` o un programador externo. Cada ejecución envía solo los estrenos y episodios del día en la zona horaria de cada suscripción (los de hora exacta, una vez emitidos) y las invitaciones pendientes; `push_deliveries` evita duplicados. Las fechas salen de la caché de calendario (`catalog_cache`), que se llena cuando el usuario abre su calendario.

## Decisiones de seguridad

- Perfiles, notas, colección y favoritos son privados por usuario, con claves de propietario inmutables para el cliente. El catálogo es legible, pero solo el backend puede escribirlo o acceder a su caché.
- El propietario de una lista administra metadatos, contenido e invitaciones. Un editor modifica contenido; un lector lo consulta. Un usuario invitado solo consulta su invitación hasta aceptarla. La aceptación no permite cambiar su rol.
- El propietario cuenta como participante, sin duplicarlo en `list_members`. Cada cambio de membresía actualiza y bloquea la lista; impide superar cinco participantes incluso con solicitudes simultáneas. Solo el destinatario acepta; el propietario puede retirar miembros y cada miembro puede salir.
- Los miembros no obtienen acceso general a notas o perfiles ajenos. La invitación por @usuario y la consulta de comparación acotada a la lista se implementarán en #28 y #29.
- Las funciones con privilegios están en `private`, con `search_path` vacío, nombres cualificados y ejecución revocada por defecto. El auxiliar de consulta de rol permite ejecución a `authenticated`. AST-005 permite únicamente la comprobación booleana de disponibilidad a `anon`/`authenticated`, con wrapper público invoker; los demás helpers conservan sus permisos.

Referencias oficiales: [RLS y funciones auxiliares](https://supabase.com/docs/guides/database/postgres/row-level-security), [pruebas con pgTAP](https://supabase.com/docs/guides/database/testing), [configuración del CLI](https://supabase.com/docs/guides/local-development/cli/config).

AST-023/024/028 incorpora `20261206000100_shared_lists.sql`: selección inicial atómica, cambios explícitos de pertenencia e invitaciones por handle. Las cuatro RPCs solo permiten `authenticated`; los perfiles siguen privados y el máximo de cinco activos se conserva bajo concurrencia. [Contrato, pruebas y límites](../docs/qa/ast-028-listas-compartidas.md).


La migración de AST-023/024/028 se aplicó el 6 de diciembre de 2026 en `fwsbpmswvlgvqaccfisc` con autorización explícita de Iván. Se verificaron las siete versiones sin pendientes, las cuatro RPCs y sus permisos autenticados, y RLS activo en las tablas de listas/perfiles. No se usaron sus datos para probar escrituras alojadas.

AST-025/029/031/035 añade las migraciones `20261207000100_list_comparison.sql` y `20261207000200_profile_editing.sql`, aplicadas el 7 de diciembre de 2026 con autorización explícita de Iván. El historial alojado contiene nueve versiones y no quedan pendientes. La comparación usa una RPC autorizada y Realtime publica solo invalidaciones de lista con RLS. El bucket de avatar es privado y las escrituras comprueban propiedad. `auth:start` incluye ahora Realtime y Storage para probar los flujos locales reales. [QA y límites](../docs/qa/ast-025-029-031-035-semana2.md).
