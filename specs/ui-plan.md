# Plan de UI en dos semanas

Petición de Iván: reconstruir primero la UI como wireframe y avanzar pantalla por pantalla. Este plan cubre dos semanas naturales, incluidos los fines de semana, del **30 de noviembre al 13 de diciembre de 2026**, en horario de Panamá. Es una secuencia de trabajo propuesta, no evidencia de trabajo completado ni una garantía de duración.

## Entregable

Un wireframe navegable con la jerarquía, estructura, proporciones y recorridos del prototipo. Se escribirán componentes nuevos, con bloques neutros para imágenes, fixtures locales y simulación de las acciones. Las pantallas condicionales tendrán acceso desde un índice de revisión. Las diferencias móvil/escritorio se conservarán.

La integración con Supabase, TMDB, AniList, LLM, correo, notificaciones reales, Realtime y reproductores queda para una fase posterior. El alcance completo de la app final se decidirá con el inventario; esta fase solo representa la UI. La propuesta estática de ADN queda documentada como propuesta, sin convertirla en una pantalla integrada.

## Semana 1 · 30 de noviembre–6 de diciembre

Arranque técnico, navegación y componentes; autenticación, colección, descubrimiento, fichas, puntuaciones y listas. Cierre: recorrido autenticación simulada → buscar → ficha → puntuar → guardar → compartir/comparar, con datos de prueba.

## Semana 2 · 7–13 de diciembre

Perfil y conexiones, ajustes, comunidad, notificaciones, calendario, planes, ritmos, reproducción, salas, administración, importación, PWA y estados de sistema. Cierre: todas las superficies del inventario accesibles y revisión de navegación y tamaños.

## Secuencia diaria

| Fecha | Issues | Trabajo |
|---|---|---|
| 2026-11-30 | AST-001, AST-002, AST-003, AST-004, AST-005 | Preparar inventario completo y backlog de dos semanas; Inicializar la aplicación para el wireframe; Construir componentes base y navegación móvil/escritorio; inicio de sesión; registro |
| 2026-12-01 | AST-006, AST-007, AST-008, AST-009 | acceso mediante código de correo; recuperación de contraseña; Inicio y colección Puntuadas; títulos Viendo |
| 2026-12-02 | AST-010, AST-011, AST-012, AST-013 | lista Por ver; Favoritas; Descubrir y sus recomendaciones; búsqueda de catálogo |
| 2026-12-03 | AST-014, AST-015, AST-016, AST-017 | filtros de Descubrir; ¿Qué vemos hoy?; ficha de película; ficha de serie y anime |
| 2026-12-04 | AST-018, AST-019, AST-020, AST-021 | puntuación y reseña de película; puntuación de series y episodios; lectura de reseñas y privacidad de título; hub Mis listas |
| 2026-12-05 | AST-022, AST-023, AST-024, AST-025 | crear y editar una lista; añadir títulos a una lista; selector Guardar en listas; detalle de lista personal y compartida |
| 2026-12-06 | AST-026, AST-027, AST-028, AST-029 | lista Ranking; Tier list; compartir lista y gestionar miembros; comparación de puntuaciones en lista |
| 2026-12-07 | AST-030, AST-031, AST-032, AST-033, AST-034 | mi perfil; edición de perfil y recorte de imágenes; favoritas y publicaciones del perfil; perfil público y colección ajena; conexiones y búsqueda de usuarios |
| 2026-12-08 | AST-035, AST-036, AST-037, AST-038, AST-039 | ajustes y preferencias de escritorio; privacidad del perfil; apariencia; idioma y región; accesibilidad |
| 2026-12-09 | AST-040, AST-041, AST-042, AST-043 | preferencias de notificaciones; feed Comunidad; publicar y adjuntar contenido; centro de notificaciones |
| 2026-12-10 | AST-044, AST-045, AST-046, AST-047 | calendario y recordatorios por título; Mis planes y selector de plan; crear una sesión de cine; detalle y reprogramación de plan |
| 2026-12-11 | AST-048, AST-049, AST-050, AST-051 | crear y ajustar ritmo de visionado; detalle de ritmo y progreso; reproducción individual; invitación a sala compartida |
| 2026-12-12 | AST-052, AST-053, AST-054, AST-055 | sala de cine compartida y chat; panel de administración; flujo de importación; instalación PWA |
| 2026-12-13 | AST-056, AST-057, AST-058 | novedades y aviso inicial de notificaciones; evento Mundial 2026; Verificar navegación completa y cerrar el wireframe |

## Cómo se cierra cada issue

- Superficies y variantes incluidas accesibles desde el índice y desde su entrada de producto cuando exista.
- Acción principal y retorno demostrables con fixtures; sin pantallas de destino rotas.
- Estados relevantes revisados, controles etiquetados y diálogo operable con teclado.
- Revisión en móvil y escritorio, captura de evidencia y PR enlazado al issue.
- No declarar integración real donde solo hay simulación.

Si un issue no cabe en su jornada, se reprograma explícitamente en GitHub. No se cierran issues para ajustar artificialmente el calendario. El 14 de diciembre puede utilizarse como margen de correcciones si se conserva la entrega del contexto inicial; no se ha programado una automatización ni un despliegue.

La matriz completa y los enlaces publicados están en [backlog.md](backlog.md); [backlog.json](backlog.json) conserva IDs, fechas sugeridas, dependencias, criterios y referencias verificables.
