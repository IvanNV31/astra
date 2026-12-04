# AST-007 · Proxy de catálogo y caché

3 de diciembre de 2026, Panamá. Rama `7-catalogo-proxy-cache`, sobre `30-perfil-minimo` (#65), con los PRs #64/#63/#62 todavía abiertos. No se fusionaron PRs.

## Entrega

Una Edge Function `catalog` con búsqueda/detalle TMDB REST y AniList GraphQL, contrato normalizado, validación de sesión y parámetros, caché de éxitos/vacíos con TTL, paginación, timeout y límites compartidos. La clave TMDB permanece en Secrets. La pantalla de búsqueda del producto sigue en AST-013; aquí no se presentan sus mocks como datos integrados.

## Comprobación local

- `npm test`: 46 pruebas correctas, incluidas 15 nuevas de catálogo: normalización, validación, sesión, caché/TTL/vacíos, idioma/tipo/página, solicitudes simultáneas, cuotas, 429/backoff y fallos saneados.
- `npm run test:catalog -- --edge`: nueve comprobaciones correctas con Auth, PostgREST, RPCs y runtime Edge locales reales. Una cuenta temporal, caché aislada por consulta aleatoria y limpieza de sus propios datos.
- El proveedor responde mediante fixtures explícitos en esas nueve comprobaciones; no se atribuyen esos éxitos/errores controlados a TMDB/AniList. El timeout de cuerpo se comprueba mediante un servidor HTTP local que deja una respuesta incompleta.
- `npm run db:test`: 118 aserciones correctas, incluidas 14 nuevas sobre permisos de cuotas, ventanas y cooldown.
- Lint, TypeScript, lint de base y build estático correctos.
- Búsqueda adicional real y acotada en AniList: cuatro entradas para `Cowboy Bebop` y `hasNextPage: false`.

## Comprobación alojada

El CLI autenticado identificó explícitamente `Astra-Proyecto-Final / fwsbpmswvlgvqaccfisc`. El dry run encontró solo `20261203000200_catalog_limits.sql`; se aplicó esa migración, sin ejecutar semillas ni Vault ni cambiar migraciones anteriores. `catalog` quedó ACTIVE, versión 1, con JWT activado.

La página local de revisión del backend utilizó el SDK instalado y la sesión existente de Astra, sin extraer tokens. Se observaron 18 consultas HTTP 200 contra la función alojada:

| Recorrido | Resultado real |
|---|---|
| Películas, búsqueda `Solaris` | 20 resultados; miss y luego hit |
| Detalle TMDB película 593 | `Solaris`; miss y luego hit |
| Series, búsqueda `Dark` | 20 resultados; miss y luego hit |
| Detalle TMDB serie 2883 | `Dark Shadows`; miss y luego hit |
| Anime, búsqueda `Cowboy Bebop` | Cuatro resultados; miss y luego hit |
| Detalle AniList 1 | `Cowboy Bebop`; miss y luego hit |
| TMDB `Star`, página 2 | 20 resultados, clave separada |
| TMDB `Solaris`, en-US | 20 resultados, entrada distinta de es-ES |
| Consulta sin coincidencias en cada proveedor | Cero resultados HTTP 200; repetición hit en ambos |

El cierre de la revisión indicó las 18 comprobaciones correctas; su JSON público registró `2026-12-04T03:20:32.766Z`, equivalente al 3 de diciembre en Panamá. Dos capturas de esa misma ejecución están en `evidencias/04-catalogo/`.

Una consulta posterior de solo lectura confirmó las diez entradas persistidas con acción/proveedor/idioma/TTL independientes, historial de la cuarta migración, RLS en los presupuestos y ausencia de permisos de `authenticated` para caché/cuotas y de `anon` para backoff. `service_role` conserva ejecución del RPC acotado. No se cambiaron datos personales ni se cerró la sesión de Iván.

Los errores de proveedor, invalidación temporal, acceso denegado y timeout se provocaron en local; no se interrumpieron servicios alojados para representarlos. No se afirma que exista caída real de proveedor ni despliegue web final. El paso de la consulta a las pantallas y la persistencia del título para puntuar continúan en sus issues. La condición de uso de AniList está documentada en `docs/catalog.md` para revisar antes de distribuir un servicio público de seguimiento.
