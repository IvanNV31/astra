# Validación del primer wireframe

Fecha: 30 de noviembre de 2026. Revisión sobre datos de demostración.

## Comprobaciones automatizadas

`npm run lint`, `npm run typecheck`, `npm test` y `npm run build` completados correctamente. Ocho pruebas cubren puntuaciones, promedios por temporadas, notas inválidas, listas sin duplicados, búsqueda con tildes, recuperación de datos, persistencia y reinicio.

## Revisión en navegador

| Recorrido | Resultado observado |
|---|---|
| Descubrir → buscar Dune | Un resultado y acceso a su ficha |
| Ficha → nota 4,5 | Nota actualizada y título incorporado a Puntuadas |
| Ficha → guardar en lista | Selección marcada y contador de la lista actualizado |
| Mis listas → crear Noche de cine | Detalle de nueva lista vacía y acción de añadir títulos |
| Configuración → nombre, oscuro y reducir movimiento → recargar | Valores conservados |
| Calendario → diciembre → día 3 | Agenda con un estreno de ejemplo |
| Restablecer demo | Regreso a seis puntuadas, tres Por ver, cuatro favoritas y tres listas |
| Diálogos | Cierre mediante Escape y acciones de retorno revisados |

Revisados los tamaños 390 × 844, 768 × 1024 y 1440 × 1000. El ancho de contenido coincidió con el ancho de la vista en los tres casos. Sin errores de consola observados durante la revisión.

Esta revisión de navegador es manual asistida; no se presenta como una suite E2E automatizada.

## Capturas

- [Inicio móvil](wireframe-mobile.jpg)
- [Configuración móvil](configuration-mobile.jpg)
- [Inicio escritorio](wireframe-desktop.jpg)


## Integración y entrega · actualización del 12 de diciembre

- [Reglas, autorización, accesibilidad y CI](ast-020-027-039-calidad.md).
- [Despliegue real, evidencia y recuperación](../deployment.md).
- [Confirmación por código: feedback y regresión](ast-054-correo.md).
- [Matriz actual de aceptación y pendientes alojados](../../specs/acceptance-criteria.md).

Los resultados anteriores se conservan como hitos históricos; no sustituyen la versión y aceptación actuales.

## Referencia final · 16 de diciembre de 2026

- [Revisión documental, criterios de AST-056 y límites](ast-056-documentacion.md).
- [Publicación 44819b1 y smoke público](../../evidencias/15-entrega-final/README.md).
- [Recuperación por código](ast-054-recuperacion.md), [episodios y avisos](ast-058-integracion.md).

Las notas anteriores conservan su fecha; los pendientes históricos no sustituyen el estado actual de la matriz de aceptación.
