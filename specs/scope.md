# Alcance de entrega de Astra

Alcance confirmado por Iván el 30 de noviembre de 2026: aplicación funcional en dos semanas, incluido calendario. Fecha objetivo inicial: **13 de diciembre de 2026, Panamá**; entrega académica: **16 de diciembre de 2026**. Esta revisión describe la implementación y sus límites sin reducir los criterios de aceptación.

## Incluido

1. Supabase Auth: registro, confirmación de correo, inicio/cierre, restauración y perfil verificado. AST-054 incorpora el código de ocho dígitos solicitado el 12 de diciembre.
2. Búsqueda y descubrimiento reales de películas, series y anime desde TMDB/AniList mediante backend.
3. Fichas con identidad de proveedor, metadatos, temporadas y acciones personales.
4. Notas de 1–5, pasos de 0,5, eliminación, puntuación por episodio y promedios personales exactos.
5. Puntuadas, Por ver, Favoritas, títulos seguidos/Viendo y listas propias persistidas.
6. Listas personales y compartidas: propietario, lector/editor, invitaciones por @usuario, hasta cinco activos contando al propietario; portadas privadas subidas por el propietario.
7. Comparación acotada a la lista: opiniones individuales, promedio y máxima–mínima, con invalidaciones Realtime autorizadas.
8. Recomendaciones según las notas: candidatos reales, orden/explicaciones de Gemini en servidor y selección básica identificada al faltar clave o agotarse cuota.
9. Calendario por cuenta: mes, agenda y fechas disponibles de sus títulos seguidos.
10. PWA: manifest, worker, instalación compatible, shell sin conexión y aviso sobre operaciones que necesitan red.
11. Perfil editable, avatar privado, ES/EN, claro/oscuro, seis temas de color y controles de accesibilidad incorporados en AST-058.
12. Centro de avisos y soporte Web Push para estrenos, episodios e invitaciones, sujeto a permiso y configuración.
13. Migraciones, RLS, pruebas, CI, despliegue y documentación coherente con lo ejecutado.
14. Amigos por @usuario (solicitud, aceptar/rechazar, quitar), notas y comentarios de amistades aceptadas por título y en su perfil, comentario propio por título y nota general de Astra (media de todas las cuentas, un voto por persona) sin necesidad de amistad. Incorporado el 17 de diciembre por petición de Iván.

Episodios, portadas, idiomas, avisos y opciones actuales se incorporaron después del alcance inicial en AST-058 por feedback de Iván. Las sinopsis de AniList y explicaciones de IA no se traducen íntegramente por el selector. La selección básica se identifica como tal; la observación real de IA y sus límites se registran en [aceptación](acceptance-criteria.md).

El anime se busca primero en TMDB, como una ficha con temporadas y episodios. Solo una primera página de búsqueda anime vacía activa la búsqueda de reserva en AniList; un error o Descubrir no activa esa reserva. Las fichas AniList existentes conservan sus identidades y notas, sin migración ni fusión automática. La ficha de escritorio se presenta a pantalla completa, con banner ancho y temporadas en lista; imágenes privadas optimizadas y firmas reutilizables por cuenta.

## Fuera de esta entrega

- Mundial, deportes y puntuación de partidos.
- Reproductores, salas de cine, visionado en grupo, chat y planes de cine.
- Ritmos para ponerse al día o reprogramación de planes.
- Feed, publicaciones, seguidores, perfil público y privacidad social configurable.
- Resumen anual, rankings y tier lists.
- Administración, importaciones y ajustes adicionales no implementados del diseño original.
- Plataformas de streaming y TVmaze.
- Recordatorios arbitrarios, planes de cine y programación personalizada por usuario.
- Cola de escrituras offline, descarga de contenidos o funcionamiento del catálogo sin red.

Auth y RLS son obligatorios para el aislamiento. Las invitaciones se gestionan dentro de Listas. Viendo representa el seguimiento actual. `episode_ratings` registra episodios puntuados; no es un sistema de reproducción ni un campo separado de episodio visto.

## Condición de finalización

Una funcionalidad se considera aceptada cuando consulta/persiste sus datos reales, aplica permisos, representa sus fallos y pasa la validación pertinente en la URL de entrega. Los estados de prueba y los datos locales del wireframe acreditan el desarrollo correspondiente.

Los IDs del backlog se conservan. Se trabaja sobre los issues existentes; no se crean tareas de sustitución. El estado de cada issue se consulta en GitHub y las evidencias se relacionan en [acceptance-criteria.md](acceptance-criteria.md). La publicación de frontend/backend no cierra por sí sola feedback, IA real o instalación física.
