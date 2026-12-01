# Alcance de entrega de Astra

Confirmado por Iván el 30 de noviembre de 2026: el calendario se suma al alcance central del proyecto. **Las dos semanas son para terminar la aplicación funcional, no únicamente el wireframe.** Entrega planificada: 13 de diciembre de 2026 (Panamá).

## Incluido

1. Registro, inicio/cierre de sesión y perfil mínimo con Supabase Auth.
2. Búsqueda de películas, series y anime usando TMDB y AniList desde el backend.
3. Ficha de título con datos reales y acciones personales.
4. Notas de 1 a 5 con medias; series/anime por temporada y promedio de temporadas puntuadas.
5. Puntuadas, Por ver, Favoritas y listas creadas por el usuario.
6. Listas compartidas para 2–5 participantes, invitación por @usuario, notas individuales, promedio y diferencia entre opiniones.
7. Recomendaciones basadas en calificaciones: candidatos reales y explicación/orden mediante Edge Function y LLM.
8. Calendario de estrenos/episodios de los títulos seguidos, con mes y agenda.
9. PWA instalable, manifest, service worker y manejo explícito de falta de conexión.
10. Configuración sencilla: nombre, @usuario, claro/oscuro neutros y reducción de movimiento. App en español.
11. Migraciones, RLS, pruebas, CI, despliegue y documentación de lo entregado.

## Fuera de esta entrega

- Mundial, eventos deportivos y puntuación de partidos.
- Reproductores, salas de cine, ver en grupo y chat.
- Planes de cine, reprogramación y ritmos para ponerse al día.
- Amigos/seguidores, solicitudes, feed, publicaciones, perfil público y privacidad social configurable.
- Estadísticas de comunidad, resumen anual, ranking y tier lists.
- Administración, importaciones, novedades de versiones y configuraciones avanzadas.
- Inglés, plataformas de streaming y TVmaze.
- Notificaciones push, cron y recordatorios personalizables: no son necesarios para entregar el calendario.

El aislamiento de datos y los permisos sí son obligatorios, mediante Auth y RLS. Las invitaciones de listas se gestionan dentro de Mis listas, sin añadir una red social ni un centro general de notificaciones.

## Condición de finalización

Una pantalla con mocks solo acredita avance de UI. Una funcionalidad de entrega se considera terminada al persistir/consultar datos reales, aplicar autorización, cubrir sus errores y pasar las pruebas pertinentes en la aplicación desplegada.

Los 58 números del backlog se conservan: 40 tareas activas y 18 cerradas por recorte o duplicidad de alcance. Se reutilizan issues existentes para infraestructura, catálogo, LLM, pruebas y despliegue. No se crean issues de sustitución.
