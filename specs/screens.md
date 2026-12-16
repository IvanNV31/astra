# Pantallas de la entrega de Astra

Este inventario corresponde al alcance confirmado de la aplicación funcional. No es un plan de dos semanas dedicadas solo a UI. Pantallas, datos, permisos y validación se desarrollan en los issues vinculados.

| ID | Superficie | Variantes / comportamiento | Issue |
|---|---|---|---|
| NAV-01 | Shell móvil | Header, buscador, tab bar de cinco accesos y volver. | [#3](https://github.com/IvanNV31/astra/issues/3) |
| NAV-02 | Shell de escritorio | Riel lateral, contenido central y panel de resumen derecho. | [#3](https://github.com/IvanNV31/astra/issues/3) |
| AUTH-01 | Iniciar/cerrar sesión | Correo y contraseña con Supabase Auth; sesión persistente y cierre seguro. | [#4](https://github.com/IvanNV31/astra/issues/4) |
| AUTH-02 | Registro | Nombre, @usuario, correo/contraseña, perfil y confirmación por código. | [#5](https://github.com/IvanNV31/astra/issues/5) |
| HOME-01 | Inicio / Puntuadas | Colección y notas propias, con estados de carga/vacío/error. | [#8](https://github.com/IvanNV31/astra/issues/8) |
| HOME-02 | Ordenar colección | Recientes, nota, título y año; selección persistente en sesión. | [#8](https://github.com/IvanNV31/astra/issues/8) |
| COL-01 | Viendo | Filtros, búsqueda y tarjetas de títulos en curso. | [#9](https://github.com/IvanNV31/astra/issues/9) |
| COL-02 | Por ver | Buscador local, filtros y acciones de quitar. | [#10](https://github.com/IvanNV31/astra/issues/10) |
| COL-03 | Favoritas de la colección | Acceso desde Listas o Inicio, filtros y buscador. | [#11](https://github.com/IvanNV31/astra/issues/11) |
| DISC-01 | Descubrir | Catálogo real, acceso a búsqueda, fichas y recomendaciones. | [#12](https://github.com/IvanNV31/astra/issues/12) |
| DISC-02 | Resultados de búsqueda | Historial, filtros por tipo, resultados, sin resultados y carga. | [#13](https://github.com/IvanNV31/astra/issues/13) |
| DISC-03 | Filtros de tipo | Todas / Películas / Series / Animes; sin plataformas de streaming. | [#14](https://github.com/IvanNV31/astra/issues/14) |
| DISC-04 | Recomendaciones personales | Candidatos reales ordenados y explicados por el servicio LLM. | [#15](https://github.com/IvanNV31/astra/issues/15) |
| TITLE-01 | Ficha de película | Información real, sinopsis y acciones personales; sin comunidad ni reproductor. | [#16](https://github.com/IvanNV31/astra/issues/16) |
| TITLE-03 | Ficha de serie / anime | Temporadas, promedio propio y seguimiento para calendario. | [#17](https://github.com/IvanNV31/astra/issues/17) |
| RATE-01 | Puntuar película | Valoración móvil/escritorio de medias estrellas, persistida; edición y eliminación. | [#18](https://github.com/IvanNV31/astra/issues/18) |
| RATE-02 | Puntuar temporadas | Hoja «Tu valoración»: temporada/episodio y promedio, incorporados en AST-058. | [#19](https://github.com/IvanNV31/astra/issues/19) |
| LIST-01 | Mis listas | Colecciones del sistema, listas propias y compartidas e invitaciones. | [#21](https://github.com/IvanNV31/astra/issues/21) |
| LIST-02 | Crear lista | Nombre, descripción, selección inicial y foto de portada privada. | [#22](https://github.com/IvanNV31/astra/issues/22) |
| LIST-03 | Editar lista | Formulario precargado; propietario cambia o quita la portada. | [#22](https://github.com/IvanNV31/astra/issues/22) |
| LIST-05 | Seleccionar títulos al crear lista | Estado formTitles, selección sobre borrador. | [#23](https://github.com/IvanNV31/astra/issues/23) |
| LIST-06 | Añadir títulos a lista existente | Estado addTitles, búsqueda y selección. | [#23](https://github.com/IvanNV31/astra/issues/23) |
| LIST-07 | Guardar título en listas | Modo picker desde la ficha, selección de una o varias listas. | [#24](https://github.com/IvanNV31/astra/issues/24) |
| LIST-08 | Detalle de lista colección | Propia/compartida; títulos, filtros, orden, acciones autorizadas y comparación. | [#25](https://github.com/IvanNV31/astra/issues/25) |
| LIST-12 | Compartir y gestionar acceso | Buscar @usuario, miembros, invitaciones y niveles de acceso. | [#28](https://github.com/IvanNV31/astra/issues/28) |
| LIST-13 | Comparar puntuaciones de lista compartida | Notas individuales, promedio exacto y diferencia máxima–mínima. | [#29](https://github.com/IvanNV31/astra/issues/29) |
| PROF-01 | Perfil mínimo | Avatar, nombre, @usuario, configuración y cerrar sesión. | [#30](https://github.com/IvanNV31/astra/issues/30) |
| PROF-03 | Editar perfil básico | Nombre, usuario y avatar; sin gustos, banner ni bio. | [#31](https://github.com/IvanNV31/astra/issues/31) |
| SET-01 | Configuración sencilla | Nombre/usuario, Notificaciones, Apariencia, ES/EN, Accesibilidad e Instalar. | [#35](https://github.com/IvanNV31/astra/issues/35) |
| SET-04 | Tema claro/oscuro | Modo claro/oscuro, seis temas y preferencia del dispositivo. | [#37](https://github.com/IvanNV31/astra/issues/37) |
| SET-06 | Reducir movimiento y acceso por teclado | Opción sencilla dentro de Configuración y validación transversal. | [#39](https://github.com/IvanNV31/astra/issues/39) |
| CAL-01 | Calendario y agenda | Estrenos reales de títulos seguidos y centro de avisos; sin planes de cine. | [#44](https://github.com/IvanNV31/astra/issues/44) |
| SYS-02 | Guía de instalación | iOS, Android y escritorio; pasos manuales, prompt disponible e instalado. | [#55](https://github.com/IvanNV31/astra/issues/55) |

## Navegación

Inicio, Mis listas, Calendario, Descubrir y Perfil comparten shell adaptable. Por ver, Favoritas y Viendo son colecciones derivadas. Crear/editar/compartir listas y los formularios de puntuar conservan su contexto. Opciones incorpora las subpantallas aprobadas después en AST-058.

Las variantes de carga, vacío, error, sin resultados y acceso denegado pertenecen a su pantalla, sin multiplicar issues. Las imágenes son bloques en el wireframe y datos reales del catálogo en la entrega.

Las notas de serie/anime incluyen episodios y media por temporada. El soporte push se configura desde Opciones y requiere permiso/infraestructura; no añade planes de cine, comunidad, deportes, feed, salas ni administración.

## Estado actual

La ficha de escritorio usa pantalla completa, banner a todo el ancho y temporadas en lista vertical; se conserva la hoja móvil. La navegación no roba el foco que la persona ya movió.

Referencia publicada b70448d, 16 de diciembre. La aplicación conecta estas superficies con Auth, catálogo, datos personales, listas y perfil reales. Incluye #confirmar-correo, #recuperar-contrasena, portadas privadas, ES/EN y centro de avisos. Recomendaciones y calendario tienen observaciones alojadas del 15, además de pruebas con proveedores controlados. [Versión, pruebas y pendientes](acceptance-criteria.md).
