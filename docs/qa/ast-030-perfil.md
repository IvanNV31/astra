# AST-030 · Perfil mínimo y cierre de sesión

Fecha: 3 de diciembre de 2026, Panamá. Rama `30-perfil-minimo`, sobre `5-supabase-registro` (#64), con las dependencias #63 y #62 todavía abiertas.

## Comportamiento entregado

El perfil presenta el nombre y @usuario consultados en `profiles` después de verificar Auth, iniciales que conservan caracteres Unicode, una bienvenida adecuada a una cuenta nueva, acceso a Configuración y cierre de sesión. Se retiran de esta superficie la actividad, favoritas y contadores de ejemplo, junto con el radar lateral. No se añaden superficies sociales ni estadísticas comunitarias.

Una sesión válida cuyo perfil no existe muestra un error específico. Un fallo de transporte muestra otro mensaje y permite reintentar o cerrar sesión. Ambos estados bloquean el shell privado y limpian la vista/caché anterior sin cancelar la sesión del SDK hasta que el usuario cierre o se rechace Auth. Una lectura pendiente no puede reabrir la cuenta después del cierre. Al cerrar desde Perfil, el foco vuelve al título del formulario de acceso.

El primer pase visual toma la paleta base y la composición de perfil del Astra original, consultado en modo lectura: claro cálido/coral y oscuro violeta, identidad con portada decorativa, iniciales y acciones agrupadas. Se aplica a Perfil y Configuración; #37 conserva el trabajo del tema compartido en las demás superficies. Los colores de texto se ajustan para legibilidad, sin añadir opciones avanzadas.

## Validación local

| Comprobación | Resultado |
|---|---|
| `npm test` | 31 pruebas correctas, incluidas iniciales Unicode, perfil ausente, detalles de error ocultos y cierre/reintento |
| `npm run lint` | Correcto |
| TypeScript y build de producción | Correctos |
| `npm run test:auth -- tests/auth/profile.spec.ts` | Ocho casos correctos: cuatro por dispositivo |
| Regresión de Auth/registro | Los 26 casos previos pasaron en las ejecuciones completas de esta rama; CI ejecuta juntos los 34 casos |

### Casos nuevos contra Auth y PostgREST locales

1. Cuenta nueva sin calificaciones: nombre/@usuario reales, iniciales, bienvenida y ausencia de actividad/contadores inventados. Configuración se abre desde teclado y recibe foco. Oscuro se conserva al recargar. Cerrar desde el perfil retira tokens/caché del navegador y devuelve el foco al acceso; abrir `#perfil` después mantiene la protección.
2. Perfil ausente: se elimina únicamente la fila de la tercera cuenta temporal del runner. Auth permanece válido, pero no abre la UI privada. Restaurar esa fila permite reintentar; volver a retirarla también permite cerrar sesión. La fila se repone al terminar el caso.
3. Fallo de transporte: se abortan peticiones a `profiles` en el navegador para representar una conexión fallida. No se inventan respuestas exitosas del servidor. Retirado el corte, el reintento consulta el proveedor local real y abre el perfil.
4. Identidad desactualizada y límites: cambiar nombre/@usuario de la fila mediante administrador local prevalece sobre los metadatos anteriores de Auth. Un nombre de 40 caracteres y un handle de 20 no desbordan una vista de 320 px. Se restauran los datos del fixture.

El runner utiliza tres cuentas iniciales temporales y el prefijo aleatorio propio de cada ejecución para los registros. Un fallo transitorio al enumerar cuentas durante la primera ejecución dejó nueve fixtures locales: se identificaron y eliminaron; la limpieza ahora retira primero los IDs conocidos y reintenta peticiones de limpieza. No se modificaron datos alojados para simular perfiles ausentes.

Los pares nuevos de texto verificados superan 4,5:1; por ejemplo, texto secundario claro sobre fondo cálido 5,42:1 y oscuro sobre superficie 8,47:1. Esto no declara completa la auditoría global de #37/#39. Se comprobaron navegación, teclado, foco y anchos móvil/escritorio. La edición de perfil/avatar permanece en #31; el resto del catálogo y colecciones conserva sus datos de ejemplo.

## Evidencia visual

Nueve capturas con cuentas sintéticas locales: [hito 03 · Perfil mínimo](../../evidencias/03-perfil-minimo/README.md). Las capturas históricas de AST-005 se conservan; sus pruebas nuevas escriben imágenes de diagnóstico en `test-results/`.

## Comprobación alojada limitada

La compilación pública servida en `127.0.0.1:4173` restauró la sesión existente de Iván después de recargar. Al abrir Perfil se observaron su nombre/@usuario, inicial, bienvenida y acciones de cuenta; el contador de listas de ejemplo y el radar no aparecen en esa superficie. Esta versión verifica Auth y lee `profiles` antes de montarla. Se conservó abierta su sesión y no se modificaron sus datos. El cierre y los fallos de perfil conservan su evidencia local; no se atribuyen al proyecto alojado. El despliegue del sitio publicado continúa en #53.
