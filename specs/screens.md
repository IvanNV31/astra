# Inventario de la UI de Astra

Revisión: 30 de noviembre de 2026. Inventario de planificación de la UI de Astra.

Este inventario incluye toda la UI de Astra, también calendario, comunidad, planes, cine, administración y Mundial. Los recortes del documento adjunto inicial no se aplican al inventario ni a la representación de estas pantallas como wireframe solicitada ahora. Esto no decide el alcance de las integraciones reales posteriores.

Una fila identifica una superficie revisable: pantalla, paso, hoja, diálogo, panel o sección relevante. Las pestañas, modos y estados se documentan como variantes. Las variantes móvil/escritorio no se cuentan como pantallas adicionales salvo la estructura general. Una entrada de inventario no equivale necesariamente a una URL.

## Mapa de navegación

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


### AST-004 · inicio de sesión

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-01 | Iniciar sesión | pantalla | Correo y contraseña; visibilidad de contraseña, Google y acceso por código simulados. |


### AST-005 · registro

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-02 | Crear cuenta | pantalla | Usuario, correo, contraseña, confirmación y Google simulado. |


### AST-006 · acceso mediante código de correo

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-03 | Acceso por código | flujo | Solicitud y verificación de seis dígitos; reenvío y cambio de correo. |


### AST-007 · recuperación de contraseña

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| AUTH-04 | Solicitar recuperación | pantalla | Correo y confirmación del envío simulado. |
| AUTH-05 | Verificar recuperación | pantalla | Código, reenvío y error de verificación. |
| AUTH-06 | Cambiar contraseña | pantalla | Nueva contraseña y confirmación; éxito y retorno al login. |


### AST-008 · Inicio y colección Puntuadas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| HOME-01 | Inicio / Puntuadas | pantalla | Inicio y variante de colección compacta; continuar viendo, radar y colección. |
| HOME-02 | Ordenar colección | hoja | Recientes, nota, título y año; selección persistente en sesión. |
| HOME-03 | Tu año en Astra | sección | Resumen anual dentro de Inicio, selector de año y desglose; no es una ruta independiente. |


### AST-009 · títulos Viendo

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| COL-01 | Viendo | pantalla | Filtros, búsqueda y tarjetas de títulos en curso. |


### AST-010 · lista Por ver

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| COL-02 | Por ver | pantalla | Buscador local, filtros y acciones de quitar. |


### AST-011 · Favoritas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| COL-03 | Favoritas de la colección | pantalla | Acceso desde Listas o Inicio, filtros y buscador. |


### AST-012 · Descubrir y sus recomendaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-01 | Descubrir | pantalla | Pestañas Para ti, Tus amigos y Tendencias; selección destacada y carruseles. |


### AST-013 · búsqueda de catálogo

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-02 | Resultados de búsqueda | pantalla | Historial, filtros por tipo, resultados, sin resultados y carga. |


### AST-014 · filtros de Descubrir

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-03 | Filtros de descubrimiento | hoja | Tipo, género, plataforma, país, años, duración y ocultar vistos. |


### AST-015 · ¿Qué vemos hoy?

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| DISC-04 | ¿Qué vemos hoy? | hoja | Tipo, tiempo disponible, plataforma y tres opciones simuladas. |


### AST-016 · ficha de película

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| TITLE-01 | Ficha de película | pantalla | Póster, backdrop, metadatos, sinopsis, acciones, comunidad y amigos. |
| TITLE-02 | Dónde ver | sección | Disponibilidad por país y grupos de plataformas, incluida expansión de más plataformas. |


### AST-017 · ficha de serie y anime

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| TITLE-03 | Ficha de serie / anime | pantalla | Temporadas, episodios, promedios y estado por ver/viendo/vista. |
| TITLE-04 | Información de episodio | hoja | Número, fecha, descripción y estado del episodio. |
| TITLE-05 | Progreso por temporadas | diálogo | Seleccionar temporadas completadas; carga, error y guardar. |


### AST-018 · puntuación y reseña de película

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| RATE-01 | Puntuar película | hoja | RatingSheet móvil y RateModal de escritorio; medias estrellas, reseña y publicación simulada. |


### AST-019 · puntuación de series y episodios

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| RATE-02 | Puntuar serie / anime | hoja | Nota global, por temporada y por episodio; promedio y selector de temporada. |


### AST-020 · lectura de reseñas y privacidad de título

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| RATE-03 | Leer mi reseña | diálogo | Reseña completa y cierre. |
| RATE-04 | Leer reseña de un amigo | diálogo | Avatar, puntuación y contenido; acceso al perfil. |
| RATE-05 | Visibilidad del título | panel | Control expandible en puntuación, con personas y permisos simulados. |


### AST-021 · hub Mis listas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-01 | Mis listas | pantalla | Listas de sistema, propias, compartidas y fijadas. |


### AST-022 · crear y editar una lista

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-02 | Crear lista | pantalla | Nombre, descripción, formato y apariencia. |
| LIST-03 | Editar lista | pantalla | Mismo formulario precargado y permisos de propietario. |
| LIST-04 | Cambiar portada | hoja | Color o foto y previsualización; simular carga. |


### AST-023 · añadir títulos a una lista

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-05 | Seleccionar títulos al crear lista | pantalla | Estado formTitles, selección sobre borrador. |
| LIST-06 | Añadir títulos a lista existente | pantalla | Estado addTitles, búsqueda y selección. |


### AST-024 · selector Guardar en listas

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-07 | Guardar título en listas | hoja | Modo picker desde la ficha, selección de una o varias listas. |


### AST-025 · detalle de lista personal y compartida

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-08 | Detalle de lista colección | pantalla | Propia y compartida; vistas de pósters/filas, portada, filtros, orden y permisos. |


### AST-026 · lista Ranking

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-09 | Detalle de lista ranking | pantalla | Orden numerado; reorganización móvil y escritorio. |


### AST-027 · Tier list

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-10 | Tablero Tier list | pantalla | Niveles S, A, B, C, D y sin clasificar. |
| LIST-11 | Asignar nivel | selector | Selector de tier y movimiento de un título entre niveles. |


### AST-028 · compartir lista y gestionar miembros

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-12 | Compartir y gestionar acceso | pantalla | Buscar @usuario, miembros, invitaciones y niveles de acceso. |


### AST-029 · comparación de puntuaciones en lista

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| LIST-13 | Comparar puntuaciones de participantes | diálogo | Notas por persona, promedio, diferencias, temporadas y recordatorio simulado. |


### AST-030 · mi perfil

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-01 | Mi perfil | pantalla | Avatar, banner, bio, estadísticas, favoritas, actividad y reseñas; móvil/escritorio. |
| PROF-02 | Elegir @usuario por primera vez | formulario | Alta inicial de perfil y validación de usuario. |


### AST-031 · edición de perfil y recorte de imágenes

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-03 | Editar perfil | pantalla | Usuario, nombre, bio, país, géneros, estados de ánimo, plataformas y tipos preferidos. |
| PROF-04 | Ajustar avatar o banner | diálogo | Recorte/posición, subida simulada y selector de gustos. |


### AST-032 · favoritas y publicaciones del perfil

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-05 | Ver todas mis favoritas | pantalla | Vista propia del perfil, filtros y tarjetas. |
| PROF-06 | Ver todas mis publicaciones | pantalla | Listado de actividad/publicaciones con volver. |


### AST-033 · perfil público y colección ajena

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PROF-07 | Perfil de otra persona / colección | pantalla | Perfil público, títulos y publicaciones; variante amigo y perfil restringido. |


### AST-034 · conexiones y búsqueda de usuarios

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SOC-01 | Conexiones | pantalla | Pestañas Solicitudes, Seguidores, Siguiendo y Amigos; buscador e historial. |


### AST-035 · ajustes y preferencias de escritorio

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-01 | Menú de ajustes | pantalla | Grupos de opciones móvil y menú de opciones de escritorio; cerrar sesión. |
| SET-02 | Preferencias de escritorio | pantalla | Vista agrupada de idioma, región, apariencia, accesibilidad e importación condicionada. |


### AST-036 · privacidad del perfil

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-03 | Privacidad | pantalla | Controles de visibilidad de perfil y actividad previstos para el perfil. |


### AST-037 · apariencia

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-04 | Apariencia | pantalla | Tema claro/oscuro con paleta neutra; configuración sencilla en este primer corte. |


### AST-038 · idioma y región

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-05 | Idioma y región | pantalla | Selector EN/ES y país para disponibilidad en plataformas. |


### AST-039 · accesibilidad

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-06 | Accesibilidad | pantalla | Escala de texto, visión del color, reducción de movimiento y opciones visuales de navegación. |


### AST-040 · preferencias de notificaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SET-07 | Notificaciones y recordatorios | pantalla | Permiso, categorías y recordatorios de eventos del calendario. |


### AST-041 · feed Comunidad

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SOC-02 | Comunidad / feed | pantalla | Publicaciones, adjuntos, likes, republicaciones, borrado y paginación simulada. |


### AST-042 · publicar y adjuntar contenido

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SOC-03 | Redactar publicación | panel | Texto, foto, título adjunto y referencia a temporada/episodio. |
| SOC-04 | Elegir título para publicación | selector | Colección propia y búsqueda de catálogo. |


### AST-043 · centro de notificaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SYS-01 | Centro de notificaciones | hoja | Actividad, invitaciones de listas e invitaciones de cine; badge de no leídas. |


### AST-044 · calendario y recordatorios por título

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CAL-01 | Calendario | pantalla | Mes, selección de fecha, agenda, estrenos y alternancia con Mis planes. |
| CAL-02 | Recordatorio de un título | hoja | Por defecto, personalizado o desactivado; anticipaciones. |


### AST-045 · Mis planes y selector de plan

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PLAN-01 | Mis planes | pantalla | Próxima sesión, invitaciones, grupos de planes y ritmos de visionado. |
| PLAN-02 | Elegir tipo de plan | hoja | Crear sesión de cine o ritmo para ponerse al día. |


### AST-046 · crear una sesión de cine

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PLAN-03 | Crear sesión / plan de cine | hoja | Nombre, fecha, hora, título y selección de acompañante. |


### AST-047 · detalle y reprogramación de plan

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PLAN-04 | Detalle de sesión de cine | hoja | Invitado, confirmado, propuestas, rechazado y cancelación; anfitrión/invitado. |
| PLAN-05 | Cambiar o proponer fecha | panel | Formulario contextual de reprogramación y confirmación de cancelación. |


### AST-048 · crear y ajustar ritmo de visionado

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PACE-01 | Crear / ajustar ritmo | hoja | Serie, temporada, fecha inicial, días, hora, minutos y fecha objetivo; selección de inicio. |


### AST-049 · detalle de ritmo y progreso

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| PACE-02 | Detalle de ritmo | hoja | Bloques de episodios, avance, pausado/finalizado y ajuste; confirmar eliminación. |


### AST-050 · reproducción individual

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CINE-01 | Reproducción individual | diálogo | Selección de fuente/servidor, temporada y episodio, continuar y error de reproductor. |


### AST-051 · invitación a sala compartida

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CINE-02 | Invitar a ver juntos | pantalla/diálogo | /cinema/nueva y ruta interceptada; amigo, título y temporada/episodio. |


### AST-052 · sala de cine compartida y chat

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| CINE-03 | Sala de cine compartida | pantalla | /cinema/[id], anfitrión/invitado, espera/listos, controles y siguiente episodio. |
| CINE-04 | Chat de sala | panel | Mensajes, badge, envío simulado y errores; sala cerrada, expirada o abandonada. |


### AST-053 · panel de administración

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| ADMIN-01 | Administración de usuarios | pantalla | Búsqueda de usuario y permiso de importación; acceso restringido a administrador. |


### AST-054 · flujo de importación

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| IMPORT-01 | Entrada a Importar | pantalla | Acceso desde ajustes y estado de permiso. |
| IMPORT-02 | Seleccionar archivo | paso | Entrada CSV/XLSX y sesión pendiente simulada. |
| IMPORT-03 | Mapear columnas | paso | Nombre, tipo, nota y reseña; cabecera y previsualización. |
| IMPORT-04 | Resolver títulos | paso | Progreso y errores simulados. |
| IMPORT-05 | Revisar coincidencias y resultado | paso | Ambiguos, no encontrados, descartar, seleccionar y terminar. |


### AST-055 · instalación PWA

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SYS-02 | Guía de instalación | diálogo | iOS, Android y escritorio; pasos manuales, prompt disponible e instalado. |


### AST-056 · novedades y aviso inicial de notificaciones

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| SYS-03 | Novedades de versión | diálogo | Variante Astra y Astra Cinema según permiso; aviso de actualización. |
| SYS-04 | Aviso inicial de notificaciones | diálogo | Permitir o posponer, sin solicitar permiso real. |


### AST-057 · evento Mundial 2026

| ID | Superficie | Tipo | Variantes y contenido |
|---|---|---|---|
| EVENT-01 | Ficha del Mundial 2026 | variante | Título especial de tipo deportes, partidos por fase y puntuación de partidos. |


## Estados transversales y elementos que no suman pantallas

En cada issue se revisan carga, vacío, error, sin resultados, éxito y permisos cuando apliquen. Toasts, confirmaciones locales, búsqueda/historial, selectores desplegables y controles inline pertenecen a su pantalla. La tarjeta de título, estrellas, avatares, filtros, atribución TMDB y placeholders son componentes reutilizables.

El resumen anual es una sección de Inicio, no una pantalla independiente. La colección de un amigo vive en el perfil ajeno actual. Las recomendaciones viven en Descubrir; no se encontró una ruta independiente de recomendaciones con LLM. AniList no añade una pantalla independiente. El catálogo contiene la variante de deportes/Mundial.

La puntuación tendrá variantes para móvil y escritorio, con controles por título, temporada y episodio.

## Límite de esta revisión

Este inventario es una especificación de planificación. La validación visual y funcional se realizará al implementar cada pantalla; los cambios se incorporarán al mismo documento.
