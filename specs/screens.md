# Inventario de la UI de Astra

Revisión: 30 de noviembre de 2026. Fuente principal: código local en `/Users/ivan/astra`, commit `7a0a973938140fb78447838e685dfa0c3f42524c`. Había cambios locales en `.claude/launch.json` y `output/`; no se modificaron. El código del producto tiene prioridad sobre `ASTRA_PANTALLAS.md` y README, que describen versiones anteriores.

Este inventario incluye toda la UI identificada en el código, también calendario, comunidad, planes, cine, administración y Mundial. Los recortes del documento adjunto inicial no se aplican al inventario ni a la representación de estas pantallas como wireframe solicitada ahora. Esto no decide el alcance de las integraciones reales posteriores.

Una fila identifica una superficie revisable: pantalla, paso, hoja, diálogo, panel o sección relevante. Las pestañas, modos y estados se documentan como variantes. Las variantes móvil/escritorio no se cuentan como pantallas adicionales salvo la estructura general. Una entrada de inventario no equivale necesariamente a una URL.

## Rutas reales

- `/login`: todas las variantes de autenticación.
- `/`: aplicación con vistas internas controladas por estado: `puntuadas`, `viendo`, `porver`, `descubrir`, `favoritas`, `calendario`, `social`, `listas` y `perfil`.
- `/cinema/nueva`: invitación a sala, también presentada como diálogo por una ruta interceptada.
- `/cinema/[id]`: sala compartida.
- `/auth/callback` y `/api/*` son handlers, no pantallas propias.

## Superficies y variantes

### AST-003 · Construir componentes base y navegación móvil/escritorio

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| NAV-01 | Shell móvil | estructura | Header, buscador, tab bar de cinco accesos y volver. |
| NAV-02 | Shell de escritorio | estructura | Riel lateral, contenido central y panel de resumen derecho. |

Fuente: `components/AstraApp.tsx`, `components/DesktopSidePanel.tsx`, `components/StarRow.tsx`, `app/globals.css`.

### AST-004 · inicio de sesión

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-01 | Iniciar sesión | pantalla | Correo y contraseña; visibilidad de contraseña, Google y acceso por código simulados. |

Fuente: `app/login/page.tsx`.

### AST-005 · registro

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-02 | Crear cuenta | pantalla | Usuario, correo, contraseña, confirmación y Google simulado. |

Fuente: `app/login/page.tsx`.

### AST-006 · acceso mediante código de correo

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-03 | Acceso por código | flujo | Solicitud y verificación de seis dígitos; reenvío y cambio de correo. |

Fuente: `app/login/page.tsx`.

### AST-007 · recuperación de contraseña

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-04 | Solicitar recuperación | pantalla | Correo y confirmación del envío simulado. |
| AUTH-05 | Verificar recuperación | pantalla | Código, reenvío y error de verificación. |
| AUTH-06 | Cambiar contraseña | pantalla | Nueva contraseña y confirmación; éxito y retorno al login. |

Fuente: `app/login/page.tsx`.

### AST-008 · Inicio y colección Puntuadas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| HOME-01 | Inicio / Puntuadas | pantalla | Dashboard actual y variante anterior condicionada por dashboard23; continuar viendo, radar y colección. |
| HOME-02 | Ordenar colección | hoja | Recientes, nota, título y año; selección persistente en sesión. |
| HOME-03 | Tu año en Astra | sección | Resumen anual dentro de Inicio, selector de año y desglose; no es una ruta independiente. |

Fuente: `components/AstraApp.tsx`.

### AST-009 · títulos Viendo

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| COL-01 | Viendo | pantalla | Filtros, búsqueda y tarjetas de títulos en curso. |

Fuente: `components/AstraApp.tsx`.

### AST-010 · lista Por ver

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| COL-02 | Por ver | pantalla | Buscador local, filtros y acciones de quitar. |

Fuente: `components/AstraApp.tsx`.

### AST-011 · Favoritas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| COL-03 | Favoritas de la colección | pantalla | Acceso desde Listas o Inicio, filtros y buscador. |

Fuente: `components/AstraApp.tsx`.

### AST-012 · Descubrir y sus recomendaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-01 | Descubrir | pantalla | Pestañas Para ti, Tus amigos y Tendencias; selección destacada y carruseles. |

Fuente: `components/DiscoverExperience.tsx`, `components/AstraApp.tsx`.

### AST-013 · búsqueda de catálogo

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-02 | Resultados de búsqueda | pantalla | Historial, filtros por tipo, resultados, sin resultados y carga. |

Fuente: `components/AstraApp.tsx`, `components/SearchBar.tsx`.

### AST-014 · filtros de Descubrir

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-03 | Filtros de descubrimiento | hoja | Tipo, género, plataforma, país, años, duración y ocultar vistos. |

Fuente: `components/AstraApp.tsx`, `components/DiscoverExperience.tsx`.

### AST-015 · ¿Qué vemos hoy?

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-04 | ¿Qué vemos hoy? | hoja | Tipo, tiempo disponible, plataforma y tres opciones simuladas. |

Fuente: `components/DiscoverExperience.tsx`.

### AST-016 · ficha de película

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| TITLE-01 | Ficha de película | pantalla | Póster, backdrop, metadatos, sinopsis, acciones, comunidad y amigos. |
| TITLE-02 | Dónde ver | sección | Disponibilidad por país y grupos de plataformas, incluida expansión de más plataformas. |

Fuente: `components/AstraApp.tsx`.

### AST-017 · ficha de serie y anime

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| TITLE-03 | Ficha de serie / anime | pantalla | Temporadas, episodios, promedios y estado por ver/viendo/vista. |
| TITLE-04 | Información de episodio | hoja | Número, fecha, descripción y estado del episodio. |
| TITLE-05 | Progreso por temporadas | diálogo | Seleccionar temporadas completadas; carga, error y guardar. |

Fuente: `components/AstraApp.tsx`, `components/SeasonProgressDialog.tsx`.

### AST-018 · puntuación y reseña de película

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| RATE-01 | Puntuar película | hoja | RatingSheet móvil y RateModal de escritorio; medias estrellas, reseña y publicación simulada. |

Fuente: `components/AstraApp.tsx`, `components/StarRow.tsx`.

### AST-019 · puntuación de series y episodios

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| RATE-02 | Puntuar serie / anime | hoja | Nota global, por temporada y por episodio; promedio y selector de temporada. |

Fuente: `components/AstraApp.tsx`.

### AST-020 · lectura de reseñas y privacidad de título

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| RATE-03 | Leer mi reseña | diálogo | Reseña completa y cierre. |
| RATE-04 | Leer reseña de un amigo | diálogo | Avatar, puntuación y contenido; acceso al perfil. |
| RATE-05 | Visibilidad del título | panel | Control expandible en puntuación, con personas y permisos simulados. |

Fuente: `components/AstraApp.tsx`.

### AST-021 · hub Mis listas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-01 | Mis listas | pantalla | Listas de sistema, propias, compartidas y fijadas. |

Fuente: `components/ListsOverlay.tsx`.

### AST-022 · crear y editar una lista

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-02 | Crear lista | pantalla | Nombre, descripción, formato y apariencia. |
| LIST-03 | Editar lista | pantalla | Mismo formulario precargado y permisos de propietario. |
| LIST-04 | Cambiar portada | hoja | Color o foto y previsualización; simular carga. |

Fuente: `components/ListsOverlay.tsx`.

### AST-023 · añadir títulos a una lista

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-05 | Seleccionar títulos al crear lista | pantalla | Estado formTitles, selección sobre borrador. |
| LIST-06 | Añadir títulos a lista existente | pantalla | Estado addTitles, búsqueda y selección. |

Fuente: `components/ListsOverlay.tsx`.

### AST-024 · selector Guardar en listas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-07 | Guardar título en listas | hoja | Modo picker desde la ficha, selección de una o varias listas. |

Fuente: `components/ListsOverlay.tsx`, `components/AstraApp.tsx`.

### AST-025 · detalle de lista personal y compartida

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-08 | Detalle de lista colección | pantalla | Propia y compartida; vistas de pósters/filas, portada, filtros, orden y permisos. |

Fuente: `components/ListsOverlay.tsx`.

### AST-026 · lista Ranking

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-09 | Detalle de lista ranking | pantalla | Orden numerado; reorganización móvil y escritorio. |

Fuente: `components/ListsOverlay.tsx`.

### AST-027 · Tier list

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-10 | Tablero Tier list | pantalla | Niveles S, A, B, C, D y sin clasificar. |
| LIST-11 | Asignar nivel | selector | Selector de tier y movimiento de un título entre niveles. |

Fuente: `components/ListsOverlay.tsx`.

### AST-028 · compartir lista y gestionar miembros

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-12 | Compartir y gestionar acceso | pantalla | Buscar @usuario, miembros, invitaciones y niveles de acceso. |

Fuente: `components/ListsOverlay.tsx`.

### AST-029 · comparación de puntuaciones en lista

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-13 | Comparar puntuaciones de participantes | diálogo | Notas por persona, promedio, diferencias, temporadas y recordatorio simulado. |

Fuente: `components/ListsOverlay.tsx`.

### AST-030 · mi perfil

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-01 | Mi perfil | pantalla | Avatar, banner, bio, estadísticas, favoritas, actividad y reseñas; móvil/escritorio. |
| PROF-02 | Elegir @usuario por primera vez | formulario | Alta inicial de perfil y validación de usuario. |

Fuente: `components/SocialScreen.tsx`.

### AST-031 · edición de perfil y recorte de imágenes

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-03 | Editar perfil | pantalla | Usuario, nombre, bio, país, géneros, estados de ánimo, plataformas y tipos preferidos. |
| PROF-04 | Ajustar avatar o banner | diálogo | Recorte/posición, subida simulada y selector de gustos. |

Fuente: `components/SocialScreen.tsx`.

### AST-032 · favoritas y publicaciones del perfil

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-05 | Ver todas mis favoritas | pantalla | Vista propia del perfil, filtros y tarjetas. |
| PROF-06 | Ver todas mis publicaciones | pantalla | Listado de actividad/publicaciones con volver. |

Fuente: `components/SocialScreen.tsx`.

### AST-033 · perfil público y colección ajena

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-07 | Perfil de otra persona / colección | pantalla | Perfil público, títulos y publicaciones; variante amigo y perfil restringido. |

Fuente: `components/SocialScreen.tsx`.

### AST-034 · conexiones y búsqueda de usuarios

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SOC-01 | Conexiones | pantalla | Pestañas Solicitudes, Seguidores, Siguiendo y Amigos; buscador e historial. |

Fuente: `components/SocialScreen.tsx`.

### AST-035 · ajustes y preferencias de escritorio

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-01 | Menú de ajustes | pantalla | Grupos de opciones móvil y menú de opciones de escritorio; cerrar sesión. |
| SET-02 | Preferencias de escritorio | pantalla | Vista agrupada de idioma, región, apariencia, accesibilidad e importación condicionada. |

Fuente: `components/SocialScreen.tsx`.

### AST-036 · privacidad del perfil

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-03 | Privacidad | pantalla | Controles de visibilidad de perfil y actividad según el prototipo. |

Fuente: `components/SocialScreen.tsx`.

### AST-037 · apariencia

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-04 | Apariencia | pantalla | Tema claro/oscuro y paletas Arturo, Sol, Antares, Vega, Sirio y Zubén. |

Fuente: `components/SocialScreen.tsx`.

### AST-038 · idioma y región

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-05 | Idioma y región | pantalla | Selector EN/ES y país para disponibilidad en plataformas. |

Fuente: `components/SocialScreen.tsx`.

### AST-039 · accesibilidad

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-06 | Accesibilidad | pantalla | Escala de texto, visión del color, reducción de movimiento y opciones visuales de navegación. |

Fuente: `components/SocialScreen.tsx`.

### AST-040 · preferencias de notificaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-07 | Notificaciones y recordatorios | pantalla | Permiso, categorías y recordatorios de eventos del calendario. |

Fuente: `components/SocialScreen.tsx`.

### AST-041 · feed Comunidad

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SOC-02 | Comunidad / feed | pantalla | Publicaciones, adjuntos, likes, republicaciones, borrado y paginación simulada. |

Fuente: `components/FeedScreen.tsx`, `components/AstraApp.tsx`.

### AST-042 · publicar y adjuntar contenido

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SOC-03 | Redactar publicación | panel | Texto, foto, título adjunto y referencia a temporada/episodio. |
| SOC-04 | Elegir título para publicación | selector | Colección propia y búsqueda de catálogo. |

Fuente: `components/FeedScreen.tsx`.

### AST-043 · centro de notificaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SYS-01 | Centro de notificaciones | hoja | Actividad, invitaciones de listas e invitaciones de cine; badge de no leídas. |

Fuente: `components/NotificationsCenter.tsx`.

### AST-044 · calendario y recordatorios por título

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CAL-01 | Calendario | pantalla | Mes, selección de fecha, agenda, estrenos y alternancia con Mis planes. |
| CAL-02 | Recordatorio de un título | hoja | Por defecto, personalizado o desactivado; anticipaciones. |

Fuente: `components/AstraApp.tsx`.

### AST-045 · Mis planes y selector de plan

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PLAN-01 | Mis planes | pantalla | Próxima sesión, invitaciones, grupos de planes y ritmos de visionado. |
| PLAN-02 | Elegir tipo de plan | hoja | Crear sesión de cine o ritmo para ponerse al día. |

Fuente: `components/MyPlans.tsx`.

### AST-046 · crear una sesión de cine

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PLAN-03 | Crear sesión / plan de cine | hoja | Nombre, fecha, hora, título y selección de acompañante. |

Fuente: `components/CinemaPlans.tsx`.

### AST-047 · detalle y reprogramación de plan

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PLAN-04 | Detalle de sesión de cine | hoja | Invitado, confirmado, propuestas, rechazado y cancelación; anfitrión/invitado. |
| PLAN-05 | Cambiar o proponer fecha | panel | Formulario contextual de reprogramación y confirmación de cancelación. |

Fuente: `components/CinemaPlans.tsx`.

### AST-048 · crear y ajustar ritmo de visionado

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PACE-01 | Crear / ajustar ritmo | hoja | Serie, temporada, fecha inicial, días, hora, minutos y fecha objetivo; selección de inicio. |

Fuente: `components/CatchUpPlans.tsx`.

### AST-049 · detalle de ritmo y progreso

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PACE-02 | Detalle de ritmo | hoja | Bloques de episodios, avance, pausado/finalizado y ajuste; confirmar eliminación. |

Fuente: `components/CatchUpPlans.tsx`.

### AST-050 · reproducción individual

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CINE-01 | Reproducción individual | diálogo | Selección de fuente/servidor, temporada y episodio, continuar y error de reproductor. |

Fuente: `components/MoviePlayback.tsx`.

### AST-051 · invitación a sala compartida

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CINE-02 | Invitar a ver juntos | pantalla/diálogo | /cinema/nueva y ruta interceptada; amigo, título y temporada/episodio. |

Fuente: `components/CinemaRoomInvite.tsx`, `components/CinemaInviteDialog.tsx`, `app/(app)/cinema/nueva/page.tsx`, `app/(app)/@cinema/(.)cinema/nueva/page.tsx`.

### AST-052 · sala de cine compartida y chat

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CINE-03 | Sala de cine compartida | pantalla | /cinema/[id], anfitrión/invitado, espera/listos, controles y siguiente episodio. |
| CINE-04 | Chat de sala | panel | Mensajes, badge, envío simulado y errores; sala cerrada, expirada o abandonada. |

Fuente: `components/CinemaRoom.tsx`, `app/(app)/cinema/[id]/page.tsx`.

### AST-053 · panel de administración

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| ADMIN-01 | Administración de usuarios | pantalla | Búsqueda de usuario y permiso de importación; acceso restringido a administrador. |

Fuente: `components/SocialScreen.tsx`.

### AST-054 · flujo de importación

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| IMPORT-01 | Entrada a Importar | pantalla | Acceso desde ajustes y estado de permiso. |
| IMPORT-02 | Seleccionar archivo | paso | Entrada CSV/XLSX y sesión pendiente simulada. |
| IMPORT-03 | Mapear columnas | paso | Nombre, tipo, nota y reseña; cabecera y previsualización. |
| IMPORT-04 | Resolver títulos | paso | Progreso y errores simulados. |
| IMPORT-05 | Revisar coincidencias y resultado | paso | Ambiguos, no encontrados, descartar, seleccionar y terminar. |

Fuente: `components/ImportDialog.tsx`, `components/SocialScreen.tsx`.

### AST-055 · instalación PWA

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SYS-02 | Guía de instalación | diálogo | iOS, Android y escritorio; pasos manuales, prompt disponible e instalado. |

Fuente: `components/InstallTutorial.tsx`.

### AST-056 · novedades y aviso inicial de notificaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SYS-03 | Novedades de versión | diálogo | Variante Astra y Astra Cinema según permiso; aviso de actualización. |
| SYS-04 | Aviso inicial de notificaciones | diálogo | Permitir o posponer, sin solicitar permiso real. |

Fuente: `components/ReleaseNotesModal.tsx`, `components/AstraApp.tsx`.

### AST-057 · evento Mundial 2026

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| EVENT-01 | Ficha del Mundial 2026 | variante | Título especial de tipo deportes, partidos por fase y puntuación de partidos. |

Fuente: `components/AstraApp.tsx`, `lib/worldCup2026.ts`.

## Estados transversales y elementos que no suman pantallas

En cada issue se revisan carga, vacío, error, sin resultados, éxito y permisos cuando apliquen. Toasts, confirmaciones locales, búsqueda/historial, selectores desplegables y controles inline pertenecen a su pantalla. La tarjeta de título, estrellas, avatares, filtros, atribución TMDB y placeholders son componentes reutilizables.

El resumen anual es una sección de Inicio, no una pantalla independiente. La colección de un amigo vive en el perfil ajeno actual. Las recomendaciones viven en Descubrir; no se encontró una ruta independiente de recomendaciones con LLM. AniList no añade una pantalla independiente. El catálogo contiene la variante de deportes/Mundial.

Hay dos implementaciones de puntuación: `RatingSheet` móvil y `RateModal` de escritorio, además de paneles dentro de la ficha. El selector de series permite puntuación global, por temporada y por episodio. `FeedScreen.NotificationBell` es una implementación anterior exportada sin consumidores identificados; la UI activa usa `NotificationsCenter`. No se programa una segunda campana duplicada.

## Propuestas y otros archivos fuera de la navegación del producto

- `public/propuestas/adn-cinematografico.html`: propuesta estática «Mi ADN cinematográfico», con diálogos de privacidad, compartir tarjeta y próxima sesión. Existe como demo, pero no está integrada en la app. Se inventaría aquí; no se incorpora como una funcionalidad ya existente del producto.
- `public/propuestas/planes-de-cine.html`: propuesta estática de Calendario/Mis planes/Ponerme al día. Incluye diálogos de creación, detalle, selector de película, reprogramación, cine, recordatorio y ritmos. Sus equivalentes integrados se cubren en CAL/PLAN/PACE/CINE; no se duplican.
- `public/propuestas/mis-planes-propuesta.md`: documento de propuesta, no pantalla.
- `output/mannys-redesign/index.html`: demo de un taller automotriz ajeno a Astra; no corresponde al producto.
- `tests/*/fixture.jsx`: escenarios de prueba, no pantallas adicionales del producto.
- PNGs en `generated_images/` y `output/astra-3.0/`: material visual, no pantallas navegables.
- Las variantes restringidas por `dashboard23`, permisos de cine, rol de administrador y permiso de importación deben poder previsualizarse con fixtures, sin alterar cuentas reales.

## Límite de esta revisión

Inventario realizado mediante inspección estática del código y documentos locales. Todavía no se ejecutó ni verificó visualmente el prototipo autenticado. La revisión visual de cada pantalla se realizará al desarrollar su issue; cualquier diferencia se añadirá al mismo inventario.
