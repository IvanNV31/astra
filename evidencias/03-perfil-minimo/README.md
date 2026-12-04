# 03 · Perfil mínimo e identidad visual de Astra

**Fecha:** 3 de diciembre de 2026, Panamá. **Issue:** AST-030 (#30).

Primer paso de recuperación de la paleta y composición del Astra original en Perfil y Configuración. Se conservaron los hitos anteriores para comparar el cambio.

| Pantalla / estado | Escritorio | Móvil |
|---|---|---|
| Perfil nuevo · claro | [Captura](escritorio/01-perfil-claro.png) | [Captura](movil/01-perfil-claro.png) |
| Configuración · oscuro | [Captura](escritorio/02-configuracion-oscuro.png) | [Captura](movil/02-configuracion-oscuro.png) |
| Perfil · oscuro | [Captura](escritorio/03-perfil-oscuro.png) | [Captura](movil/03-perfil-oscuro.png) |
| Perfil ausente · error recuperable | [Captura](escritorio/04-perfil-ausente.png) | [Captura](movil/04-perfil-ausente.png) |
| Acciones de cuenta · claro | — | [Captura con desplazamiento](movil/05-acciones-claro.png) |

## Origen y alcance

Capturas generadas por `tests/auth/profile.spec.ts` con Auth y PostgREST locales reales, en escritorio de 1440 × 1000 y emulación Pixel 7. Las imágenes móviles representan el viewport y su densidad de píxeles; la captura de acciones se toma tras desplazar hasta el cierre, comprobando que el botón puede recibir un clic. No se activa el cierre para tomar esa imagen.

La cuenta Ángela Núñez es un fixture temporal. El perfil ausente se obtiene retirando su fila de `profiles` y reponiéndola en la misma prueba; no se borran perfiles alojados. Nombre/@usuario son de la base local, las iniciales se derivan de ese nombre y la bienvenida evita atribuirle actividad de ejemplo. Las capturas no acreditan edición de perfil ni integración del catálogo.

El cierre, el reintento, la recarga, los nombres largos y la recuperación de foco se describen en [QA de AST-030](../../docs/qa/ast-030-perfil.md).

## Perfil claro en escritorio

![Perfil claro con los colores recuperados de Astra](escritorio/01-perfil-claro.png)

## Perfil oscuro en móvil

![Perfil oscuro de Astra en móvil](movil/03-perfil-oscuro.png)
