# AI Development Log

Se registran únicamente hitos relevantes y correcciones humanas reales. No es un registro de cada comando.

## 2026-11-30 · Inventario y preparación del backlog

- **Agente / rol:** Codex, Planificador. Trabajo de un agente; no se ejecutaron subagentes.
- **Instrucción resumida:** Iván pidió inventariar todas las pantallas, dividir el wireframe en dos semanas y crear los issues antes de comenzar a programar.
- **Resultado:** inventario de 83 superficies contrastado con rutas, vistas y componentes; plan diario y convenciones iniciales del repositorio. Publicados y verificados 58 issues con criterios, dependencias y etiquetas, distribuidos en dos milestones (29 por semana) en `IvanNV31/astra`. Los enlaces verificables están en `specs/backlog.md`. No se implementaron pantallas en esta tarea.
- **Decisiones de Iván:** comenzar por un wireframe, avanzar pantalla por pantalla, incluir todas las pantallas en el inventario y preparar issues antes del código.
- **Propuesta del agente:** distribución de tareas entre el 30 de noviembre y el 13 de diciembre, agrupación de variantes e índice de revisión. No se presenta como aprobación humana.
- **Correcciones humanas:** no hubo correcciones adicionales de este inventario al registrarse el hito.
- **Problemas:** existen vistas por estado y por permisos que no se corresponden con rutas independientes. La comprobación de planificación fue estática; la validación visual se realiza al implementar cada pantalla.

## 2026-11-30 · Primer wireframe navegable

- **Agente / rol:** Codex, Frontend y QA. Trabajo de un agente.
- **Instrucción resumida:** comenzar por las pantallas principales y una configuración fácil de implementar, usando los issues existentes.
- **Resultado:** aplicación Next.js/TypeScript con navegación móvil/escritorio, Inicio, Listas, Descubrir, Calendario, Perfil y configuración básica. Fichas, puntuaciones, favoritos y listas utilizan datos locales; las preferencias se conservan al recargar.
- **Decisiones de Iván:** mantener configuración y colores sencillos; trabajar con el backlog existente; redactar el proyecto como desarrollo de Astra.
- **Propuesta del agente:** paleta neutra, dos temas, componentes compartidos y persistencia local para probar los recorridos.
- **Validación:** lint, TypeScript, build y ocho pruebas unitarias correctos. Revisión en navegador de búsqueda, puntuación, listas, calendario, configuración, recarga y reinicio; capturas en `docs/qa/`.
- **Correcciones humanas:** no crear nuevos issues. Se cerró el duplicado y se continuó con los existentes.
- **Problemas y límites:** este corte tiene acceso y catálogo de ejemplo. Las pantallas secundarias y las integraciones reales permanecen pendientes en su backlog.

## 2026-11-30 · Corrección del plan de entrega

- **Agente / rol:** Codex, Planificador.
- **Corrección de Iván:** las dos semanas son para terminar el proyecto completo; el calendario sí entra y el Mundial no. Se confirma el alcance central, sin cine, red social ni administración.
- **Resultado:** replanteados los mismos 58 números: 40 tareas activas con UI, backend, permisos, pruebas y despliegue; 18 fuera de alcance. Se reutilizan tareas para Supabase/RLS, catálogo, LLM, E2E, publicación, feedback y documentación. No se crean issues nuevos.
- **Límite reconocido:** el PR #61 es un primer wireframe; no se presenta como una app ya conectada. La integración real se verifica por feature.

## 2026-12-01 · AST-006: esquema Supabase y permisos

- **Agente / rol:** Codex, Backend y QA. Trabajo de un agente, sin subagentes.
- **Instrucción resumida:** Iván pidió continuar con el siguiente issue; se trabaja en #6, base necesaria para Auth y datos reales.
- **Resultado:** dos migraciones con once tablas, restricciones, índices, RLS, permisos por propietario/editor/lector, perfil atómico desde Auth y bloqueo del límite de cinco participantes. CLI y configuración local versionados, tipos TypeScript generados y trabajo de CI para reconstrucción y pruebas de base.
- **Validación local:** migraciones desde cero, SQL lint sin advertencias, 94 comprobaciones pgTAP, dos pruebas de concurrencia (READ COMMITTED y REPEATABLE READ), lint, TypeScript, ocho pruebas de la demo y build correctos. Evidencia y límites: `docs/qa/ast-006-supabase.md`.
- **Correcciones técnicas:** identidad de TMDB incluye tipo para no mezclar película/serie con igual ID; las notas usan numeric sin redondeo previo; las funciones privilegiadas residen en esquema no expuesto y autorizan antes de comprobar capacidad.
- **Información de Iván:** existe un proyecto de Supabase; consultó cómo cambiarle el nombre. No se interpreta como autorización para elegir o alterar un proyecto sin identificarlo.
- **Problemas y límites:** pendiente identificar/revisar el proyecto alojado, aplicar migraciones y configurar ese entorno. Las pruebas usan Postgres real con claims de identidad de prueba, no sesiones HTTP de Auth. La UI continúa con datos de ejemplo. El audit de instalación informa vulnerabilidades de dependencias de frontend ya presentes; detalle en evidencia QA, sin crear issues nuevos.

## 2026-12-02 · AST-006: aplicación y verificación alojada

- **Agente / rol:** Codex, Backend y QA. Trabajo de un agente, sin subagentes.
- **Instrucción y autorización reales:** Iván proporcionó el proyecto `fwsbpmswvlgvqaccfisc` en Vivaldi y respondió «si hazlo» a la aplicación del SQL revisable de AST-006. Esta autorización corresponde al despliegue de base, no a fusionar el PR.
- **Resultado:** inventario previo vacío en Postgres 17.12; aplicadas las dos migraciones en una transacción y registrado su historial. Se observaron once tablas, las once con RLS. Los textos alojados coinciden con los archivos del repositorio.
- **Validación alojada:** 94 aserciones correctas y cero fallidas, ejecutadas con roles de Postgres y claims de prueba. La transacción se revirtió; una consulta posterior confirmó cero usuarios y cero filas de aplicación. Las pruebas de concurrencia conservan su evidencia local/CI, no se atribuyen al entorno alojado.
- **Configuración:** Data API activa, `private` fuera de los esquemas expuestos y permisos automáticos para tablas nuevas desactivados, con persistencia comprobada tras recarga. No se leyeron archivos de entorno ni credenciales.
- **Límites:** la UI mantiene datos de ejemplo. Inicio de sesión/registro HTTP, sus variables/redirects y los secretos de catálogo/LLM continúan en sus issues. Evidencia detallada en `docs/qa/ast-006-supabase.md`; PR #62 para revisión de Iván, sin fusión por el agente.

## 2026-12-02 · AST-004: acceso real y límites de cuenta

- **Agente / rol:** Codex, Frontend, Backend y QA. Trabajo de un agente, sin subagentes.
- **Instrucción resumida:** Iván pidió implementar el siguiente paso, inicio y cierre de sesión reales (#4). Se trabaja en `4-supabase-auth` sobre la base de #62, todavía sin fusionar; el agente no integra ese PR por su cuenta.
- **Resultado:** cliente oficial de Supabase Auth, verificación del usuario antes de mostrar UI privada, restauración, renovación y cierre entre pestañas. Cierre local incluso sin conexión, tratamiento de errores/carga y protección frente a respuestas de sesión antiguas. Retirados acceso simulado y omisión del formulario; caché de ejemplo aislada por cuenta, limpiada al cerrar/cambiar.
- **Configuración suministrada por Iván:** URL y clave publicable usadas para la conexión del cliente. La integración utiliza únicamente configuración pública, con rechazo explícito de claves privilegiadas en el cliente. Se creó configuración local ignorada únicamente con los dos valores públicos, sin abrir archivos existentes de entorno/credenciales.
- **Validación:** lint, tipos/build, 25 pruebas de lógica y 16 casos Playwright correctos contra Auth/PostgREST locales reales (móvil/escritorio). Incluyen recarga, dos pestañas/cuentas, cierre sin conexión y refresh revocado. Las cuentas temporales se eliminaron al terminar. Capturas y detalle: `docs/qa/ast-004-auth.md`.
- **Comprobación alojada:** desde la app se envió por Enter un correo/contraseña sintéticos inválidos al proyecto de Iván; HTTP 400 `invalid_credentials`, error en español, contraseña limpiada y UI privada bloqueada. No se crearon cuentas en el proyecto alojado.
- **Límites:** acceso válido/renovación/cierre comprobados en Supabase local, no con una cuenta válida alojada. Registro, perfil persistente, catálogo y colecciones reales conservan sus issues. La app sigue mostrando contenidos de ejemplo después de autenticar; no se presenta esa UI como integración terminada de datos.

## 2026-12-03 · AST-005: registro y perfil asociado

- **Agente / rol:** Codex, Frontend, Backend y QA. Trabajo de un agente, sin subagentes.
- **Instrucción real:** Iván pidió comenzar el siguiente issue; se implementa #5 en `5-supabase-registro`, sobre #63 y #62 todavía abiertos, sin fusionarlos.
- **Resultado:** formulario con validación, disponibilidad de @usuario mediante booleano sin abrir perfiles, `signUp` con perfil atómico existente, confirmación por correo y lectura de `profiles` antes de mostrar la identidad. Errores traducidos, carga y contraseña limpiada; opción de reenvío conectada al proveedor.
- **Corrección material:** volver a tener conexión desmontaba el formulario al comprobar una sesión anónima; ahora conserva el borrador sin guardar contraseñas. El cierre también invalida las lecturas pendientes del perfil.
- **Validación:** 29 pruebas de lógica, 104 aserciones SQL, lint/tipos/build y 26 recorridos HTTP reales con Supabase local en móvil/escritorio. Se probó el correo de Mailpit, rechazo del enlace reutilizado, perfil actualizado en base, conflictos y dos registros concurrentes con un solo ganador y sin huérfanos. Cuentas de prueba eliminadas; capturas y límites en `docs/qa/ast-005-registro.md`.
- **Límites:** migración adicional y redirects alojados pendientes. No se crearon cuentas de producción. Edición del perfil y catálogo conservan #31/#7; catálogo y colección continúan como ejemplos. No se atribuyen al entorno alojado las pruebas locales ni se afirma haber validado el reenvío exitoso o la configuración sin confirmación.

## 2026-12-03 · AST-005: activación alojada y límite de correo

- **Autorización real:** Iván respondió «Sí, aplicar ambos cambios» a la migración de disponibilidad y los tres redirects locales en el proyecto identificado.
- **Resultado:** tercera migración registrada con texto idéntico al repositorio y tres URL guardadas, verificadas tras recarga. Se conservaron confirmación activada e inicio anónimo desactivado. Comprobación SQL: cero usuarios/perfiles y once tablas con RLS; permisos anónimos limitados a disponibilidad.
- **Validación alojada:** RPC HTTP real con clave publicable devuelve true para handle disponible y false para inválido/nulo; lectura anónima de perfiles rechazada con `42501`. No se enviaron altas ni correos y no se usaron claves privilegiadas alojadas. CI del primer commit de #64 pasó ambos trabajos.
- **Problema material:** SMTP propio está desactivado; el envío predeterminado restringe destinatarios al equipo. Iván señaló que Supabase enviaba correos en el Astra anterior; se revisó AstraDB sin modificarlo y se observaron SMTP propio desactivado y ningún hook. No había una configuración de envío externo para reutilizar. Se traduce el error de destinatario no autorizado y se documenta que falta configurar envío para registro público.

## 2026-12-03 · AST-005: SMTP guardado y primera sesión alojada

- **Acción humana real:** Iván creó la credencial de aplicación en Google, la introdujo directamente en Supabase y completó el guardado. El agente preparó los valores públicos y no leyó ni copió la credencial.
- **Verificación:** tras recargar, SMTP seguía activado con Gmail, puerto 465, nombre Astra y remitente/usuario coincidentes. Después de sus pasos manuales de registro, se observó la aplicación autenticada con su nombre y @usuario; esta versión exige verificar Auth y leer el perfil propio antes de mostrarla.
- **Límite:** no se inspeccionó el buzón ni se verificó otro destinatario externo. Se documenta la configuración y sesión observadas sin atribuir una comprobación independiente de entregabilidad.
- **Corrección de referencias:** #30 es perfil mínimo; #31 es edición del perfil; #7 es catálogo TMDB/AniList. Se retiraron referencias erróneas a recuperación en #7.

## 2026-12-03 · Archivo de evidencias y preferencia visual

- **Petición real:** Iván indicó que no le gusta el color actual, preguntó cuándo se incorporará la interfaz del Astra original y pidió una carpeta de screenshots del avance, empezando por el wireframe.
- **Resultado:** creada `evidencias/` con índice y dos hitos: primer wireframe (tres capturas del 30 de noviembre) y acceso/registro (seis capturas del 3 de diciembre). Se reutilizan las imágenes verificadas de `docs/qa/`, sin alterar originales ni sus fechas. Se documentan origen, datos de ejemplo y límites de las pruebas locales.
- **Validación:** nueve copias verificadas byte a byte contra los originales. Revisión visual de las capturas de Inicio y Configuración; las seis de registro/perfil conservan la inspección de QA de AST-005.
- **Dirección propuesta:** incorporar la identidad visual original en el próximo pase de perfil #30 y temas #37, manteniendo el alcance. No se modificó la interfaz ni el repositorio original en esta tarea.

## 2026-12-03 · AST-030: perfil mínimo e identidad visual

- **Agente / rol:** Codex, Frontend y QA. Trabajo de un agente, sin subagentes.
- **Petición real:** Iván pidió continuar con los issues después de priorizar #30 y #7 y solicitar la recuperación visual del Astra original. Se trabaja #30 en `30-perfil-minimo`, sobre el registro #64 sin fusionar dependencias.
- **Resultado:** perfil con nombre/@usuario de Supabase, iniciales Unicode, bienvenida, Configuración y cierre seguro. Se retiran actividad, favoritas, radar y contadores ficticios de las superficies de cuenta. Perfil ausente y fallo de lectura muestran errores específicos con reintento/cierre, sin abrir la UI privada. El cierre devuelve foco al acceso y las lecturas antiguas siguen invalidadas.
- **Dirección visual aplicada:** consulta de los CSS de paleta/perfil del repositorio original en modo lectura. Claro cálido/coral y oscuro violeta en Perfil/Configuración, con pares nuevos de texto contrastados; el tema compartido restante conserva #37. No se añaden opciones avanzadas ni datos sociales.
- **Validación local:** 31 pruebas de lógica y ocho nuevos recorridos de perfil correctos contra Auth/PostgREST locales en escritorio/móvil; los 26 recorridos existentes pasaron durante las ejecuciones completas de la rama. Se prueban datos reales, reintento, perfil retirado/restaurado de un fixture, cierre sin perfil, teclado y nombre de 40 caracteres Unicode a 320 px. Lint y tipos/build correctos. Nueve capturas en `evidencias/03-perfil-minimo/`; detalle en `docs/qa/ast-030-perfil.md`.
- **Problema material corregido:** un fallo transitorio de enumeración dejó nueve usuarios sintéticos locales durante el primer intento. Se identificaron y eliminaron; el runner ahora elimina primero sus IDs conocidos y reintenta la limpieza. Las pruebas no retiran perfiles alojados ni exponen claves privilegiadas.
- **Límites:** sin migraciones nuevas. Edición/avatar siguen en #31 y catálogo en #7. No se atribuyen al entorno alojado los casos de fallo y cierre ejecutados en local.
- **Comprobación alojada limitada:** la compilación pública de la app local restauró la sesión existente de Iván al recargar y abrió su perfil con nombre/@usuario reales, inicial y acciones de cuenta, sin radar ni contador de listas de ejemplo. Se dejó su sesión abierta, sin modificar sus datos ni el repositorio original. El sitio publicado conserva #53.

## 2026-12-03 · AST-007: proxy de catálogo y caché alojados

- **Agente / rol:** Codex, Backend y QA; un agente, sin subagentes.
- **Petición real:** Iván autorizó continuar con #7 después del perfil #30. Se trabaja en `7-catalogo-proxy-cache`, sobre #65, sin fusionar dependencias ni crear issues.
- **Resultado:** Edge Function `catalog` con búsqueda/detalle TMDB REST y AniList GraphQL, contrato normalizado, validación de sesión/parámetros, caché con TTL por proveedor/tipo/ID o consulta/página/idioma, timeout, respuestas vacías y errores saneados. Cuotas y backoff compartidos en tabla privada con RPCs solo para servidor; caché y presupuestos inaccesibles para clientes.
- **Acciones humanas reales:** Iván guardó la clave v3 de TMDB en Supabase y completó el login del CLI en su Terminal/navegador. El agente no leyó ni copió esas credenciales.
- **Validación:** 46 pruebas de lógica, 118 aserciones pgTAP y nueve comprobaciones de integración local, incluida la Edge Function. Auth/PostgREST/cuotas locales son reales; respuestas correctas/errores de proveedor de ese runner son fixtures explícitos. Un servidor HTTP local verifica timeout durante el cuerpo. Lint, tipos/build y lint de base correctos.
- **Activación alojada:** dry run con una única migración pendiente; cuarta migración aplicada y `catalog` versión 1 ACTIVE con JWT. La revisión con sesión existente completó 18 consultas HTTP 200 reales: película/serie/anime, búsqueda/detalle y miss/hit, página 2, idioma y vacíos. Se conservaron sesión y datos personales. Consulta de solo lectura confirmó caché y permisos. Dos capturas del backend en `evidencias/04-catalogo/`; detalle y límites en `docs/qa/ast-007-catalogo.md`.
- **Límite material:** los términos de AniList restringen servicios de listas/seguimiento competidores; la referencia educativa no acredita una excepción general. Se documenta para aclarar antes de distribuir Astra públicamente. No se atribuye al proveedor permiso que no se obtuvo. La pantalla de búsqueda conserva #13 y el despliegue web final #53.

## 2026-12-03 · Integración autorizada y runner de CI

- **Autorización humana real:** Iván permitió fusionar los cinco PR #62–#66 después de revisar su orden. Se conservó su cambio local de `AGENTS.md` y se actualizaron las ramas desde un checkout aislado, comprobando que las sincronizaciones no alteraron el contenido de cada PR.
- **Problema material:** `ubuntu-latest` ejecutó CI sobre Ubuntu 26.04. La preparación de Chromium en #63 tardó más de siete minutos y terminó correctamente; sus logs mostraron reintentos al descargar índices de Ubuntu. En #66 el mismo paso superó diez minutos, después de pasar código, base de datos e integración de catálogo.
- **Corrección:** CI queda fijado en Ubuntu 24.04, admitido por Playwright. Se mantienen Node 24, instalación de dependencias de Chromium y todas las pruebas. La validación de esta corrección se ejecuta en el PR #66 antes de completar su fusión; los resultados de CI quedan asociados al commit en GitHub.

## 2026-12-04 · AST-003: base de navegación para el catálogo

- **Petición real:** Iván pidió continuar los issues del viernes. #18/#19/#8 requieren búsqueda y fichas reales; se completa primero la dependencia #3 de #13, verificando también la base #2 ya integrada desde #61.
- **Resultado:** foco coherente en navegación/historial, cierre de overlays al volver, ciclo de Tab/Shift+Tab y recuperación del disparador en diálogos, más carga compartida usada por Auth. Se conserva la cadena del diálogo al pasar de ficha a valoración/guardar. El historial de evidencias de perfil deja de reescribirse en regresiones normales.
- **Validación:** ocho recorridos nuevos correctos en móvil/escritorio, incluidos 320/768/1440 px, con Auth local real. Las primeras pruebas descubrieron salida de foco con Shift+Tab, corregida y revalidada. Lint, tipos/build y 46 pruebas de lógica correctos. Detalle y límites en `docs/qa/ast-003-navegacion.md`.

## 2026-12-04 · AST-013: búsqueda de catálogo en la interfaz

- **Resultado:** Descubrir consulta la Edge Function real por sesión, con debounce/cancelación, descarte de respuestas antiguas, páginas por origen, deduplicación por identidad y reintento parcial. Historial acotado en memoria y separado de búsquedas de colección; se limpia con la cuenta. Información de título real y póster/fallback, sin inventar notas personales. Se extiende la paleta original a esta superficie y se retiran radar/contadores de demo.
- **Validación:** 53 pruebas de lógica y ocho recorridos nuevos de búsqueda correctos con Auth local real y fixtures de catálogo explícitos; navegación también pasó en la ejecución combinada. Lint/tipos/build correctos. Un selector de error se acotó para distinguir el alert de catálogo del anunciador de Next.
- **Alojado real:** sesión restaurada en Vivaldi, 41 resultados Dune ampliados a 81, lectura de TMDB 438631 y cuatro títulos Cowboy Bebop en AniList. Vacío real y Escape con recuperación de foco; sin modificar identidad ni cerrar sesión. Cinco capturas en `evidencias/06-busqueda/`. La revisión visual corrigió la estructura de la cabecera antes de capturar. Alcance en `docs/qa/ast-013-busqueda.md`.
- **Límites:** las acciones personales, representación de temporadas y colección real continúan en #16/#17/#18/#19/#8. No se declara completo #12/#14 ni el despliegue web #53. Se conserva la condición de uso de AniList.


## 2026-12-04 · AST-008/016/017/018/019 · fichas y calificaciones reales

Se conectaron Inicio/Puntuadas y las fichas a Supabase: notas de 1–5 por título/temporada, edición/borrado, promedio solo de notas existentes, favoritos/Por ver, listas propias y marca de seguimiento para calendario. El catálogo registra metadatos únicamente en servidor; el cliente no puede inventar títulos o temporadas. AniList conserva la entrada real sin numeración inventada y distingue películas por `format`. Las escrituras quedan ligadas a la cuenta que inició la acción para impedir que un cambio de sesión altere su destinatario.

Validación: 59 unitarias; 160 aserciones pgTAP; 9 integraciones locales de catálogo/Auth/PostgREST/RPC, incluida concurrencia de notas; suite completa de 60 E2E, repetición de 18 flujos afectados tras los ajustes de orden/foco y 10 de colección después de fijar la sesión de escritura. Se corrigió la espera de confirmación de un checkbox con persistencia asíncrona y se cubrió recuperación de un guardado sin confirmar. Los datos de proveedor de los E2E son fixtures explícitos; notas, autorización y listas son locales reales. Evidencia en `evidencias/07-calificaciones/` y detalle en `docs/qa/ast-018-calificaciones.md`.

Tras comprobar que solo faltaba la quinta migración, se aplicó en `fwsbpmswvlgvqaccfisc` y se publicó `catalog` versión 2, ACTIVE con verificación JWT. Vivaldi mostró fichas y temporadas reales de TMDB y unidades reales de AniList. No se modificaron las notas/listas de Iván para probar escrituras alojadas ni se declaró desplegado el frontend. El calendario de fechas, AST-014 y los demás issues conservan sus pendientes. Los PR quedan para revisión e integración de Iván.


## 2026-12-05 · AST-018/019 · correcciones tras revisar el PR #69

La revisión reprodujo dos problemas no cubiertos por CI: borrar una primera nota dejaba su borrador seleccionado, y una pestaña desactualizada podía devolver a Por ver un título puntuado. Iván pidió corregir ambos. Se sincroniza el borrador con cada transición confirmada sin perder foco y una migración nueva valida Por ver en servidor, preservando notas y seguimiento. La coordinación por cuenta antes de bloquear filas evita la carrera entre tablas y detecta snapshots obsoletos.

Pasaron 59 unitarias, 175 aserciones pgTAP, nueve integraciones locales, seis escenarios de concurrencia y 64 recorridos de navegador móvil/escritorio. Los nuevos recorridos cubren los fallos reproducidos con cuentas temporales locales; no usan notas alojadas de Iván. Lint/tipos/build correctos y tipos públicos sin cambios. La corrección se incorpora al mismo PR #69, conservando los issues existentes y la revisión de integración a cargo de Iván.

La sexta migración se aplicó en `fwsbpmswvlgvqaccfisc` tras un dry-run con ese único archivo pendiente; se verificaron las seis versiones. No se editaron las migraciones anteriores. El frontend local se recompiló con su configuración alojada.


## 2026-12-05 · AST-009/010/011/021/022 · listas y seguimiento

Viendo, Por ver y Favoritas comparten el estado de la cuenta con las fichas y los conteos. Calendario lee el seguimiento de Supabase y usa la fecha de estreno disponible en la ficha. Mis listas muestra listas propias y membresías activas con conteos reales. El propietario puede editar nombre y descripción con las políticas existentes. Los estrenos de episodios siguen en AST-044 y el flujo de invitaciones en AST-028.

Se validaron 59 unitarias, 195 aserciones SQL y 20 recorridos de colección en móvil y escritorio, con Auth y permisos reales locales y respuestas de proveedor de prueba. Se guardaron capturas en `evidencias/08-listas-y-seguimiento/`. GitHub confirmó cinco issues del sábado, tres del domingo y dos arrastres de catálogo como pendientes de Semana 1 antes de abrir el PR de este trabajo.


## AST-012/014 · Descubrir y filtros

Descubrir carga populares y tendencias con la consulta vacía, respeta los tipos en búsqueda y permite guardar Por ver desde la tarjeta. Las sugerencias básicas usan el tipo de una obra bien puntuada y candidatos de los proveedores. El servicio de explicaciones LLM sigue en AST-015/026.

La clasificación aparta del listado TMDB la animación con los indicadores de origen documentados y, al combinar fuentes, conserva AniList ante una coincidencia de obra animada. Se activó `catalog` v3 en Supabase. Pasaron 63 unitarias, 12 recorridos locales y nueve integraciones locales. El adaptador obtuvo 20 tendencias y cuatro coincidencias de Cowboy Bebop en AniList real. Alcance y límites en `docs/qa/ast-012-descubrir-y-filtros.md`.

## 2026-12-06 · AST-023/024/028 · títulos e invitaciones de listas

- **Petición real:** Iván pidió resolver los issues de hoy de Semana 1. GitHub confirmó #23, #24 y #28 para el 6 de diciembre. Un agente cubrió Frontend, Backend y QA, sin subagentes ni nuevos issues.
- **Resultado:** selección sobre borrador y creación atómica; búsqueda y cambios de títulos en listas existentes; pertenencia real desde ficha para propietario, editor y lector; invitaciones por @usuario exacto, aceptación/rechazo en Mis listas y gestión de roles/revocación. Las notas y el catálogo se conservan al quitar títulos. El guardado explícito evita que repetir una petición antigua invierta la selección.
- **Aislamiento:** aparecieron cambios concurrentes de catálogo en el directorio compartido. Se trasladó este trabajo a `/private/tmp/astra-issues-23-24-28`, rama `28-listas-titulos-y-accesos`, sobre la base de #70 sin fusionarla. Se conservaron los cambios de catálogo y AGENTS.md en el directorio original.
- **Validación:** 59 unitarias, 238 aserciones SQL y ocho escenarios concurrentes correctos; lint/tipos/build correctos. La regresión completa pasó 80 recorridos en móvil/escritorio con Auth/PostgREST/RLS locales reales. Las nuevas pruebas cubren selección, error de guardado, roles, aceptación/rechazo y lista llena. Los proveedores usan fixtures explícitos. Una expectativa antigua que ocultaba el nombre de toda invitación pendiente se acotó a listas activas: la nueva bandeja muestra el nombre, pero sigue sin permitir leer el contenido antes de aceptar.
- **Límites:** comparación y detalle ampliado continúan en AST-029/025; despliegue web final en AST-053. No se usaron notas/listas alojadas de Iván para probar escrituras. No se fusionan PRs por cuenta del agente.

El dry run alojado mostró únicamente `20261206000100_shared_lists.sql`. El CLI bloqueó la aplicación con `HostedMutationConsentRequiredError` y pidió confirmación antes de repetir con `--yes`; no se cambió el entorno alojado. Se completó el PR y la evidencia local antes de pedir la autorización. Tras ajustar el diálogo, pasaron los diez recorridos nuevos otra vez y se archivaron seis capturas finales en `evidencias/09-titulos-y-accesos/`.


## 2026-12-06 · AST-023/024/028 · migración alojada autorizada

Iván respondió «si autorizo la migracion». Se repitió el dry run y se aplicó únicamente `20261206000100_shared_lists.sql` en Astra-Proyecto-Final (`fwsbpmswvlgvqaccfisc`) mediante `--yes`. El historial confirmó las siete migraciones y el dry run posterior indicó que no quedaban pendientes. Consultas SQL de solo lectura verificaron las cuatro RPCs, ejecución autenticada, rechazo anónimo, `search_path` vacío y RLS activo en perfiles/listas/miembros/elementos. No se probaron escrituras sobre las listas o notas alojadas de Iván. Se actualizan QA y PR #71 para retirar el bloqueo de autorización; el PR permanece sin fusionar. El CI de la implementación `fc136e6` pasó ambos trabajos antes de esta actualización documental.

## 2026-12-07 · AST-025/029/031/035 · detalle, comparación y perfil

- **Petición real:** Iván pidió completar los issues de hoy. Se confirmaron #25/#29/#31/#35, con los criterios del lunes. Un agente cubre Frontend, Backend y QA; sin subagentes ni issues adicionales.
- **Base y acceso:** se creó `25-detalle-comparacion-y-perfil` en `/private/tmp/astra-week2-lunes` sobre el main integrado `05822db`, conservando las modificaciones del directorio original. GitHub estaba conectado a otra cuenta cuyo repositorio `astra` era distinto; se detectó antes de implementar, se restauraron URL/referencia originales y se recuperó después el acceso a `IvanNV31/astra`. Iván indicó que volvería a conectar esa cuenta. No se implementaron los issues del otro proyecto.
- **Resultado:** detalle autorizado con propietario/participantes/rol, portada y selección Contenido/Comparación, vistas pósters/filas y diálogo de opiniones. SQL promedia primero temporadas por persona y después participantes con nota, sin ponderar de más ni introducir ceros. Realtime publica solo invalidaciones de lista bajo RLS y se retira al salir. Perfil permite editar identidad, avatar privado de hasta 2 MiB y retirada; Configuración reutiliza identidad y conserva únicamente tema/movimiento locales.
- **Correcciones materiales:** una prueba en frío reprodujo que el callback de canal conectado precedía a la suscripción de cambios de Postgres; se espera ahora la confirmación efectiva del SDK. La regresión detectó que un avatar decorativo alteraba el nombre accesible de Perfil; se restableció la navegación. Una conexión local de limpieza dejó tres cuentas sintéticas: se retiraron solo esas cuentas/archivos y el runner ahora reintenta también errores HTTP lanzados. No se atribuyen esos casos al entorno alojado.
- **Validación local:** 69 unitarias, 278 aserciones SQL, lint de base y ocho escenarios concurrentes correctos. Los ocho recorridos nuevos pasaron con Auth, PostgREST, Storage y Realtime locales reales, incluidos cambio desde otra cuenta, salida del canal, cuenta externa, persistencia y errores. Los metadatos de proveedor son fixtures. La regresión local pasó 91/92; el caso restante se corrigió como carrera de la prueba con la conciliación inicial, sin debilitar las aserciones. Se repitieron los ocho recorridos nuevos y pasaron. La ejecución completa definitiva se comprueba en CI. Se archivaron seis capturas revisadas en `evidencias/11-listas-comparacion-y-perfil/`.
- **Alojado:** dry run con únicamente las dos migraciones nuevas del 7 de diciembre. Consulta de solo lectura confirmó que el bucket de avatar no existía. Su activación requiere confirmación explícita; no se modificaron datos alojados de Iván ni se fusionan PRs por cuenta propia.


La revisión automática rechazó inicialmente aplicar migraciones de producción sin autorización explícita; no se eludió el bloqueo. Iván respondió «Sí, aplicar ambas migraciones». Se repitió el dry run y se aplicaron únicamente los dos archivos del 7 de diciembre con `--yes`. Se verificaron nueve versiones sin pendientes, RPCs autenticadas/rechazo anónimo, RLS, publicación exclusiva de invalidaciones y bucket privado de 2 MiB con tres políticas. No se hicieron escrituras de prueba sobre datos personales alojados. El CI `47968183266` pasó ambos trabajos y los 92 recorridos. El ajuste posterior del formato de diferencia a un decimal fijo pasó lint/tipos/build y los ocho E2E nuevos nuevamente; se actualizaron las dos capturas del diálogo. El PR #73 permanece para revisión de Iván, sin fusionar.


## 2026-12-09 · AST-015/026 · recomendaciones personales

- **Petición real:** Iván pidió resolver los issues que faltaron ayer; GitHub confirmó #15 y #26 con fecha del 8 de diciembre. Un agente cubrió Backend, Frontend y QA, sin subagentes ni nuevos issues. Rama `26-recomendaciones-personales` sobre el nuevo diseño del PR #74; el PR #75 queda borrador, sin fusionar dependencias. Se conservan los cambios ajenos de AGENTS.md y las carpetas locales de herramientas.
- **Resultado:** Edge Function con Auth, historial paginado bajo JWT/RLS, promedio personal de temporadas, candidatos reales mediante el adaptador/caché existente, exclusión de títulos puntuados y orden/explicaciones mediante OpenAI Structured Outputs. Validación de identidades/referencias y nueva comprobación del historial al terminar; cuotas atómicas por cuenta/globales, timeout y ausencia de fallback inventado. La pantalla genera explícitamente, muestra referencias reales, abre ficha, persiste Por ver y permite otra selección y reintento.
- **Validación local:** lint, tipos/build, 75 unitarias, 249 aserciones SQL y seis integraciones con Auth/PostgREST/RLS/notas/caché/cuotas reales. Las respuestas TMDB/OpenAI son fixtures explícitos. Los cuatro recorridos nuevos de recomendaciones pasaron en móvil/escritorio, incluido cambio de cuenta con respuesta pendiente, teclado/foco, errores/cuotas y persistencia de Por ver. La regresión ampliada pasó 49 recorridos antes de agotar el timeout del runner anterior; los cuatro recorridos que fallaron por puertos fijos pasaron tras corregir sus URLs de QA. No se presenta esa pasada interrumpida como una suite completa correcta.
- **Problema material corregido:** el CI heredado del PR #74 agotaba los cuatro minutos globales del runner. Se amplió a 15 minutos para Playwright, conservando los límites individuales, y se permite un puerto de QA configurable. Una repetición detectó que un contexto secundario intentaba deducir su origen desde una página todavía vacía; ahora recibe la URL de la configuración. La base de pruebas usa un proyecto/puertos Docker independientes porque la base local original contiene migraciones de #73.
- **Alojado y coste:** se consultaron solo nombres de secretos: existe TMDB_API_KEY, falta OPENAI_API_KEY. El dry run, incluyendo en un directorio temporal las dos migraciones ya alojadas de #73, confirmó únicamente la migración nueva de cuotas pendiente. No se aplicó ni publicó nada alojado ni se modificaron notas/listas de Iván. Iván pidió aclarar si había que pagar; se explicó el cobro de API por uso y la posible cobertura de créditos de ciertos planes. Se detuvo la activación de pago, sin configurar clave/facturación ni realizar llamadas facturables. La aceptación con proveedores reales y en el despliegue queda pendiente; los fixtures no acreditan esa condición.
- **Evidencia:** contrato/configuración/costes en `docs/recommendations.md`, capturas de prueba en `evidencias/10-recomendaciones/`. El resultado de CI completo se conserva en GitHub; no se atribuye aprobación humana del PR.

El CI de `ce3220c` pasó código, SQL y concurrencia, pero detectó una interferencia entre suites: el test de catálogo deja deliberadamente un backoff real de dos segundos y el de recomendaciones se ejecutaba antes de su vencimiento. La limpieza de catálogo ahora espera únicamente el vencimiento del bloqueo creado por esa prueba, sin eliminar presupuestos compartidos. La secuencia catálogo → recomendaciones pasó después en la base aislada (nueve comprobaciones de catálogo y seis de recomendaciones). No se modificó la lógica de producción para ocultar ese 429.


## 2026-12-09 · AST-015/026 · Gemini gratuito y regreso a recomendaciones normales

- **Corrección humana real:** Iván pidió usar un proveedor gratuito y que, al agotarse los créditos/cuota, se vuelva a las recomendaciones normales. Esto sustituye la decisión provisional de OpenAI y la regla anterior de no ofrecer selección alternativa al agotarse la cuota; no se atribuye a Iván la elección de un modelo concreto.
- **Resultado:** Gemini 3.5 Flash-Lite, verificado en la documentación oficial con texto gratuito en Free tier y salida estructurada. Modelo fijo, clave solo de servidor por cabecera y sin herramientas ni cambio a proveedor/modelo de pago. Al recibir 429 de Gemini o alcanzar un presupuesto de IA de Astra se devuelve selección normal por afinidad de tipo/género, con candidatos reales, notas autorizadas y aviso explícito sin IA. También hay selección normal mientras no exista clave. Ficha, Por ver y otra selección continúan disponibles. Los errores de Auth/catálogo, JSON inválido, seguridad y timeout siguen siendo explícitos.
- **Gratuidad y datos:** el proyecto Google debe permanecer en Free tier sin facturación vinculada. Una clave de inferencia no permite verificar ese nivel desde Astra; no se promete gratuidad si alguien cambia el proyecto a pago. Se muestra que Google puede usar títulos/géneros/notas para mejorar productos en el plan gratuito. No se envían nombre, correo, @usuario o ID de cuenta. No se activó facturación ni se crearon/leyeron credenciales.
- **Validación:** lint, tipos/build y 77 unitarias correctos; siete integraciones con Auth/PostgREST/RLS/notas/caché/cuotas locales reales y fixtures explícitos de TMDB/Gemini. Seis recorridos de recomendaciones pasaron en móvil/escritorio, incluidos agotamiento de cuota, aviso sin IA, ficha con teclado/Escape/foco, Por ver persistido y otra selección. Se actualizaron y revisaron las capturas de ambos modos en `evidencias/10-recomendaciones/`.
- **Pendiente real:** la consulta de nombres de secretos confirmó que aún falta GEMINI_API_KEY. No se aplicaron cambios alojados ni se presentó un fixture como generación real de Gemini. Se conserva el PR #75 borrador, los issues existentes y la integración a cargo de Iván. El CI de este ajuste se consulta en el propio PR.

## 2026-12-09 · AST-044 y AST-055 · calendario real y PWA

- **Petición real:** Iván pidió ver y resolver los issues de hoy. `specs/ui-plan.md` y el backlog asignan #44 y #55 al 9 de diciembre. Un agente cubrió Backend, Frontend y QA, sin subagentes ni nuevos issues.
- **Aislamiento:** el directorio principal tenía cambios en curso de recomendaciones (#26). Se trabajó en worktrees aparte (`../astra-44-calendario`, `../astra-55-pwa`) sobre `37-nuevo-diseno` (#74), sin tocar esos cambios.
- **AST-044 (PR #76):** acción `schedule` en `catalog` (TMDB por temporada, AniList con hora exacta) con Auth, límites y caché de 3 h. El calendario y el panel de escritorio muestran episodios reales de los títulos seguidos por cuenta, en día y hora locales. Validación: 71 unitarias, 86 E2E locales y una consulta real a AniList. TMDB real y la función alojada no se verificaron: hay que redesplegar `catalog` (#53).
- **AST-055:** manifest, iconos, service worker versionado generado en el build (solo el shell público; nunca Supabase ni proveedores), aviso sin conexión, actualización con consentimiento y guía de instalación en Opciones. La regresión detectó que el aviso fijo inferior tapaba «Cerrar sesión» sin conexión. Se convirtió en franja superior dentro del flujo. Validación: 72 unitarias y E2E de PWA, sesión, registro, navegación y perfil en verde. La instalación en dispositivo y el despliegue HTTPS quedan para #53.
- **Límite del runner:** `npm run test:auth` completo supera el límite de 240 s de `spawnSync` en esta máquina. Se ejecutó por archivo.

## 2026-12-09 · revisión e integración de PR #73–#77

- **Petición real:** Iván pidió «verifica los pr y aceptalos». Se revisaron los cinco PR abiertos y se integró #73 con su CI completo en verde. Un agente actuó como Revisor/QA, sin subagentes ni issues nuevos. Los cambios locales ajenos se conservaron mediante un clon de revisión en /private/tmp.
- **Integración:** se resolvieron los conflictos entre main y el rediseño conservando edición de perfil, avatar privado y comparación por Realtime. Las ramas de recomendaciones, calendario y PWA se integraron con sus commits originales. Se adaptaron los recorridos de #73 a la navegación y controles actuales; el timeout global de navegador queda en 15 minutos, sin alterar los límites individuales.
- **Correcciones comprobadas:** el póster de comparación sin imagen necesitaba un contenedor relativo: su capa cubría botones de la lista y la regresión lo detectó. Se añadieron los logos claro/oscuro a la caché pública. La prueba de tema espera a que termine la transición antes de comprobar persistencia.
- **Validación local real:** lint sin avisos, TypeScript, build/PWA con 46 recursos y 100 unitarias correctos. Una instancia Supabase con proyecto/puertos separados pasó generación de tipos sin diferencias, lint SQL, 289 aserciones SQL, ocho escenarios concurrentes, integración de catálogo y siete comprobaciones de recomendaciones. La suite completa pasó 106 de 108; las dos pruebas de perfil que usaban comprobación inmediata del tema se corrigieron y los ocho recorridos de perfil/comparación pasaron de nuevo (4 móvil y 4 escritorio). Se inspeccionaron capturas de perfil, listas/comparación e instalación. Auth/PostgREST/Storage/Realtime son locales reales; TMDB/AniList/Gemini son fixtures en la regresión.
- **Límite de aceptación:** integrar código no acredita despliegue funcional terminado. #15/#26/#44/#55 quedan abiertos para configuración y verificación alojada (Gemini Free tier, migración/funciones, proveedores reales y PWA HTTPS); se mantiene #53. No se leyeron archivos de entorno/credenciales ni se cambiaron secretos o datos de producción. El resultado del CI remoto y de la fusión se consulta en los PR.

## 2026-12-10 · AST-020/027/039 · calidad previa al despliegue

- **Petición real:** Iván pidió hacer los issues de hoy y recordó que la entrega termina el domingo 13. GitHub y backlog confirmaron #20/#27/#39. Se trabajó desde main en 20-calidad-ci-accesibilidad, con un worktree aislado; se conservaron los cambios locales ajenos. Un agente cubrió QA/Frontend/Backend, sin subagentes ni issues nuevos.
- **Reglas y RLS:** matriz HTTP con cinco cuentas reales locales, escala completa, promedios por persona, notas ausentes, divergencia, roles, notas/propiedad ajenas, escalación y revocación. Se corrigió el contenedor fijo de la prueba concurrente: ahora usa el project_id de la configuración activa.
- **CI y recorrido:** registro y correo real local → búsqueda/notas por teclado → Por ver/lista → invitación/aceptación en otra sesión → comparación → manejador de recomendaciones con historial JWT → calendario/PWA. Proveedores y Gemini se controlan con fixtures explícitos; no es aceptación alojada. CI conserva HTML/JUnit/JSON/capturas/logs por siete días y un quality-gate que exige ambos trabajos correctos. El comando release:check rechaza checkout sucio, SHA ajeno/antiguo y CI incompleto.
- **Incidencias corregidas:** contraste de textos/acento y acceso sobre cielo; campos de perfil blancos en oscuro; nombre accesible de Perfil; roles de calendario/participantes y lista nativa de instalación. La prueba de cielos espera hidratación y recarga entre horas simuladas. Se conservan jerarquía, temas y reducción de movimiento.
- **Dependencias:** npm audit detectó tres entradas con alertas altas/crítica en Next y dependencias. Se verificaron avisos/versiones y se actualizaron Next/eslint-config-next a 16.5.1. npm audit queda con cero alertas; no se afirma explotación del build estático.
- **Evidencia local:** lint/tipos, 103 unitarias, build, tipos DB sin cambios, lint SQL, 289 SQL, ocho escenarios concurrentes, ocho de seguridad HTTP e integraciones de catálogo/recomendaciones correctos. La suite larga local registró 103/116 y trece timeouts, con diagnósticos gráficos de macOS y timeout del ejecutor; no se registra como pasada. El recorrido continuo pasó en móvil/escritorio y la auditoría final pasó seis casos con 84 escaneos sin violaciones automáticas. Se inspeccionaron capturas reales y se entregan ocho en evidencias/12-calidad-y-accesibilidad. El resultado completo final se comprueba en CI Linux del PR.
- **Domingo:** quedan #53 para despliegue/aceptación alojada, #54/#56 para feedback real y documentación y #58 para aceptación final. #15/#26/#44/#55 conservan sus comprobaciones reales pendientes. No se leyeron archivos de entorno/credenciales ni se alteraron secretos o datos de producción.


### 2026-12-11 · AST-053 · Publicación real de Astra

- **Responsabilidades:** Backend/QA; trabajo del agente, sin subagentes.
- **Corrección humana real:** Iván autorizó integrar #78 y completó el acceso de Vercel. #78 quedó integrado; su CI de main 48837343434 terminó verde, con 103 unitarias y 116/116 E2E.
- **Resultado:** proyecto nuevo astra-entrega, separado del antiguo astra vinculado a otro repositorio; frontend público en https://astra-entrega.vercel.app, commit 134720b60cff53889d5982e08784fc38a1316716, deployment dpl_44hhrwPL4tJGAX9RWTuw8CyCnxJ6. Se publicó catalog v5 con calendario; recommendations v1 ya coincidía. Diez migraciones remotas confirmadas sin pendientes.
- **Configuración:** solo URL/clave publicable en cliente/Vercel. Secretos comprobados por nombre, sin valores. Auth recibió únicamente Site URL/redirect de entrega mediante config parcial; SMTP y confirmación se conservaron. No se abrieron archivos de entorno ni credenciales. La CLI de Vercel generó automáticamente .env.local al enlazar; se eliminó sin leerlo.
- **Validación real:** HTTPS público, SHA, tipos/caché del worker y manifest, iconos, 404, worker activo, escritorio/móvil y recarga offline del shell pasaron; capturas inspeccionadas en evidencias/13-despliegue. Funciones sin JWT rechazadas (401); cuotas de IA denegadas a cliente/anon. Preparación de infraestructura: lint, TypeScript, 105 unitarias y build correctos.
- **Problema material corregido:** la respuesta completa de gh api commits/main produjo un error de serialización al comprobar la entrega; #79 lee main por git ls-remote y mantiene los tres checks del SHA exacto. La barrera bloqueó durante CI y aprobó tras finalizar. Se corrigió la comprobación pública para respetar start_url /#inicio y forzar recarga offline real. El lint posterior al empaquetado detectó que también debía excluirse el artefacto generado .vercel/output; se añadió la exclusión sin ocultar código fuente.
- **Límites:** validación pública sin sesión; pendiente confirmación de acceso/catálogo por Iván, Gemini real e instalación física. PR #79 conserva configuración, comandos, evidencia y recuperación para revisión; no se fusiona sin autorización. No se presenta la presencia de una clave como prueba de IA.


### 2026-12-12 · AST-054 · Confirmación de registro por código

- **Petición humana real:** Iván informó problemas de correo y pidió un código en lugar de enlace. La captura aportada muestra una devolución por destinatario no encontrado; no se atribuye ese rebote a un fallo de Auth ni se declara resuelta la entregabilidad.
- **Implementación:** código de ocho dígitos, verificación real de Supabase, reenvío con espera, entrada para cuentas pendientes/otro dispositivo y plantilla española con Token. Se mantiene contraseña, confirmación, comprobación de usuario/perfil y RLS; el código no se almacena en cachés de aplicación.
- **Validación:** lint, TypeScript, 108 unitarias y 24/24 E2E dirigidos; 90 escaneos axe sin violaciones automáticas. Correo/Auth/DB/Storage/Realtime locales reales; proveedores de catálogo/Gemini controlados. Código confirmado en un segundo navegador y rechazo de código incorrecto/reutilizado. Capturas inspeccionadas.
- **Aislamiento:** se utilizó una pila local nueva astra-otp-20261212 con puertos propios, detenida al finalizar; se conservó la pila astra existente y se restauró el config versionado.
- **Límites:** el frontend y la plantilla alojada siguen pendientes de integración/publicación y recepción en buzón externo. No se fusionan PRs ni se atribuyen aprobaciones a Iván.


### 2026-12-12 · AST-056 · Documentación y arquitectura de entrega

- **Responsabilidad:** Planificador/QA, trabajo del agente sin subagentes.
- **Resultado:** README, outcome, scope, reglas, aceptación, API, modelo de datos y arquitectura actualizados contra código/migraciones y release.json observado. Operación local/remota, variables, roles, pruebas, CHANGELOG e índices conservan resultados por hitos y pendientes explícitos.
- **Correcciones:** se retiran afirmaciones actuales de colección/perfil/listas simuladas o pendientes ya integradas; se documentan Viendo como seguimiento, recommendation_cache sin uso en runtime e invalidación Realtime sin publicar notas.
- **Evidencia:** versión pública 134720b confirmada el 12 de diciembre, #79 todavía sin fusionar; el código solicitado de AST-054 se documenta como implementación pendiente de publicación. No se inventa feedback o aprobación humana ni aceptación de Gemini/instalación.
- **Validación:** enlaces relativos, cinco ejemplos JSON, comandos npm y dos diagramas Mermaid comprobados. Diagramas renderizados con Chromium y exportados a SVG, inspeccionados visualmente; lint, TypeScript y diff-check correctos. Herramienta de diagramas instalada solo en carpeta temporal.
- **Límites:** integración/publicación de los PRs revisada por Iván; recepción de correo y aceptación alojada completa continúan en #54/#58.


### 2026-12-12 · Autorización e integración de infraestructura y correo

- Iván respondió «Sí, integra y activa el código» a la petición explícita de integrar #79/#80, publicar el frontend y cambiar únicamente asunto/cuerpo de Confirm signup, preservando SMTP, confirmación, longitud y límites.
- Se integraron ambos PRs con sus checks completos correctos. Main quedó en ddaf5a259e7198eb03e0388758d7ca568684959b, con su propio CI en ejecución al preparar esta revisión.
- La revisión automática había rechazado config push contra producción por requerir autorización explícita para Auth/correo. No se ejecutó esa petición rechazada; la autorización posterior habilita el cambio concreto cuando el frontend validado esté publicado.
- #81 permanece independiente para revisión. La recepción de correo y la aceptación integral requieren evidencia alojada posterior.


### 2026-12-12 · Activación alojada de código de correo

- Con autorización explícita de Iván se publicó main ddaf5a2 tras su CI completo y se aplicaron exclusivamente asunto/cuerpo de Confirm signup. Supabase reportó dos propiedades actualizadas, 17 remotas preservadas y ningún secreto enviado. Diff posterior sin cambios declarados.
- Deployment dpl_GRHwEndATBeTcmYEchi75zogDMch; smoke público de SHA/HTTPS/PWA/offline correcto. La recepción en buzón y la sesión alojada continúan pendientes.
- Problema material: gh run list/view sin proyección devolvió un error de serialización desde el script. La operación usó JSON explícito y mantuvo SHA/main/checks antes/después de build y antes de subir. #81 conserva esa corrección para los comandos reproducibles; no cambia las reglas de elegibilidad ni el código publicado.
### 2026-12-13 · AST-054 · Recuperación de contraseña por código

- **Hallazgo humano real:** Iván no recordaba su contraseña. Su cuenta ya estaba confirmada; el reenvío de confirmación no sustituye la recuperación. La pantalla publicada carecía de esa opción. Consulta acotada de Auth sin leer contraseñas/tokens; no se copia el correo personal a evidencia.
- **Implementación:** «Olvidé mi contraseña», correo condicional, código de ocho dígitos, nueva contraseña y repetición; verificación de tipo recovery y actualización desde cliente público con sesión separada solo en memoria. La nueva contraseña la elige la persona. El controlador habitual no monta datos privados por verificar la recuperación.
- **Validación:** lint, tipos, build y 113 unitarias; 38/38 E2E de recuperación/registro/sesiones y 12/12 finales de recuperación/accesibilidad. Auth, Mailpit y DB locales reales; el correo recibido permite cambiar una contraseña ficticia, la anterior se rechaza, la nueva funciona y el código consumido se rechaza. Auditorías automáticas sin violaciones; capturas vacías inspeccionadas. Proveedores del catálogo controlados durante la auditoría de pantallas privadas.
- **Aislamiento y límites:** pila nueva astra-recovery-20261213 con puertos propios; se conserva astra. No se ha cambiado la contraseña de Iván ni enviado recuperación de producción. Pendientes revisión/integración, publicación y cambio únicamente de asunto/cuerpo de Reset password, conservando SMTP, confirmación, longitud, límites y URLs. No se declara acreditada recepción externa.


### 2026-12-13 · AST-058 · Adaptación de la UI original, episodios, avisos e idiomas

- **Petición humana real:** Iván pidió acercar Astra entrega al código original (`/Users/ivan/astra`, solo lectura): listas sin botón de recarga, botones del login, calendario, Opciones ordenadas con temas de color y Accesibilidad, notificaciones, quitar «Ver en TMDB/AniList», puntuación por episodios, guardado más rápido y separar español e inglés. Eligió selector ES/EN, migración de episodios, push con centro de avisos y rama nueva desde main.
- **Implementación:** Opciones en subpantallas (Notificaciones, Apariencia con seis temas y modo oscuro, Idioma, Accesibilidad con tamaño de texto, contraste, daltonismo, movimiento, transparencia y nombres de pestaña, Instalar). Diccionario inglés completo con prueba que exige traducción para cada texto de la interfaz. Puntuación por episodio con media por temporada. Escrituras optimistas en notas, favoritas, colección y listas. Push con service worker, suscripción por cuenta, función programada y centro de avisos en Inicio.
- **Validación:** lint, TypeScript, build y 122 unitarias. Login comprobado en el navegador en ambos idiomas. Las pruebas E2E se adaptaron a la nueva estructura pero no se ejecutaron: no había Docker para la pila local de Supabase. Tampoco se ejecutaron las migraciones, pgTAP ni la regeneración de tipos.
- **Límites:** no se ha enviado ningún push real ni configurado VAPID/cron. Las sinopsis de AniList solo existen en inglés y las explicaciones de recomendaciones con IA siguen en español. Sin subagentes. No se fusiona sin revisión de Iván.



### 2026-12-13 · AST-058 · Corrección y validación de la integración

- **Petición humana real:** Iván pidió «haz la integracion y publicacion» del PR #83 y preguntó si el agente podía aplicar las nuevas migraciones; se continúa con la publicación autorizada sin solicitar otra aprobación.
- **Problema material:** el CI inicial falló por selectores de la UI anterior, accesibilidad, ausencia de actualización automática de listas y carreras del guardado optimista. El proceso agotó quince minutos; no se integró esa revisión.
- **Correcciones:** lecturas obsoletas invalidadas, aviso de guardado después de la última escritura y error/reintento persistentes; listas en vivo con RLS; foco, contraste y subpantallas corregidos. Backend de episodios con permisos explícitos y media serializada; push restringido a servicios de navegador y recuperable ante fallos.
- **Validación real local:** 126 unitarias, lint/tipos/build, 315 aserciones SQL, diez casos concurrentes y 44/44 E2E finales móvil/escritorio. Auth/Mailpit/DB/RLS/Storage/Realtime reales locales, proveedores de catálogo y LLM controlados. Tipos regenerados sin diferencias. Detalles en docs/qa/ast-058-integracion.md.
- **Límites:** las migraciones alojadas, funciones y configuración de avisos se aplicarán después del CI y la integración. No se ha probado recepción de push en un dispositivo físico ni se presenta una prueba local como entrega externa. Sin subagentes.


### 2026-12-13 · AST-058 · Publicación de listas y avisos temporales

- **Petición humana real:** Iván pidió subir los cambios nuevos para verlos en Vercel. Se conservó su commit y se preparó una rama desde main para evitar repetir la integración anterior.
- **Corrección material:** el aviso de lista creada quedaba dentro de un diálogo desmontado. El aviso ahora sigue el diálogo abierto o vuelve al documento al cerrarse el formulario.
- **Validación:** el caso dirigido falló en móvil/escritorio antes de la corrección y pasó en ambos después: aviso visible tras crear lista, cierre manual y desaparición automática tras guardar una nota. Lint, tipos y build aprobados. La primera batería local tuvo 35 aciertos y un fallo de navegación; ese caso pasó en seis repeticiones posteriores. El CI completo y la publicación se documentarán en el PR con sus resultados reales. Sin nuevas migraciones ni subagentes.

- **Cambios recibidos durante la publicación:** se incorporaron los commits 03adcf3 y fcb454f de carga rápida, centro de notificaciones y retirada del menú Vistas. La caché nueva podía persistir una nota aún pendiente: un caso unitario reprodujo el fallo y pasó al excluir escrituras pendientes. El centro de notificaciones usa diálogo modal y recorrido circular de teclado, con devolución del foco al cerrar. Se comprobaron en móvil/escritorio la aceptación de una invitación contra DB/RLS locales y los avisos manuales/automáticos (4/4 casos dirigidos). Las 129 unitarias pasan; se espera CI completo de la revisión final antes de publicar.

### 2026-12-14 · AST-058 · Carga de pantallas y hoja «Tu valoración»

- **Petición humana real:** Iván pidió mejorar la carga de todas las pantallas y señaló que la UI de puntuar no se parecía al Astra original.
- **Resultado:** la hoja móvil de puntuar replica `RatingSheet` del original: nota grande de película y cascada serie → temporada → episodio con chips y episodios con «Puntuar» y «Siguiente episodio». Reseñas y privacidad quedan fuera de alcance. El catálogo público (fichas, temporadas, horarios, Descubrir) se guarda en el dispositivo y se borra al cerrar sesión. La ficha y los episodios ya consultados se pintan al instante, y Descubrir se prepara en segundo plano. La verificación `getUser` + perfil antes de abrir la UI se mantiene, como exige `docs/auth.md`.
- **Validación:** 130 unitarias, lint y tipos. E2E locales de valoración (episodios y colección, móvil/escritorio): un primer intento falló entero porque a la base local le faltaban dos migraciones. Tras aplicarlas pasaron 34/36. Se corrigió un fallo real (faltaba el aviso de AniList en la hoja) y el otro, de listas, pasó en repeticiones; los dos casos repetidos 2 veces pasaron 4/4. Capturas móviles de la hoja revisadas. Sin subagentes.

### 2026-12-15 · AST-058 · Portada de listas y notas de participantes

- **Petición humana real:** Iván señaló que las listas no permitían poner portada como en Astra original y pidió verificar que, con personas invitadas, se vieran sus puntuaciones como en el original.
- **Resultado:** migración `20261215000100_list_covers.sql`: `lists.cover_path` y bucket privado `list-covers` por lista (sube y borra solo el propietario; leen los participantes activos; una invitación pendiente no da acceso). «Editar lista» y «Nueva lista» permiten subir, cambiar o quitar la foto; sin foto se mantiene el mosaico de pósters. El modo de color del original queda fuera, como el resto de colores avanzados. Las notas de participantes ya funcionaban igual que en el original (solo cuentan quienes aceptaron); se corrigió que la comparación usara la nota redondeada de temporada en lugar de la media exacta de episodios que ve cada persona en su colección.
- **Validación:** 13 archivos pgTAP (333 aserciones) con la nueva prueba de portadas y precisión de episodios; 130 unitarias, lint y tipos. E2E nueva (móvil/escritorio, Auth/DB/Storage locales): la dueña sube la portada, la invitada activa la ve y ve 4,0 y 2,5 en la hoja de notas, y al quitarla se borra el objeto. La batería de listas, perfil, episodios y semana dos dio 53/54; el caso «Tus listas shows only active sharing…» falla de forma intermitente también sin estos cambios (5/12 en la base), así que no se atribuye a esta entrega. Sin subagentes.


### 2026-12-15/16 · AST-056 · Material de entrega y revisión documental final

- **Petición humana real:** Iván compartió la consigna y el diagrama original enviado al profesor; confirmó su nombre y pidió PowerPoint y HTML animado. Autorizó capturas después de iniciar sesión. Más tarde solicitó actualizar el issue #56 y PR #81 a la versión final.
- **Trabajo del agente:** comparación original React/Vite frente a Next.js estático, guion de exposición y capturas reales. La sesión autorizada permitió observar colección, catálogo, hoja de episodios, calendario y una recomendación marcada como IA con explicación/referencias. No se alteraron notas/listas para fabricar evidencia; no se acredita el recorrido completo de escritura entre dos cuentas ni recepción física.
- **Responsabilidades:** Iván dirigió el alcance, corrigió la experiencia y autorizó integraciones. Claude Code trabajó en frontend y Codex en planificación/backend/revisión/QA/publicación. Se trabajó por fases; no se atribuye a un equipo de subagentes autónomos un trabajo que no se ejecutó. Herramientas MCP del entorno apoyaron la revisión; Gemini del producto usa HTTPS desde backend.
- **Publicación real:** Iván pidió aceptar/publicar el PR #89. Se integró con sus tres checks correctos y se aplicó la única migración pendiente de portadas. Main 44819b1 aprobó 130 unitarias, 333 SQL y 134 E2E; se publicó en astra-entrega y el smoke público HTTPS/PWA/offline pasó. Los proveedores de CI son controlados y se distinguen de la observación alojada.
- **Problema material corregido en documentación:** #81 tenía conflictos con main y aún excluía episodios, push, inglés y portadas implementados después. Se conserva el historial de ambos lados y se actualizan contratos, cachés, RLS/Storage, recuperación, modelo, diagramas y límites. Trece migraciones y tres funciones activas contrastadas sin leer secretos ni datos personales. La revisión no revalida programación/recepción push ni instalación física.
- **Autorización:** esta petición actualiza el PR existente; no se inventa una aprobación de su integración ni se cierra #56 antes de integrar la documentación.

- **Validación documental final:** tras conciliar main e2aa721, lint/tipos y 133 unitarias locales correctos; 100 enlaces, cinco ejemplos JSON, 21 comandos npm y tres diagramas Mermaid renderizados a SVG estático comprobados, con revisión visual. CI publicado 44819b1 mantiene sus conteos históricos 130/333/134. No se ejecutó otra regresión alojada privada para documentar estos cambios.
### 2026-12-16 · AST-058 · Imágenes rápidas, ficha de PC y anime con temporadas

- **Petición humana real:** Iván notó que las fotos de portada y perfil tardaban, pidió cargar las imágenes como Astra original, recuperar la ficha de PC del original y que series de anime como Black Clover salieran en una ficha con temporadas y episodios. Precisó que el anime se busca primero en TMDB y, si no está, en AniList.
- **Resultado:** las fotos subidas se reducen a WebP (portada 1200 px, avatar 512 px) con caché larga, y las URL firmadas (24 h) se reutilizan por cuenta para que el navegador sirva la imagen desde caché. Los pósters piden a TMDB el tamaño que se muestra (w185/w342), como el original. La ficha de PC sigue la estructura del original: estado bajo el título, valoración y temporadas encabezando la columna principal y datos en la lateral fija. El anime llega de TMDB como serie (migración `20261216000100_tmdb_anime.sql`), con búsqueda de reserva en AniList cuando TMDB no lo encuentra; las fichas AniList existentes se conservan.
- **Publicación:** con autorización de Iván, migración aplicada a `fwsbpmswvlgvqaccfisc` y `catalog` v9 / `recommendations` v3 publicadas con `verify_jwt`. Se comprobó el registro remoto de la migración y el rechazo sin sesión (401). La búsqueda real de anime con sesión no se verificó y el frontend con estos cambios aún no está desplegado.
- **Validación:** 142 unitarias, lint y tipos; migración probada en Postgres local (registro de Black Clover con dos temporadas; combinaciones inválidas rechazadas). Navegador local: portada de 932 KB subida como WebP de 27 KB, recarga sin nueva firma y ficha de PC a 1440 px. pgTAP local: 2 fallos de conteo por datos de desarrollo presentes en la base, ajenos a estos cambios. Sin subagentes.

- **Preparación de integración:** los cuatro commits se aplicaron sobre main c11ee4c en una rama limpia, conservando los ajustes locales ajenos. Lint, TypeScript y 142 unitarias pasan. Se añadió una prueba SQL transaccional del registro TMDB/anime con dos temporadas, idempotencia, compatibilidad AniList y rechazo de combinación inválida; su ejecución completa queda en CI. Se confirmó por metadatos que la migración 20261216000100 y catalog v9 / recommendations v3 ya están alojadas con JWT. No se declara probada una búsqueda alojada con sesión por esa consulta de metadatos.

- **Corrección de validación:** el primer CI aprobó 142 unitarias, 340 SQL y 132 E2E; fallaron dos casos porque el proveedor simulado devolvía AniList bajo una petición TMDB/anime. El fixture ahora respeta proveedor y verifica la búsqueda de reserva. Los dos casos pasan localmente en móvil/escritorio (2/2). No cambia el runtime. La limpieza de QA se limita a cuentas de su ejecución.
- **Bloqueo de integración:** la revisión automática rechazó fusionar #90 por CI fallido y ausencia de autorización explícita para esa fusión. No se ejecutó la fusión ni se publica por una vía alternativa. La corrección se sube a la rama para nueva comprobación y revisión de Iván.

### 2026-12-16 · AST-056 · Actualización y autorización de integración documental

- **Petición humana real:** Iván pidió «actualiza la documentación con estos últimos cambios e integra el PR #81 para cerrar el issue #56» y preguntó si la documentación debe estar en GitHub. La consigna requiere los entregables documentales y el repositorio; conservarlos versionados juntos es la forma de entrega elegida, sin inventar la exigencia de un informe Word/PDF.
- **Resultado:** conciliación de main b70448d en la rama existente de #81, conservando ambos historiales. Documentación de anime TMDB con reserva AniList acotada, identidades existentes, compresión/pósters, firmas privadas de 24 horas, ficha de escritorio y foco; actualización de contratos, modelo, diagramas y operación. Catorce migraciones, catalog v9/recommendations v3 y notifications v1 contrastados por metadatos sin leer secretos.
- **Evidencia actual:** b70448d está publicado; su CI completo aprobó 142 unitarias, 340 SQL y 134 E2E. El smoke público del 16, 16:22 Panamá, verificó SHA, HTTPS, PWA y shell offline. La primera comprobación detectó que el dominio acababa de pasar de 4bf3c82 a b70448d; se repitió con el SHA realmente publicado. No se modificaron datos de Iván ni se ejecutaron subagentes.
- **Contexto de integración anterior:** tras el bloqueo automático de #90, Iván autorizó expresamente fusionar/publicar sin esperar otro CI completo; se publicó con la validación combinada documentada. La referencia actual cuenta con CI completo correcto. Este registro conserva el bloqueo original como un hito histórico, no como el estado vigente.
- **Límites:** no se presenta la prueba con proveedores controlados como búsqueda real de anime alojada, entregabilidad externa, recepción push ni instalación física. La autorización de integración de #81 sí consta en la petición actual; el resultado de fusión y cierre se comprueba en GitHub.

- **Validación documental actual:** lint/tipos y 142 unitarias locales correctos; 103 enlaces relativos en 24 documentos, cinco ejemplos JSON, 21 comandos npm y tres Mermaid/SVG estáticos comprobados; revisión visual y diff sin espacios defectuosos.

### 2026-12-16 · AST-058 · Reparto y equipo, campana en PC y confirmación al quitar

- **Petición humana real:** Iván pidió quitar «Ver en TMDB/AniList», añadir reparto y equipo con fotos, corregir la campana de notificaciones en computadora y confirmar antes de quitar un título de una lista.
- **Resultado:** la ficha muestra reparto (TMDB `credits`/`aggregate_credits`; personajes con su seiyū en AniList) y equipo principal agrupado por persona, con foto o iniciales; caché de detalle `v3`. En PC la campana pasa al riel sobre el perfil y las notificaciones se abren como panel lateral (Escape, Volver o clic fuera). Quitar de una lista, Por ver o Viendo ahora pide confirmación con Cancelar/Quitar.
- **Validación:** 143 unitarias, lint y tipos. Consulta real a AniList (Black Clover: 24 personajes y 4 personas de equipo con foto); TMDB solo con fixtures, sin clave local. Navegador local a 1440 y 390 px. E2E de listas y navegación 45/46: el caso «Tus listas shows only active sharing…» falla también sin estos cambios (3/8 en main). Sin subagentes.

### 2026-12-17 · AST-059 · Amigos, comentarios y nota general de Astra

- **Petición humana real:** Iván corrigió el alcance: solo el feed y las publicaciones quedan fuera. Pidió ver lo que califica y comenta cada amigo y una nota general dentro de la app sin necesidad de amistad. Pidió subirlo a main sin ejecutar pruebas por falta de tiempo.
- **Resultado:** migración `20261217000100_friends_reviews.sql` con `friendships` (una relación por pareja, pendiente/aceptada) y `reviews` (comentario propio por título, hasta 1000 caracteres). Las tablas solo exponen filas propias; los datos ajenos se leen con funciones `security definer` que exigen sesión y amistad aceptada (`get_friend_ratings`, `get_title_social`). La ficha muestra la nota media de Astra, las notas y comentarios de amigos y el comentario propio; el perfil permite agregar por @usuario, responder solicitudes, ver las notas de cada amigo y quitarlo.
- **Validación:** por indicación de Iván no se ejecutaron pruebas automáticas ni de navegador. Solo lint y TypeScript locales, la aplicación de la migración en la base local y la regeneración de `database.types.ts` que exige CI. Sin subagentes.

### 2026-12-17 · AST-059 · Amigos como en Astra original y portada editable con GIF

- **Petición humana real:** Iván pidió rehacer la sección de amigos tomando como base Astra original y mejorando la experiencia, y dejar editar la portada del perfil igual que el avatar, aceptando GIF en ambos.
- **Resultado:** se tomó del original el botón para buscar amigos en la portada, el contador «Amigos», el aviso de solicitudes, una pantalla con búsqueda en vivo y pestañas Amigos/Solicitudes, y el perfil del amigo. Las mejoras son la relación visible en cada resultado, una tira de amigos en el perfil, títulos «En común» con las dos notas, filtros por tipo y orden en sus notas, y quitar al amigo con confirmación. Hay dos migraciones nuevas. `20261217000200_people_search.sql` añade `search_people` y `request_friend_by_id`, que nunca devuelven correos. `20261217000300_profile_banner_gif.sql` añade `profiles.banner_path`, un guard de propiedad y `update_own_banner`, y permite GIF de hasta 5 MiB en el bucket privado. Los GIF no se recodifican para conservar la animación.
- **Validación:** 144 unitarias (incluye validación de GIF), lint y tipos. pgTAP 009 ampliado para portada y GIF. En la base local, 001 falla en dos conteos de filas por datos de pruebas anteriores, no por el esquema. Navegador local a 1440 y 390 px: se subió un GIF de portada, se buscó a «Bruno», se envió la solicitud y se abrió su perfil con notas y títulos en común. Sin subagentes.
