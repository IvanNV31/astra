# Contrato API · borrador

Contrato de integración. El esquema/RLS de #6 está aplicado y #4 implementa inicio/cierre con el SDK de Auth; registro y las restantes operaciones HTTP se integran en sus issues. Las Edge Functions de la tabla todavía no se presentan como desplegadas.

| Operación | Entrada | Salida / autorización |
|---|---|---|
| Auth | Inicio/cierre mediante SDK de Supabase (#4); registro pendiente de #5 | Verificación con `getUser`, restauración/eventos y cierre local; contraseñas fuera del almacenamiento |
| catalog-search | Consulta, tipo, página e idioma español | Resultados normalizados de TMDB/AniList y paginación |
| catalog-detail | Proveedor e ID externo | Ficha, formato, temporadas/fechas verificadas y metadatos disponibles |
| ratings | Sesión, título, temporada aplicable y nota o eliminación | Nota propia persistida y promedio derivado; RLS por cuenta |
| lists / list-items | Lista, título o campos editables | Operaciones permitidas por propietario/miembro; sin duplicados |
| list-invite / respond | Lista y @usuario o respuesta | Invitación/membresía autorizada, límite de participantes atómico |
| list-ratings | ID de lista | Participantes autorizados, notas, promedios y máxima–mínima |
| recommendations | Sesión y parámetros limitados | Candidatos verificables con explicaciones estructuradas del LLM |
| calendar | Sesión e intervalo de fechas | Eventos de los títulos seguidos de la cuenta; fechas y zona horaria |

Las funciones validan parámetros, identidad y permisos. Devuelven errores distinguibles de validación, falta de sesión, acceso denegado, límite, proveedor no disponible y timeout. Una respuesta vacía no equivale a un error ni a una puntuación de cero.

No se aceptan claves privilegiadas del cliente. Las peticiones de catálogo/LLM pasan por backend; sus secretos se documentan por nombre de variable, nunca por valor. Cada respuesta normalizada conserva identidad de proveedor para evitar mezclar títulos con IDs numéricos iguales.

La versión final documentará rutas exactas, ejemplos de petición/respuesta y configuración real de funciones en #56.
