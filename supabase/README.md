# Backend de Astra · operación de entrega

Supabase CLI **3.5.0**, fijada en dependencias; Docker y Postgres 17 locales, con Auth, PostgREST, Mailpit, Storage y Realtime. Trece [migraciones](migrations/) y [tipos generados](../lib/database.types.ts) describen quince tablas públicas con RLS. El esquema `private` no se expone por la Data API.

## Validación local

Requiere Node 24+, Docker iniciado y `npm ci`.

~~~sh
npm run db:start
npm run db:reset
npm run db:types
npm run db:lint
npm run db:test
npm run db:test:concurrency
npm run db:stop
npm run auth:start
npm run test:security
npm run test:catalog
npm run test:recommendations
npx playwright install chromium
npm run test:auth
npm run db:stop
~~~

`db:start` levanta Postgres; `auth:start` añade servicios HTTP, correo, Storage y Realtime. `db:reset` reconstruye solo la base local. Las pruebas usan identidades desechables; los scripts HTTP/navegador rechazan producción. Mailpit recibe correo local, sin enviarlo a buzones externos. Catálogo/emisiones/Gemini y transporte push se controlan según la suite. Las pruebas reconstruyen `out/` con configuración local: recompilar antes de publicar.

`config.jsonc` describe la pila local; `project_id` identifica contenedores, no el proyecto remoto. Worktrees simultáneos deben usar pilas y puertos propios. No abrir archivos de entorno/credenciales ni copiar secretos en logs, capturas o repositorio. Las plantillas confirmation/recovery reproducen códigos de ocho dígitos localmente.

## Destino y estado alojado

Proyecto [Astra-Proyecto-Final](https://supabase.com/dashboard/project/fwsbpmswvlgvqaccfisc), ref `fwsbpmswvlgvqaccfisc`, origen `https://fwsbpmswvlgvqaccfisc.supabase.co`. El **16 de diciembre de 2026** se verificaron catorce migraciones alineadas, incluidas `20261215000100_list_covers.sql` y `20261216000100_tmdb_anime.sql`, sin pendientes. Funciones ACTIVE: `catalog` v9 y `recommendations` v3 con `verify_jwt: true`; `notifications` v1 con `verify_jwt: false` y autorización propia por secreto.

El frontend [astra-entrega.vercel.app](https://astra-entrega.vercel.app) publica b70448d. La comprobación documental no lee valores de secretos ni comandos de cron. Función activa y clave pública VAPID en el cliente no acreditan por sí solas entrega push o programación efectiva.

## Variables por entorno

| Variable | Destino | Uso |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Frontend/build | Configuración publicable; Auth/RLS autorizan |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY | Frontend/build | Suscripción push; única clave VAPID del navegador |
| SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY | Edge runtime | Identidad y acceso de servidor |
| TMDB_API_KEY / GEMINI_API_KEY | Supabase Secrets | Proveedores; no cliente |
| VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT | Edge Secrets | Firma/remitente push |
| NOTIFICATIONS_CRON_SECRET | Edge + programador | Autorizar el envío programado |

Los nombres son documentación; no incluir valores reales. AniList no necesita clave.

## Migraciones y funciones

Antes de aplicar cambios, contrastar el destino y revisar el plan:

~~~sh
npx supabase migration list --remote=fwsbpmswvlgvqaccfisc
npx supabase db push --remote=fwsbpmswvlgvqaccfisc --skip-vault --dry-run
~~~

Aplicar solo migraciones revisadas y autorizadas con el mismo destino; no repetir SQL histórico ni usar `db reset --remote`. La migración del 15 añade portadas y corrige la precisión de comparación; la del 13 añade notas de episodios y suscripciones/deduplicación push.

Publicar solo funciones cambiadas del commit validado con destino explícito y `--use-api`. Mantener JWT en catalog/recommendations. notifications es la excepción configurada: verifica `x-astra-cron`, debe fallar cerrada sin secreto y no debe aceptar llamadas arbitrarias. Revisar módulos compartidos al cambiar catálogo/recomendaciones.

Para Auth usar config parcial y revisar `config diff`/plan de `config push`. Cambiar solo la plantilla/asunto autorizados; preservar SMTP, confirmación, longitud, límites y redirects. No subir el config local completo. [Confirmación y recuperación](../docs/auth.md).

## Web Push

`save_push_subscription` asocia un endpoint HTTPS permitido a la sesión, con idioma, zona y categorías de estrenos/episodios/listas. El usuario debe dar permiso; en iPhone se requiere instalación compatible. La suscripción de otro usuario en el mismo endpoint cambia su propietario.

Un programador invoca `POST /functions/v1/notifications` con `x-astra-cron`, usando el secreto de backend. No ejecutar ese envío para comprobar documentación ni consultar secretos de Vault. Cada ejecución usa emisiones cacheadas de los títulos seguidos e invitaciones recientes. Los eventos con instante se anuncian una vez emitidos, en el día local de cada suscripción. `push_deliveries` evita repeticiones por dispositivo/evento; el fallo libera la reserva y el endpoint caducado se elimina.

## Datos privados y recuperación

Avatares y portadas usan buckets privados, MIME PNG/JPEG/WebP y máximo 2 MiB. Avatares: carpeta de usuario. Portadas: carpeta de lista, escritura del propietario y lectura de participantes activos. Las tablas guardan rutas, no URLs firmadas.

Las notas y sus episodios son propias; la comparación revela solo opiniones de participantes activos sobre títulos de la lista. Realtime publica invalidaciones, no notas. Recomendaciones lee historial con JWT y mantiene resultados transitorios. Restaurar frontend no revierte DB; [operación y rollback](../docs/deployment.md).

[Modelo](../specs/data-model.md), [API](../specs/api.md), [aceptación](../specs/acceptance-criteria.md), [validación por hitos](../docs/qa/ast-058-integracion.md).
