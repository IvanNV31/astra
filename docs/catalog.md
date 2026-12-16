# Catálogo · AST-007

`catalog` es una Edge Function de Supabase para buscar y consultar detalles de películas/series/anime en TMDB REST y fichas/reserva de anime en AniList GraphQL. Exige una sesión de Astra: `verify_jwt = true` y verificación adicional mediante Auth `getUser` antes de tocar la caché o usar privilegios. Una clave publicable, un JWT inventado o una sesión anónima no bastan.

El cliente envía su JWT mediante `supabase.functions.invoke`; el SDK coloca la clave publicable en `apikey`. Las variables privilegiadas de la plataforma y `TMDB_API_KEY` (clave v3) solo se usan en la función. AniList permite estas consultas públicas sin OAuth. No se registran tokens, URLs con claves ni cuerpos de errores de los proveedores.

## Estado de referencia · 16 de diciembre de 2026

`catalog` v9 está ACTIVE con JWT en el proyecto de entrega. Las versiones y validaciones citadas más abajo son hitos históricos. La acción `season` de AST-058 recibe TMDB/series o TMDB/anime, id y número de temporada y devuelve sus episodios; búsqueda, detalle, registro y calendario conservan sus límites de servidor. El cliente añade una caché de metadatos públicos en el dispositivo, separada del service worker, que se limpia al salir. [Contrato actual](../specs/api.md), [arquitectura](../specs/architecture.md) y [aceptación](../specs/acceptance-criteria.md).

## Contrato

Enviar `POST` JSON, máximo 2048 bytes. Los tipos públicos están en `supabase/functions/_shared/catalog-contract.ts`; importar solo esos tipos desde el cliente. No importar los módulos de servidor a un componente.

```ts
const { data, error } = await supabase.functions.invoke("catalog", {
  body: {
    action: "search", provider: "tmdb", mediaType: "movie",
    query: "Solaris", page: 1, language: "es-ES",
  },
  signal: abortController.signal,
  timeout: 45000,
});
```

| Campo | Valores |
|---|---|
| `provider` / `mediaType` | `tmdb` con `movie`, `series` o `anime`; `anilist` con `anime` |
| `action` | `search`, `detail`, `discover`, `schedule` o `season` |
| Búsqueda | `query` de 2–100 caracteres, sin controles; `page` entero 1–500, predeterminado 1 |
| Detalle | `id` externo como cadena decimal positiva, máximo 2147483647 |
| `language` | `es-ES` o `en-US`, predeterminado `es-ES` |

Se rechazan campos desconocidos y combinaciones incompatibles. El cliente no puede proporcionar URL, GraphQL, clave de proveedor, TTL ni identidad de usuario. Las búsquedas excluyen contenido marcado adulto. TMDB utiliza `search/movie`, `search/tv`, `movie/{id}` y `tv/{id}`; AniList utiliza consultas fijas con variables, `Page.media` y `Media`, limitadas a anime.

Éxito: `{ data, meta: { provider, language, cache, expiresAt } }`. Una búsqueda devuelve `{ action: "search", items, page, hasNextPage }`; un detalle devuelve `{ action: "detail", item }`. Una página vacía es HTTP 200 con `items: []`. No se inventa un total de AniList: su documentación indica usar `hasNextPage`. TMDB limita el avance a 500 páginas.

Cada título conserva proveedor, ID externo, tipo, nombre, nombre original, sinopsis, imágenes HTTPS, fecha/año, géneros, puntuación externa 0–10 y datos opcionales de duración/episodios/temporadas. El detalle de series incluye los IDs y números de temporadas que aporta TMDB. Los datos ausentes permanecen `null` o vacíos. La puntuación externa no es una nota personal ni una media de Astra. AniList no proporciona traducción española: se usa su nombre inglés, romaji o nativo, sin traducirlo artificialmente. Las sinopsis se renderizan como texto, nunca mediante HTML. El detalle registra `titles` y sus unidades mediante RPC de servidor; las notas se escriben con la sesión personal por sus RPCs autorizadas.

Errores: `{ error: { code, message, retryAfter? } }`, mensajes acotados en español. HTTP 400 parámetros/JSON inválidos, 401 sesión inválida, 404 título ausente, 413 solicitud grande, 415 formato, 429 límite, 502 proveedor caído/respuesta inválida, 503 configuración o backend no disponibles y 504 timeout. El gateway puede devolver su propio 401 antes del handler. `Retry-After` también se expone a CORS; el cliente debe respetarlo y permitir reintento manual, sin bucles automáticos.

## Caché y límites

`catalog_cache` conserva su RLS y ausencia de permisos de cliente. Solo el adaptador de servidor lee/escribe. La clave primaria separa proveedor, clave e idioma. La clave versionada incluye acción, tipo, ID o consulta normalizada/página, evitando colisiones entre una película y una serie con el mismo número. TTL: búsqueda con resultados 15 minutos, vacía 5 minutos, detalle 6 horas. Una fila vencida no se presenta como vigente. Solo se guardan éxitos; errores, timeouts y 404 no se cachean.

Las consultas idénticas simultáneas comparten petición dentro del mismo proceso. El mapa de peticiones pendientes está acotado a 64 entradas. Los límites de Postgres funcionan entre procesos: 60 solicitudes por usuario/minuto, 30 fallos de caché TMDB/segundo y 25 AniList/minuto. Son presupuestos conservadores de Astra, no una promesa sobre el límite real del proveedor. Los hits no consumen presupuesto de proveedor. Ante 429 se conserva una espera compartida de 1–3600 segundos; durante ella aún pueden servirse hits. No hay reintento automático. Los timeouts cubren conexión y lectura: 8 segundos por proveedor y 5 por llamada interna. Un fallo de caché/cuota se cierra con error en vez de multiplicar llamadas externas.

`20261203000200_catalog_limits.sql` añade únicamente `private.catalog_limits`, con RLS y sin grants de tabla, y dos RPC invoker públicos que llaman helpers definer con `search_path` vacío. Solo `service_role` puede ejecutarlos. No se expone `private` ni se amplían permisos de `authenticated`/`anon`. Las ventanas se renuevan de forma atómica al consumir presupuesto; `blocked_until` no puede acortarse con un backoff menor.

El vencimiento es lógico: las filas expiradas dejan de usarse y se reemplazan al repetir su clave. Para limitar almacenamiento, el operador puede ejecutar periódicamente, desde una conexión privilegiada:

```sql
delete from public.catalog_cache where expires_at < now();
delete from private.catalog_limits
where window_start < now() - interval '1 day' and blocked_until < now();
```

No se añade cron, precarga masiva ni una copia del catálogo.

## Ejecutar y publicar

```sh
npm run auth:start
npx supabase migration up --local
npm run db:test
npm run db:lint
npx supabase functions serve catalog
# En otra terminal:
npm run test:catalog -- --edge
```

Sin `--edge`, `test:catalog` prueba el mismo handler y adaptador con Auth/PostgREST reales y fixtures de proveedor; CI ejecuta esa variante sin depender de servicios externos. `--edge` añade una llamada al runtime local. El runner rechaza destinos alojados, crea su propia cuenta y limpia únicamente sus filas de caché/usuario/cuota. `npm test` cubre normalización, límites y errores con respuestas controladas.

En el proyecto alojado, guardar la clave v3 en Edge Functions → Secrets como `TMDB_API_KEY`, sin publicarla ni pasarla como argumento en el historial. Autenticar el CLI y revisar primero:

```sh
npx supabase db push --remote=fwsbpmswvlgvqaccfisc --skip-vault --dry-run
npx supabase db push --remote=fwsbpmswvlgvqaccfisc --skip-vault --yes
npx supabase functions deploy catalog --remote=fwsbpmswvlgvqaccfisc --use-api --yes
npx supabase functions list --remote=fwsbpmswvlgvqaccfisc
```

El 3 de diciembre se aplicó exclusivamente la cuarta migración y se publicó `catalog` versión 1, ACTIVE y `verify_jwt: true`. Iván guardó la clave y completó el login; no se leyó su valor ni se cambió Auth/SMTP. Resultados alojados y límites de lo probado: `docs/qa/ast-007-catalogo.md`.

## Revisión desde una sesión existente

Después de `npm run build`, con las dos variables públicas en el entorno del proceso, `npm run qa:catalog` prepara `out/__catalog-review.html` y su bundle, usando el SDK instalado. Abrir `http://127.0.0.1:4173/__catalog-review.html` con `npm start` y la sesión de Astra de ese mismo origen. El botón ejecuta 18 consultas reales y solo muestra estado HTTP, caché, cantidades y nombres públicos. No extrae/imprime tokens ni cambia los datos personales. Si falta sesión, volver a Astra para iniciarla. Es una herramienta local de QA, sin enlace desde el producto; el siguiente build elimina ambos archivos. No publicar manualmente el directorio `out` después de añadir esta revisión: el despliegue debe generar un build limpio.

## Referencias y condición de uso

[Auth de Edge Functions](https://supabase.com/docs/guides/functions/auth-headers), [TMDB búsqueda](https://developer.themoviedb.org/reference/search-movie), [detalle](https://developer.themoviedb.org/reference/movie-details), [límites TMDB](https://developer.themoviedb.org/docs/rate-limiting), [paginación AniList](https://github.com/AniList/docs/blob/master/docs/guide/graphql/pagination.md) y [límites AniList](https://github.com/AniList/docs/blob/master/docs/guide/rate-limiting.md). Se verificaron el 3 de diciembre de 2026; AniList documenta temporalmente 30 consultas/minuto, por eso Astra reserva margen.

Los [términos de AniList](https://github.com/AniList/docs/blob/master/docs/guide/terms-of-use.md) restringen servicios de listas/seguimiento competidores y recopilación masiva. La mención educativa flexibiliza la recopilación, sin declarar una excepción general a las demás restricciones. Este trabajo y sus comprobaciones son académicos; no acreditan permiso para distribuir un servicio público de seguimiento. Aclarar ese uso con AniList antes de tal publicación. No se asume que tener acceso técnico conceda ese permiso.


## Registro de fichas (AST-016/017)

Los detalles usan ahora el espacio de caché `v2:detail`; las búsquedas conservan `v1:search`. Tras obtener un detalle válido —incluido un acierto de caché— el backend llama al RPC exclusivo de servicio `register_catalog_title`. La respuesta de detalle añade `registration: { id, ratingMode, seasons }`, con UUIDs persistidos para acciones personales. Este bloque no se almacena en la caché del proveedor. Un fallo de registro devuelve error y no habilita acciones sobre un título inexistente. El navegador no puede registrar nombres/IDs/temporadas arbitrarios.

La quinta migración, `20261204000100_personal_ratings.sql`, añade este RPC, la escritura personal bajo RLS y la retirada transaccional de Por ver al puntuar. AniList solicita además `format`; modelo y validación: `docs/qa/ast-018-calificaciones.md`.


`20261205000100_watchlist_consistency.sql` protege la colección frente a pestañas desactualizadas: un título con notas propias permanece fuera de Por ver. Coordina las escrituras por cuenta mediante una tabla privada sin acceso de cliente. No cambia el contrato ni requiere otra versión de la Edge Function `catalog`. Detalles y pruebas de regresión: `docs/qa/ast-018-calificaciones.md`.

## Populares y filtros (AST-012/014)

La acción autenticada `discover` recibe proveedor, tipo, idioma y página. Usa `/movie/popular` y `/tv/popular` en TMDB y `TRENDING_DESC` en AniList. Conserva las cuotas compartidas, el límite de páginas y la separación por proveedor e idioma. La caché usa `v1:discover` por 30 minutos si hay resultados y cinco minutos si está vacía. La búsqueda pasa a `v2:search` para evitar resultados anteriores a las reglas de anime. El detalle mantiene `v2:detail` y sus IDs guardados.

Alojado en la versión 3 de `catalog`, con verificación JWT. Pruebas y política de clasificación en [Descubrir y filtros](qa/ast-012-descubrir-y-filtros.md).

## Anime unificado · 16 de diciembre de 2026

El anime se busca primero en TMDB, como una ficha con temporadas y episodios. Solo una primera página de búsqueda anime vacía activa la búsqueda de reserva en AniList; un error o Descubrir no activa esa reserva. Las fichas AniList existentes conservan sus identidades y notas, sin migración ni fusión automática. TMDB/anime usa recursos TV para detalle, temporada y calendario. La migración `20261216000100_tmdb_anime.sql` amplía la restricción proveedor/tipo sin transformar filas existentes. Descubrir anime filtra animación y lengua original japonesa; las películas de anime pueden aparecer en Películas.
