# AST-023, AST-024 y AST-028 · Títulos y listas compartidas

La selección de títulos al crear una lista conserva el borrador al volver al formulario. Nombre, descripción y títulos se crean en una sola transacción: una selección inválida no deja una lista parcial. En una lista existente, propietario y editor pueden buscar títulos del catálogo y añadirlos o quitarlos. Las entradas se identifican por el UUID normalizado del catálogo y no se duplican. Quitar una entrada conserva las notas y los metadatos del título.

La ficha muestra la pertenencia guardada en todas las listas accesibles. Los lectores ven la selección sin poder cambiarla; propietario y editor pueden guardar en varias listas, con confirmación por cambio. Un fallo conserva la selección confirmada y exige actualizar antes de reintentar. El servidor recibe el estado deseado, por lo que repetir una solicitud antigua de añadir no invierte la selección.

El propietario comparte mediante un @usuario exacto, sin buscador público de perfiles. Puede asignar lectura o edición, cambiar el permiso y retirar acceso o cancelar una invitación. Mis listas muestra las invitaciones pendientes con el nombre de la lista, el @usuario del propietario y el permiso ofrecido; el destinatario puede aceptar o rechazar. Una invitación pendiente no abre el contenido. Se permiten hasta cinco participantes activos, contando al propietario; si se llena la lista, se conserva la invitación pendiente y se informa del límite. Las invitaciones repetidas no duplican ni cambian el permiso ya concedido.

Pantallas: LIST-05 (borrador), LIST-06 (añadir a lista existente), LIST-07 (guardar desde ficha), LIST-12 (compartir y gestionar acceso) y pendientes en Mis listas. Todas se abren desde sus acciones dentro de la cuenta.

## Backend

`20261206000100_shared_lists.sql` añade cuatro RPCs autenticadas:

- `create_personal_list`: crea lista y selección inicial de forma atómica, como invocador sujeto a RLS.
- `set_list_item`: añade/quita explícitamente, valida propietario/editor y serializa sobre la lista.
- `invite_to_list`: valida propietario y rol, resuelve un handle exacto e inserta una invitación idempotente bajo el bloqueo de la lista.
- `get_list_access`: devuelve las invitaciones propias y, solo para las listas del propietario, los handles y roles de sus miembros. No concede lectura general de perfiles ni notas.

Se conservan RLS y el trigger de aceptación que actualiza/bloquea la lista e impide superar cinco activos incluso con REPEATABLE READ. Las escrituras del cliente usan el token de la cuenta que inició la operación. Las listas e invitaciones no se almacenan en el navegador.

## Validación y límites

Las pruebas SQL y E2E usan exclusivamente Supabase local y cuentas temporales. Auth, PostgREST, tablas, RPCs y RLS son reales. Las respuestas de proveedores en los E2E son fixtures explícitos; no se atribuyen a TMDB/AniList consultas reales en estas pruebas. El runner elimina las cuentas al finalizar y las pruebas SQL revierten sus fixtures.

La suite SQL incluye 238 aserciones; las 43 nuevas cubren selección atómica, deduplicación, invitación por handle, rechazo/aceptación, lectura acotada, permisos y revocación. Ocho escenarios concurrentes comprueban notas/Por ver, aceptación del último lugar e invitaciones duplicadas, en READ COMMITTED y REPEATABLE READ.

La primera ejecución de colección pasó los ocho nuevos recorridos de títulos/accesos en móvil y escritorio, y detectó una expectativa antigua: un invitado ahora ve el nombre de su invitación pendiente en Mis listas. Se acotó esa comprobación a la sección de listas activas; el contenido sigue inaccesible hasta aceptar. No se retiró la comprobación de acceso denegado.

La comparación de notas y el detalle ampliado continúan en AST-029/025. El despliegue web final sigue en AST-053. No se probaron escrituras con la cuenta alojada de Iván.

Comprobaciones de código: `npm run lint`, `npm run typecheck`, `npm test` (59 pruebas) y compilación de producción correctas. El recorrido de teclado valida Escape y recuperación del botón que abrió el selector.

Regresión completa: **80 recorridos correctos** en móvil/escritorio, incluidos los diez nuevos de selección e invitaciones. Cubre también acceso, registro, perfil, historial, navegación y colección. Los fixtures temporales se eliminaron al terminar.

Tras ajustar espaciado y controles del diálogo de acceso, se recompiló y repitieron los **10 recorridos nuevos**, todos correctos. Seis [capturas finales](../../evidencias/09-titulos-y-accesos/README.md) documentan la selección y los accesos.

## Estado alojado

El 6 de diciembre de 2026, Iván autorizó expresamente aplicar la migración. Tras repetir el dry run con un único archivo pendiente, se ejecutó `supabase db push --remote --yes` en Astra-Proyecto-Final (`fwsbpmswvlgvqaccfisc`). Se aplicó únicamente `20261206000100_shared_lists.sql`; el historial confirmó las siete versiones y un dry run posterior devolvió `upToDate: true`, sin migraciones pendientes.

Consultas SQL de solo lectura confirmaron las cuatro RPCs, permiso de ejecución para `authenticated`, denegación para `anon` y `search_path` vacío. `create_personal_list` conserva ejecución como invocador; las otras tres usan definidor con autorización interna. RLS continúa activo en `profiles`, `lists`, `list_items` y `list_members`. No se modificaron listas, notas ni identidad de Iván para probar escrituras alojadas. Los recorridos funcionales mantienen la evidencia local descrita arriba.

El [CI de la implementación](https://github.com/IvanNV31/astra/actions/runs/47702789203) pasó ambos trabajos sobre `fc136e6`. La actualización posterior solo documenta esta aplicación alojada. El PR #71 sigue abierto para revisión; no se fusionó.
