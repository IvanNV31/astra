# Astra

Astra es una aplicación web para llevar un registro de las películas, series y anime que ves. Puedes organizar tu colección, anotar lo que quieres ver y guardar tus puntuaciones y reseñas.

## Etapa actual

La interfaz principal conserva datos de ejemplo para revisar pantallas y recorridos. El inicio/cierre de sesión ya utiliza Supabase Auth, con comprobación de usuario, restauración y pantallas privadas protegidas.

El objetivo de las dos semanas es entregar la aplicación funcional con datos reales, backend, pruebas y despliegue. El wireframe es el primer corte de interfaz. El alcance incluye calendario; cine, red social, administración y Mundial quedan fuera.

El primer corte incluye Inicio, Mis listas, Por ver, Favoritas, Viendo, Descubrir, Calendario, Perfil y Configuración. Permite explorar fichas, puntuaciones y listas de ejemplo después de iniciar sesión. Registro (#5) y perfil mínimo (#30) consultan Supabase.

El acceso incluye registro con @usuario único y confirmación por correo; antes de abrir la aplicación se verifica Auth y se lee el perfil propio. Configuración muestra esa identidad y permite claro/oscuro y reducción de movimiento. La edición de perfil continúa pendiente. El estado de ejemplo se guarda por cuenta y se limpia al cerrar o cambiar de usuario. Las pantallas de catálogo y fechas conservan sus integraciones pendientes.

Perfil muestra iniciales, nombre/@usuario reales, bienvenida, Configuración y cierre seguro. Un perfil ausente o que no puede cargarse permite reintentar o salir sin abrir datos privados. Perfil y Configuración empiezan a recuperar los colores originales de Astra; la extensión del tema al resto sigue en #37. [Validación de perfil](docs/qa/ast-030-perfil.md) y [capturas del hito](evidencias/03-perfil-minimo/README.md).

AST-007 añade el backend real de búsqueda/detalle TMDB y AniList, con sesión, claves en servidor, caché por proveedor/tipo/idioma, TTL, paginación y límites compartidos. Está publicado en Supabase y se verificaron 18 consultas reales. [Contrato y operación](docs/catalog.md), [QA y límites de uso](docs/qa/ast-007-catalogo.md) y [evidencia alojada](evidencias/04-catalogo/README.md).

AST-013 conecta Descubrir al backend con debounce, cancelación, páginas por proveedor, errores parciales e historial de sesión. Abre información real con póster y metadatos; las acciones personales y la colección conservan sus issues. [Pruebas y comprobación alojada](docs/qa/ast-013-busqueda.md), [capturas](evidencias/06-busqueda/README.md).

AST-015/026 usa historial real, candidatos del catálogo y una Edge Function con Gemini en su cuota gratuita. Al agotarse la cuota, o mientras no haya clave, muestra recomendaciones normales por tipo/género, identificadas como una selección sin IA. Mantiene Otra selección, ficha y Por ver. La IA requiere `GEMINI_API_KEY` de un proyecto Google AI Studio en Free tier, sin activar facturación. [Contrato, configuración, límites y validación](docs/recommendations.md).

## Ejecutar

Requiere Node.js 24 o posterior.

```sh
npm ci
npm run dev
```

Abrir [Astra local](http://127.0.0.1:3000). El botón **Vistas** permite revisar los destinos implementados.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

`npm start` sirve la exportación de producción en [el puerto 4173](http://127.0.0.1:4173). El acceso requiere URL y clave publicable de Supabase en las variables indicadas en [Acceso y sesiones](docs/auth.md). La configuración incompleta mantiene bloqueadas las pantallas privadas.

## Base de datos · AST-006

Las migraciones de Supabase crean el esquema de perfiles, catálogo, notas, colección y listas con RLS. Se prueban en Postgres local con Docker, pgTAP y solicitudes concurrentes. Configuración, variables y pasos para el proyecto alojado: [Backend de Astra](supabase/README.md).

```sh
npm run db:start
npm run db:reset
npm run db:lint
npm run db:test
npm run db:test:concurrency
```

El esquema de AST-006 y la migración de disponibilidad de AST-005 están aplicados al proyecto alojado, con las URL locales de retorno autorizadas. Auth se conecta desde la aplicación. Gmail SMTP está configurado y se observó la primera cuenta autenticada alojada; queda pendiente comprobar de forma independiente la entrega a otros destinatarios. Catálogo, notas y listas conservan datos de ejemplo hasta sus issues de integración. Las pruebas reales de acceso/registro se ejecutan con `npm run auth:start` y `npm run test:auth`; instrucciones y límites en [Acceso y registro](docs/auth.md).

## Primer wireframe

- [Alcance del primer corte](docs/first-wireframe.md)
- [Validación y capturas](docs/qa/README.md)
- [Evidencias visuales del avance por hitos](evidencias/README.md)

## Documentación

- [Inventario de pantallas](specs/screens.md)
- [Alcance de entrega](specs/scope.md)
- [Plan de dos semanas](specs/ui-plan.md)
- [Backlog y enlaces a GitHub](specs/backlog.md)
- [AI Development Log](specs/ai-log.md)
- [Convenciones de trabajo](AGENTS.md)


AST-008/016/017/018/019 conectan Inicio/Puntuadas y las fichas a notas, temporadas y acciones personales de Supabase. La colección ya no usa títulos de ejemplo. La ficha permite guardar, editar y quitar notas, marcar Favoritas/Por ver, seguir para calendario y guardar en listas propias reales. Modelo de anime, pruebas y límites: [calificaciones](docs/qa/ast-018-calificaciones.md). El calendario de fechas y las demás superficies pendientes conservan su alcance en los issues existentes.

AST-023/024/028 completan selección de títulos al crear listas, añadir/quitar en listas existentes, guardado desde ficha en listas propias/compartidas e invitaciones por @usuario. Mis listas permite aceptar/rechazar; el propietario administra lectura/edición y revoca acceso. El límite de cinco participantes se valida en servidor. [Comportamiento, pruebas y límites](docs/qa/ast-028-listas-compartidas.md).

AST-025/029/031/035 incorpora detalle y comparación de listas con actualizaciones Realtime, edición de nombre/@usuario y avatar privado en Storage. Configuración mantiene solo identidad, claro/oscuro y reducción de movimiento. Las dos migraciones de este hito están aplicadas en Supabase; [comportamiento, pruebas y límites](docs/qa/ast-025-029-031-035-semana2.md).

## Calidad de entrega · 10 de diciembre

AST-020/027/039 consolidan reglas/RLS mediante clientes reales de prueba, recorrido continuo, auditoría accesible y reportes descargables de CI. [Ejecución, reportes y comprobación previa al despliegue](docs/qa/ast-020-027-039-calidad.md). La aceptación de proveedores y HTTPS sigue en los issues de despliegue.
