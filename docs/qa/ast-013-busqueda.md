# AST-013 · Búsqueda real en catálogo

4 de diciembre de 2026, Panamá. Rama `13-busqueda-catalogo`, sobre `3-navegacion-y-estados` (PR #67). La Edge Function de AST-007 ya está alojada. No se crean migraciones ni se cambia su despliegue en esta tarea.

## Comportamiento

Descubrir ofrece búsqueda de películas, series y anime mediante `supabase.functions.invoke("catalog")`, con la sesión del SDK. Se retiran recomendaciones y tendencias de ejemplo de esa superficie. Antes de escribir dos caracteres no se consulta el proveedor. Un debounce de 400 ms agrupa la escritura; cada cambio cancela la petición anterior y un contador descarta respuestas antiguas incluso si el transporte no atiende la cancelación.

Cada origen conserva su página y `hasNextPage`. Cargar más consulta solo los orígenes con continuación, impide doble envío y combina por proveedor/tipo/ID; no se presenta un total que el proveedor no garantiza. Un fallo parcial mantiene los resultados sanos y ofrece reintentar únicamente las fuentes fallidas. Se respeta la espera comunicada por el backend. Una respuesta vacía se distingue de una consulta fallida. Cargar más conserva el foco en el botón disponible o en el resumen de resultados si se alcanza el final.

El historial conserva seis pares consulta/tipo únicamente en memoria de la sesión de la app. Se puede borrar, no se escribe en almacenamiento del navegador y se descarta al desmontar la cuenta. La búsqueda del catálogo y los buscadores de colección mantienen estados separados. La lectura de información utiliza el endpoint de detalle real, con póster 2:3, fallback, sinopsis, metadatos y nota externa identificada como tal. No se muestran notas personales inventadas ni se anuncian terminadas las acciones de #16/#18.

La paleta original ya usada en Perfil se extiende a Descubrir; el radar y los contadores de demo no se muestran en esa superficie. Los temas compartidos restantes conservan #37, la selección de catálogo de #12 y la deduplicación/clasificación transversal de tipos de #14 continúan con sus criterios.

## Pruebas locales

- 53 pruebas de lógica correctas: siete nuevas de debounce, cancelación, respuesta antigua, fallo parcial/reintento, paginación/duplicados, espera y aislamiento del historial; el cliente también rechaza respuestas que no coinciden con proveedor/tipo/página y oculta errores crudos.
- Ocho recorridos nuevos correctos de navegador, cuatro por proyecto móvil/escritorio, con Auth/PostgREST locales reales y respuestas de catálogo controladas mediante rutas explícitas. Cubren UI, paginación, información, regreso de foco, historial, búsqueda local independiente, vacío, fallo parcial y cambio entre dos cuentas.
- Los ocho recorridos de navegación pasaron durante la primera ejecución combinada con búsqueda. Lint, tipos y build estático correctos. CI ejecuta los 50 recorridos juntos.
- Las primeras comprobaciones de error encontraron dos regiones `alert` (la del catálogo y el anunciador de rutas de Next); el test quedó acotado a la región correcta. No fue un fallo del backend.

Las respuestas controladas no se presentan como consultas a los proveedores alojados ni como prueba de su caché. La suite local de backend de AST-007 conserva sus propias verificaciones de permisos/TTL.

## Comprobación alojada real

La compilación pública servida localmente restauró la sesión existente de Iván en Vivaldi. En la pantalla del producto se observaron 41 resultados iniciales para `Dune`, pósters remotos y lectura de la película TMDB 438631: año 2021, 155 minutos, géneros y sinopsis. Escape devolvió el foco a su tarjeta. Cargar más amplió a 81 resultados. La consulta `Cowboy Bebop` con Animes devolvió cuatro títulos de AniList con póster; `zzqxa8943nowhere` devolvió el estado vacío real. Se dejó abierta la sesión y no se modificaron datos personales.

Cinco capturas del área de contenido en `evidencias/06-busqueda/`. Se recortaron las barras/pestañas del navegador y el lateral de identidad, sin alterar resultados. La revisión visual detectó la cabecera distribuida como fila por el estilo compartido; se corrigió su estructura y se repitió la observación antes de capturar. El sitio publicado sigue en #53 y se conserva la condición de uso de AniList documentada en `docs/catalog.md`.
