# 06 · Búsqueda real · AST-013

4 de diciembre de 2026, Panamá. Capturas en Vivaldi del producto servido localmente y conectado a Auth, Edge Function y proveedores alojados reales. Se usa la sesión existente, sin modificar datos personales.

| Captura | Resultado observado |
|---|---|
| `01-dune-alojado.png` | 41 resultados iniciales para Dune y pósters reales |
| `02-informacion-alojada.png` | Información de TMDB 438631: póster, sinopsis, géneros, duración y nota externa |
| `03-anime-alojado.png` | Cuatro resultados de Cowboy Bebop en AniList |
| `04-paginacion-alojada.png` | La misma búsqueda de Dune ampliada a 81 resultados |
| `05-vacio-alojado.png` | Consulta de anime sin coincidencias, sin error de proveedor |

Las imágenes recortan el navegador y el lateral de identidad para centrarse en contenido; no se alteraron datos ni se simularon estos resultados. La adaptación móvil, las cancelaciones y los errores provocados conservan pruebas automatizadas locales con fixtures explícitos. Alcance y límites en [QA de búsqueda](../../docs/qa/ast-013-busqueda.md).
