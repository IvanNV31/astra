# Backend de Astra · operación de entrega

Supabase CLI **3.5.0** está fijada en dependencias. Entorno local: Docker, Postgres 17, Auth, PostgREST, Mailpit, Storage y Realtime. Las [diez migraciones](migrations/) y los [tipos generados](../lib/database.types.ts) describen el esquema; `private` conserva auxiliares fuera de la Data API.

## Validación local

Requisitos: Node 24+, Docker iniciado y `npm ci`.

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

`db:start` levanta los servicios de Postgres; `auth:start` añade los necesarios para HTTP, correo, avatares y Realtime. `db:reset` reconstruye la base local y elimina sus datos. Los comandos de prueba rechazan un origen alojado. No se necesitan credenciales de producción.

pgTAP comprueba restricciones/RLS con roles y filas de prueba dentro de transacciones. Concurrencia usa conexiones reales al contenedor identificado por `project_id` del config, con limpieza propia. La matriz HTTP usa cuentas independientes para propietario, editor, lector, invitado y externo.

`test:auth` crea cuentas desechables, compila con las variables de la pila local, ejecuta móvil/escritorio y elimina los usuarios/avatares de esa ejecución. Mailpit recibe correos localmente; no los envía a direcciones externas. Catálogo, emisiones y Gemini usan respuestas controladas en los tests correspondientes.

Las pruebas sobrescriben `out/` con configuración local. Volver a compilar con la configuración pública deseada antes de usar ese export.

## Configuración y aislamiento

`config.jsonc` describe el entorno local. `project_id = astra` nombra sus contenedores; no es la referencia del proyecto alojado. En worktrees simultáneos, usar una pila y puertos propios; comprobar el destino antes de reiniciar/resetear. La regresión de AST-054 utilizó `astra-otp-20261212`, separada de la pila existente.

La plantilla `templates/confirmation.html` y `auth.email.otp_length = 8` reproducen la confirmación por código de AST-054. Los mensajes se consultan en Mailpit, sin guardar ni publicar códigos de producción. [Auth y plantilla](../docs/auth.md).

Los directorios de estado del CLI y los archivos de entorno están ignorados. No abrir/copiar credenciales ni subirlas a logs, chat o repositorio. Autenticar los CLI mediante sus mecanismos habituales y proporcionar al proceso solo la configuración necesaria.

| Variable | Dónde | Uso |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Frontend/Vercel | Configuración pública de navegador; RLS y sesión autorizan los datos |
| SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY | Edge runtime | Verificación Auth, consultas con JWT y operaciones de servidor |
| TMDB_API_KEY | Supabase Secrets | Catálogo TMDB |
| GEMINI_API_KEY | Supabase Secrets | Modelo fijado en código, proyecto Google en Free tier |
| Referencia de proyecto / sesión CLI | CLI autenticado | Elegir destino de configuración y publicación |

## Proyecto de entrega

[Astra-Proyecto-Final](https://supabase.com/dashboard/project/fwsbpmswvlgvqaccfisc), ref `fwsbpmswvlgvqaccfisc`, origen público `https://fwsbpmswvlgvqaccfisc.supabase.co`. El 11 de diciembre se verificó el historial de diez migraciones sin pendientes. `catalog` v5 y `recommendations` v1 estaban activas con JWT.

Frontend: [astra-entrega.vercel.app](https://astra-entrega.vercel.app). Site URL y redirect exacto de ese dominio se aplicaron con config parcial, preservando SMTP, confirmación y redirects locales. El código de AST-054 y su plantilla alojada conservan su paso de publicación. [Registro del despliegue](../docs/deployment.md).

Antes de una migración nueva, consultar el historial y el dry run del destino explícito:

~~~sh
npx supabase migration list --remote=fwsbpmswvlgvqaccfisc
npx supabase db push --remote=fwsbpmswvlgvqaccfisc --skip-vault --dry-run
~~~

Aplicar solo los archivos revisados. El historial existente no se vuelve a ejecutar manualmente. No utilizar `db reset --remote` para desplegar o recuperar.

Funciones: publicar solo las que cambiaron desde el commit validado, conservando `verify_jwt: true`. Catálogo y recomendaciones comparten módulos, por lo que un cambio común exige revisar ambos bundles.

Para Auth, usar un config parcial, revisar `config diff` y el plan de `config push`. La plantilla de confirmación requiere aplicar su contenido, además del asunto; no publicar el config local completo sobre el proyecto alojado. SMTP y sus secretos conservan su configuración.

## Reglas de seguridad y operación

- Datos personales bajo RLS por cuenta; catálogo de lectura compartida y escritura de backend.
- RPCs de invitación/comparación acotadas a su lista; no hay directorio público de perfiles ni lectura general de notas.
- Máximo de cinco activos con bloqueo; invitación pendiente y rol de lector no permiten elevar permisos.
- Cuotas/backoff de catálogo e IA son atómicos en Postgres y se exponen solo mediante auxiliares autorizados.
- Avatar privado, prefijo de cuenta, PNG/JPEG/WebP, 2 MiB; lectura firmada.
- Realtime publica invalidaciones, no notas. La lectura posterior mantiene autorización.
- Recomendaciones leen historial con JWT/RLS y mantienen resultados transitorios; `recommendation_cache` no se usa en el flujo actual.
- Recuperar frontend no revierte DB. [Procedimiento de recuperación](../docs/deployment.md).

[Modelo completo](../specs/data-model.md), [API](../specs/api.md), [catálogo](../docs/catalog.md), [recomendaciones](../docs/recommendations.md) y [aceptación de entrega](../specs/acceptance-criteria.md).
