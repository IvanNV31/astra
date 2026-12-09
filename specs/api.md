# Contrato API · borrador

Contrato de integración. El esquema/RLS de #6 está aplicado y #4 implementa inicio/cierre con el SDK de Auth. #5 añade registro/confirmación y lectura del perfil, verificados con HTTP local; su migración adicional y redirects locales también están aplicados al proyecto alojado. Gmail SMTP quedó configurado por Iván y verificado tras recarga; se observó su primera sesión alojada. La recepción en el buzón y la entrega a otros destinatarios no se inspeccionaron de forma independiente. Las Edge Functions de la tabla todavía no se presentan como desplegadas.

| Operación | Entrada | Salida / autorización |
|---|---|---|
| Auth | SDK: `signInWithPassword`, `signOut`, `signUp` con email/password y metadatos username/display_name; `resend` signup | `getUser` + perfil propio antes de abrir UI, sesión/restauración o confirmación pendiente; contraseñas fuera del almacenamiento |
| username_available | RPC PostgREST, `{candidate: string}` normalizado | Booleano para anon/authenticated; inválido/ocupado false. No devuelve perfil ni reserva handle; restricción única resuelve carreras |
| catalog-search | Consulta, tipo, página e idioma español | Resultados normalizados de TMDB/AniList y paginación |
| catalog-detail | Proveedor e ID externo | Ficha, formato, temporadas/fechas verificadas y metadatos disponibles |
| ratings | Sesión, título, temporada aplicable y nota o eliminación | Nota propia persistida y promedio derivado; RLS por cuenta |
| lists / list-items | Lista, título o campos editables | Operaciones permitidas por propietario/miembro; sin duplicados |
| list-invite / respond | Lista y @usuario o respuesta | Invitación/membresía autorizada, límite de participantes atómico |
| list-ratings | ID de lista | Participantes autorizados, notas, promedios y máxima–mínima |
| recommendations | Sesión y parámetros limitados | Candidatos verificables con explicaciones estructuradas del LLM |
| catalog-schedule (`action: "schedule"`) | Sesión, proveedor, tipo e ID externo | Episodios de la última y la próxima temporada (TMDB, fecha sin hora) o emisiones con instante exacto desde 60 días atrás (AniList); estreno si no hay episodios. Caché compartida de 3 h y mismos límites que catálogo; no registra títulos |
| calendar | Seguimientos propios (RLS) + `catalog-schedule` por título | El cliente agrupa por día local: los instantes se convierten a la zona horaria del navegador y las fechas sin hora no se desplazan. Cada cuenta solo consulta los títulos que sigue |

Las funciones validan parámetros, identidad y permisos. Devuelven errores distinguibles de validación, falta de sesión, acceso denegado, límite, proveedor no disponible y timeout. Una respuesta vacía no equivale a un error ni a una puntuación de cero.

No se aceptan claves privilegiadas del cliente. Las peticiones de catálogo/LLM pasan por backend; sus secretos se documentan por nombre de variable, nunca por valor. Cada respuesta normalizada conserva identidad de proveedor para evitar mezclar títulos con IDs numéricos iguales.

La versión final documentará rutas exactas, ejemplos de petición/respuesta y configuración real de funciones en #56.

## AST-025/029/031/035 · Comparación y perfil

- `get_list_detail(p_list uuid)` requiere sesión y rol propietario/miembro activo. Devuelve `list`, `role`, `participants` (`id`, `name`, `username`, `role`) y `titles` (`id`, `item`, `opinions`, `average`, `difference`, `rated_count`). Cada opinión representa el promedio personal de temporadas existentes o la nota por título. No se incluyen invitados pendientes, externos ni títulos fuera de la lista. Sin acceso: `42501`; sin notas: promedio/diferencia `null`.
- `update_own_profile(p_name text, p_username text, p_avatar text default null, p_change_avatar boolean default false)` actualiza únicamente el perfil de `auth.uid()`. Nombre recortado de 1–40 caracteres, handle normalizado válido/único. Cuando se cambia avatar, la ruta debe existir en el bucket privado y prefijo de cuenta; `null` permite retirarlo. Conflicto de usuario: `23505`; datos/ruta inválidos: `22023`.
- Realtime suscribe `public.list_updates` filtrado por `list_id`. El evento solo invalida: no sustituye la lectura autorizada de `get_list_detail`. `ratings` no se publica. El cliente espera la suscripción de Postgres efectiva, concilia al suscribir/reconectar y retira el canal al salir.
- Storage: bucket privado `avatars`, PNG/JPEG/WebP hasta 2 MiB, rutas aleatorias `<uid>/<uuid>.<ext>`. Lectura mediante URL firmada corta, subida/borrado por propietario; sin permiso de sobrescritura. No se guardan URL firmadas en preferencias.
