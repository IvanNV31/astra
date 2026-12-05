# 07 · Fichas, notas y colección

Fecha: 4 de diciembre de 2026 (Panamá). AST-008, AST-016, AST-017, AST-018 y AST-019.

| Captura | Qué muestra | Origen de los datos |
|---|---|---|
| `01-puntuadas-escritorio.png` | Inicio con tres títulos, conteos, notas, filtros y orden por año | Supabase local real; títulos de proveedor de prueba |
| `02-temporadas-escritorio.png` | Dos notas guardadas, promedio 4,3 y seguimiento activo | Auth/PostgREST/RPC/RLS locales reales; temporadas de prueba |
| `03-puntuadas-movil.png` | La misma colección en móvil | Supabase local real; títulos de prueba |
| `04-temporadas-movil.png` | Parte desplazada de la ficha móvil, notas y seguimiento | Supabase local real; temporadas de prueba |
| `05-sin-puntuadas.png` | Colección vacía después de quitar la última nota | Eliminación real local; favoritos y listas se conservan |
| `06-ficha-pelicula-alojada.png` | Dune (2021), póster, sinopsis y acciones personales | TMDB real mediante `catalog` versión 2 y proyecto alojado |
| `07-ficha-serie-alojada.png` | Dune: La profecía, especiales y temporadas reales disponibles | TMDB real mediante backend alojado |

Las cinco primeras son capturas directas de Chromium durante los E2E, sin retoques. Los pósters ausentes son deliberados para comprobar el fallback 2:3. Las dos últimas se capturaron en Vivaldi con el frontend local conectado al proyecto alojado, sin alterar las notas, favoritos, listas o seguimiento de Iván. Se recortó únicamente la interfaz del navegador y la barra lateral: desde `(525,166)`, ancho original menos 525 y alto original menos 236. No se modificó contenido de la aplicación.

También se comprobó visualmente la ficha real de Cowboy Bebop (AniList 1, 26 episodios) y la de su película (AniList 5, formato de valoración por título). Las escrituras y eliminación de notas se validaron con cuentas temporales locales; no se presentan esas escrituras como probadas en una cuenta alojada.

Comandos y límites: `docs/qa/ast-018-calificaciones.md`. El frontend mostrado no implica un despliegue en Vercel.
