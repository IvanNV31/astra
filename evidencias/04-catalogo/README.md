# 04 · Catálogo alojado · AST-007

Capturas del 3 de diciembre de 2026 (Panamá), obtenidas en Vivaldi durante una única ejecución completa de la revisión local del backend. Auth, Edge Function, caché y proveedores alojados reales. Se observaron 18 consultas correctas y se conservó abierta la sesión.

| Archivo | Evidencia |
|---|---|
| `01-proveedores-alojados.png` | Resumen de 18 comprobaciones y búsqueda/detalle TMDB y AniList, con miss/hit |
| `02-paginacion-y-vacio.png` | Continuación de la misma tabla: página 2, idioma en-US y búsquedas vacías cacheadas |

Se recortaron únicamente las barras del navegador y pestañas ajenas al proyecto; los resultados no se modificaron. La tabla pertenece a una herramienta de QA local, no a la pantalla final de búsqueda de Astra. El siguiente build elimina la herramienta de la exportación. Errores provocados y pruebas de permisos conservan su evidencia local en [el registro de QA](../../docs/qa/ast-007-catalogo.md); no están simulados en estas capturas.
