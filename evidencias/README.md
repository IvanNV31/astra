# Evidencias del avance de Astra

Archivo visual del proyecto, organizado por hitos. Creado el **3 de diciembre de 2026** a petición de Iván.

| Hito | Fecha de las capturas (Panamá) | Contenido |
|---|---|---|
| [01 · Primer wireframe](01-wireframe/README.md) | 30 de noviembre de 2026 | Inicio en escritorio y móvil; configuración móvil. 3 capturas. |
| [02 · Acceso y registro](02-acceso-y-registro/README.md) | 3 de diciembre de 2026 | Registro, confirmación pendiente y perfil, en escritorio y móvil. 6 capturas. |
| [03 · Perfil mínimo](03-perfil-minimo/README.md) | 3 de diciembre de 2026 | Identidad real local, primeros colores de Astra, temas y error de perfil. 9 capturas. |
| [04 · Catálogo alojado](04-catalogo/README.md) | 3 de diciembre de 2026 | Revisión del backend TMDB/AniList: 18 consultas reales con caché, paginación e idioma. 2 capturas. |
| [05 · Navegación y carga](05-navegacion/README.md) | 4 de diciembre de 2026 | Carga compartida durante comprobación local real de Auth. 2 capturas. |
| [06 · Búsqueda real](06-busqueda/README.md) | 4 de diciembre de 2026 | Búsqueda, pósters, lectura de información, paginación y vacío alojados reales. 5 capturas. |

Los dos primeros hitos proceden de las capturas existentes de `docs/qa/`, copiadas sin modificarlas. Los siguientes incorporan nuevas comprobaciones. Cada hito identifica origen, alcance y cualquier recorte. La fecha de creación de esta carpeta no cambia la fecha en que se tomó una captura.

## Próximos avances

Añadir una carpeta numerada por hito con una nota de fecha, issues relacionados, pantallas, dispositivo y qué se verificó realmente. Conservar las capturas anteriores para comparar el progreso. Las nuevas capturas deben evitar credenciales y usar datos de prueba cuando sea posible.

El hito 03 comienza a recuperar la identidad del Astra original en el perfil (#30). Los temas compartidos conservan #37. El wireframe neutro queda como referencia del punto de partida.

Las capturas muestran la interfaz; los resultados de pruebas y sus límites se documentan en [QA](../docs/qa/README.md) y en las notas de cada issue.

- [07 · Fichas, notas y colección](07-calificaciones/README.md): notas persistidas y promedios en móvil/escritorio con cuentas locales; fichas reales de película/serie en el proyecto alojado.

- [08 · Listas y seguimiento](08-listas-y-seguimiento/README.md) muestra calendario, listas compartidas y edición en móvil y escritorio con datos de prueba locales.


- [09 · Títulos e invitaciones](09-titulos-y-accesos/README.md): selección de títulos, acceso por @usuario y pendientes, con cuentas locales en móvil/escritorio.

- [10 · Descubrir y recomendaciones](10-descubrir/README.md) muestra sugerencias por tipo en móvil y escritorio.

- [11 · Comparación y perfil editable](11-listas-comparacion-y-perfil/README.md): opiniones actualizadas en vivo, avatar privado e identidad/configuración persistidas, con servicios locales reales.

- [12 · Calidad y accesibilidad](12-calidad-y-accesibilidad/README.md): ocho capturas del build real, temas/tamaños/cielos y resumen de 84 auditorías automáticas.


## Entrega y feedback

- [13 · Despliegue HTTPS y PWA](13-despliegue/public-smoke.json).
- [14 · Confirmación por código, móvil/escritorio](14-correo-codigo/README.md).
- [Matriz de aceptación y límites de evidencia](../specs/acceptance-criteria.md).

- [Entrega publicada del 16 de diciembre: referencia y smoke público](15-entrega-final/README.md).

- [Cierre documental del 16 de diciembre](16-cierre-documentacion/README.md): referencia publicada b70448d, CI y smoke público; sin datos privados.
