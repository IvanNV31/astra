# Alcance de entrega de Astra

Alcance confirmado por Iván el 30 de noviembre de 2026: aplicación funcional en dos semanas, incluido calendario. Fecha objetivo: **13 de diciembre de 2026, Panamá**. Esta revisión describe la implementación y sus límites sin reducir los criterios de aceptación.

## Incluido

1. Supabase Auth: registro, confirmación de correo, inicio/cierre, restauración y perfil verificado. AST-054 incorpora el código de ocho dígitos solicitado el 12 de diciembre.
2. Búsqueda y descubrimiento reales de películas, series y anime desde TMDB/AniList mediante backend.
3. Fichas con identidad de proveedor, metadatos, temporadas y acciones personales.
4. Notas de 1–5, pasos de 0,5, eliminación y promedio de temporadas puntuadas.
5. Puntuadas, Por ver, Favoritas, títulos seguidos/Viendo y listas propias persistidas.
6. Listas personales y compartidas: propietario, lector/editor, invitaciones por @usuario, hasta cinco activos contando al propietario.
7. Comparación acotada a la lista: opiniones individuales, promedio y máxima–mínima, con invalidaciones Realtime autorizadas.
8. Recomendaciones según las notas: candidatos reales, orden/explicaciones de Gemini en servidor y selección básica identificada al faltar clave o agotarse cuota.
9. Calendario por cuenta: mes, agenda y fechas disponibles de sus títulos seguidos.
10. PWA: manifest, worker, instalación compatible, shell sin conexión y aviso sobre operaciones que necesitan red.
11. Perfil editable, avatar privado, tema claro/oscuro neutro y reducción de movimiento.
12. Migraciones, RLS, pruebas, CI, despliegue y documentación coherente con lo ejecutado.

La selección básica mantiene utilizable la función durante límites de IA; la aceptación del recorrido con IA sigue requiriendo una respuesta real de Gemini.

## Fuera de esta entrega

- Mundial, deportes y puntuación de partidos.
- Reproductores, salas de cine, visionado en grupo, chat y planes de cine.
- Ritmos para ponerse al día o reprogramación de planes.
- Amigos/seguidores, feed, publicaciones, perfil público y privacidad social configurable.
- Estadísticas de comunidad, resumen anual, rankings y tier lists.
- Administración, importaciones, novedades y configuración avanzada.
- Inglés, plataformas de streaming y TVmaze.
- Push, cron y recordatorios personalizables.
- Cola de escrituras offline, descarga de contenidos o funcionamiento del catálogo sin red.

Auth y RLS son obligatorios para el aislamiento. Las invitaciones se gestionan dentro de Listas. Viendo representa el seguimiento actual; el modelo no almacena progreso por episodio.

## Condición de finalización

Una funcionalidad se considera aceptada cuando consulta/persiste sus datos reales, aplica permisos, representa sus fallos y pasa la validación pertinente en la URL de entrega. Los estados de prueba y los datos locales del wireframe acreditan el desarrollo correspondiente.

Los IDs del backlog se conservan. Se trabaja sobre los issues existentes; no se crean tareas de sustitución. El estado de cada issue se consulta en GitHub y las evidencias se relacionan en [acceptance-criteria.md](acceptance-criteria.md). La publicación de frontend/backend no cierra por sí sola feedback, IA real o instalación física.
