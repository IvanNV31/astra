# Fichas, calificaciones y colección personal

Issues existentes: AST-016, AST-017, AST-018, AST-019 y AST-008. La búsqueda procede de AST-013. Esta entrega conecta Inicio/Puntuadas, fichas de catálogo, notas por título/temporada y acciones personales a Supabase.

## Comportamiento

- La ficha consulta el proveedor mediante `catalog`. El backend registra su respuesta normalizada, nunca metadatos enviados por el navegador. Identidad estable por proveedor/tipo/ID y UUID de temporada; abrir de nuevo la ficha no duplica títulos ni temporadas. Solo `service_role` ejecuta `register_catalog_title`.
- Películas: una nota personal de 1 a 5, con pasos de 0,5. Guardar confirma la escritura antes de cambiar la nota mostrada. Quitar elimina la fila. El RPC `set_personal_rating` usa el usuario de Auth y conserva RLS, restricciones y permisos de columnas; el cliente no puede elegir un propietario.
- Series TMDB: unidades proporcionadas por `seasons`, incluidos especiales si el proveedor los devuelve. Una nota por temporada y cuenta. El promedio suma exclusivamente notas existentes; conserva precisión completa y se presenta con un decimal (`3,5` y `5` → `4,25`, mostrado `4,3`). Sin notas se muestra «Sin puntuar».
- Anime: ver la decisión de modelo más abajo. No se inventan temporadas ni se puntúan episodios.
- Favoritas y listas son independientes de las notas. Puntuar retira Por ver dentro de la misma transacción; quitar una nota no vuelve a añadirlo. La UI impide añadir a Por ver un título ya puntuado. Seguir para calendario es una marca real independiente de la nota; la consulta de fechas del calendario permanece pendiente.
- Mis listas permite crear una lista personal real y abrir su contenido; la ficha añade/quita el título de esas listas. Esto cubre el enlace requerido por AST-016. No declara terminados los issues completos de administración, invitaciones o comparación de listas.
- Inicio muestra conteos reales y Puntuadas derivada de notas. Busca sin distinguir tildes, combina tipo y consulta y ordena por actualización, nota, nombre o año. La preferencia de orden dura la sesión de esa cuenta, incluso al recargar; solo esa preferencia se guarda en `sessionStorage`, nunca notas o títulos. Las lecturas personales se paginan en bloques de 500 y los títulos se consultan por sus IDs, evitando el límite implícito de PostgREST.
- Carga, cuenta nueva, fallo de lectura y fallo de escritura tienen estados explícitos. Un guardado sin confirmación bloquea otra escritura hasta volver a consultar. Al cambiar de cuenta se abortan lecturas y se descartan resultados tardíos y memoria anterior. La ficha se cierra con Escape y conserva el foco; si desaparece su tarjeta al quitar la última nota, vuelve al encabezado de la colección.

## Modelo de AniList (AST-017)

La documentación de [Media](https://docs.anilist.co/reference/object/media) describe `format` como formato de publicación, mientras `season`/`seasonYear` representan la estación y año del estreno. **No son números de temporada de una serie.** Los formatos se documentan en [MediaFormat](https://docs.anilist.co/reference/enum/mediaformat).

Decisión de Astra: una entrada AniList de formato `MOVIE` se puntúa por título. Para las demás entradas, esa publicación es una unidad de valoración con su ID real, nombre real y `season_number = NULL`; la ficha dice «Entrada de AniList». Las continuaciones se encuentran y valoran como entradas separadas. No se agrupan como franquicia ni se asignan equivalencias a temporadas de TMDB. Si falta el formato se conserva esta unidad sin numeración; no se deduce un largometraje por su duración. El promedio de una entrada con una sola unidad coincide con su nota.

Las temporadas registradas conservan sus IDs y notas si un proveedor deja de incluirlas en una actualización; no se borran valoraciones personales durante una consulta de catálogo.

## Validación ejecutada

- `npm run lint`, `npm run typecheck`, `npm test`: 59 pruebas unitarias, incluidas validación de notas, promedio, búsqueda/orden estable y cambio de cuenta durante una escritura.
- `npm run db:lint`: sin errores. `npm run db:test`: 160 aserciones pgTAP en PostgreSQL real, con fixtures que se revierten. Incluyen notas fuera de rango, cuartos de estrella, unidad incorrecta, FK de temporada, eliminación, privacidad, escritura ajena y registro de catálogo reservado al backend.
- `npm run test:catalog`: 9 integraciones con Auth/PostgREST/RPC reales locales. Incluye registro repetido y desde caché, rechazo de registro desde cliente y ocho escrituras concurrentes de la misma nota sin duplicados. Las respuestas de TMDB/AniList en estas pruebas son fixtures explícitos.
- `npm run test:auth`: 60 recorridos completos en Chromium, móvil y escritorio. Los 10 nuevos comprueban alta/edición/borrado de notas, recarga, temporadas y anime, promedios, favoritos/Por ver/listas, búsqueda y orden, carga, error/reintento y separación de cuentas. Auth, notas, listas y RLS son locales reales; las respuestas de catálogo están interceptadas con fixtures registrados mediante el backend de pruebas.
- Tras los ajustes finales de preferencia de orden y foco pasaron los 18 recorridos de colección y navegación. Tras fijar las escrituras a su sesión de origen, pasaron además los 10 flujos de colección. Ver resultados del PR para el estado final de CI.

Capturas locales y distinción entre fixtures de proveedor y datos reales: `evidencias/07-calificaciones/README.md`.

## Límites

No se declara probado un proveedor real mediante las respuestas interceptadas. El calendario de fechas, recomendaciones, listas compartidas y publicación de la aplicación siguen en sus issues. La migración y función alojadas se verifican por separado; publicar backend no equivale a publicar el frontend en Vercel. AST-014 sigue pendiente para resolver la clasificación/exclusión de anime en resultados de TMDB.


## Comprobación alojada

Se aplicó únicamente la quinta migración después de un `db push --dry-run` que identificó ese único archivo. `migration list` confirma las cinco versiones locales/alojadas. `catalog` está ACTIVE, versión 2 y `verify_jwt: true`. No se cambiaron Auth, SMTP ni secretos.

Con la sesión existente en Vivaldi, el frontend de `127.0.0.1:4173` cargó la ficha TMDB 438631 (Dune, 2021, 155 min), TMDB 90228 (Dune: La profecía, especiales y temporadas 1/2), AniList 1 (Cowboy Bebop, entrada de 26 episodios) y AniList 5 (película valorable por título). Los controles personales se habilitaron después del registro real en el backend. No se guardaron ni quitaron notas de Iván para esta comprobación: las escrituras se validaron con cuentas locales temporales, con el mismo RPC y RLS.
