# Descubrir y filtros

AST-012 y AST-014 cubren la entrada de Descubrir, los resultados y los filtros de catálogo y colección.

- Descubrir carga páginas populares de películas y series de TMDB y animes en tendencia de AniList cuando el buscador está vacío. Seleccionar un tipo consulta la fuente correspondiente. Escribir dos caracteres activa la búsqueda. Restablecer tipo conserva la consulta y limpiar la consulta vuelve a populares del tipo elegido. La colección restablece su propio tipo y texto.
- La tarjeta abre la ficha o guarda y quita directamente de Por ver. Para un título nuevo, la función registra primero los datos verificados del proveedor. Después se guarda con la sesión propia. El marcador se actualiza con la ficha, la colección y la recarga.
- Recomendaciones muestra sugerencias populares del tipo de una de las obras mejor puntuadas, con umbral de 4 estrellas. Excluye títulos ya puntuados, en Por ver o en Favoritas. Con pocas notas muestra el estado correspondiente. La clasificación y explicación por LLM corresponden a AST-015/026.
- Se distinguen carga, vacío y fallo parcial. Reintentar solo consulta las fuentes que fallaron. Una primera página filtrada puede seguir ofreciendo más resultados.

## Separación de series y anime

El backend filtra los listados TMDB de búsqueda y populares por el género Animación (ID 16) cuando el idioma original es japonés, el origen incluye Japón o coinciden país e idioma original de China o Corea del Sur. La animación occidental y las adaptaciones de acción real se mantienen. Se conserva la identidad persistida de títulos ya guardados y el acceso por ficha.

En Todas se aplica además una comprobación entre las páginas cargadas. Si una obra animada de TMDB coincide en año, tipo de publicación y nombre normalizado con una entrada AniList, se conserva AniList. Se tienen en cuenta sus nombres inglés, romaji y nativo. Los proveedores carecen de una correspondencia universal, por lo que una obra con metadatos incompletos o discrepantes puede seguir apareciendo en ambos. No se fusionan notas ni listas existentes.

Referencias del proveedor: [búsqueda de series TMDB](https://developer.themoviedb.org/reference/search-tv), [películas populares](https://developer.themoviedb.org/reference/movie-popular-list), [series populares](https://developer.themoviedb.org/reference/tv-series-popular-list) y [ordenación AniList](https://github.com/AniList/docs/blob/master/docs/reference/enum/mediasort.md).

## Pruebas

- Lint, tipos, build y 63 pruebas unitarias. Se añadieron cobertura de populares, caché, enrutamiento de anime y coincidencias por nombre/año/formato.
- Doce recorridos de Chromium en escritorio y móvil, con Auth y PostgREST locales reales. Catálogo interceptado con fixtures para comprobar filtros, fallo parcial, Por ver y recomendaciones basadas en una nota guardada.
- Nueve integraciones locales de catálogo con Auth, caché y permisos reales.
- Catálogo alojado v3 activo con verificación JWT. Una consulta directa con el adaptador real de AniList obtuvo 20 resultados en tendencia con más páginas y cuatro resultados para Cowboy Bebop. Los casos TMDB de este cambio se probaron con respuestas controladas.
